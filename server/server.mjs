// Chess Arena game server: serves the web app and runs live matches over WebSocket.
// The server is the referee. It holds every game, checks every move with chess.js,
// runs the clocks, and decides results. Clients only send intentions.
// Stakes and deposits are simulated here; X Layer and TapeOut come later.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Chess } from 'chess.js';
import { keccak256 } from 'ethers';
import { buildMoveCheck, encodeInputs } from '../tapeout/movecheck.mjs';
import { load as loadNetlist, evalNand } from '../tapeout/netlist.mjs';
import { refereeWallet, signResult, matchKey } from './referee.mjs';

// The MoveCheck circuit: the same netlist that is taped out on TapeOut (X Layer). Every move must
// pass it (piece, pattern, path, captures, castling, en passant, promotion); chess.js adds king safety.
const MC_BUILT = buildMoveCheck();
const MC = loadNetlist(MC_BUILT.bytes, MC_BUILT.nIn, MC_BUILT.nOut);
const MC_INFO = { gates: MC_BUILT.gates, netlistHash: keccak256(MC_BUILT.bytes), cpu: process.env.MOVECHECK_CPU || null, id: process.env.MOVECHECK_ID || null };
// The referee key signs results for ChessArenaEscrow.settle(). Set REFEREE_KEY in production.
const REFEREE = refereeWallet(process.env.REFEREE_KEY);
const ESCROW = { chainId: +(process.env.CHAIN_ID || 196), contract: process.env.ESCROW_ADDRESS || '0x0000000000000000000000000000000000000000' };


const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'mockup');
const PORT = +(process.env.PORT || 5210);
const HOST = process.env.HOST || '127.0.0.1';

// ---------------- static files ----------------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg', '.json': 'application/json', '.ico': 'image/x-icon',
};
const server = http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
});

// ---------------- state ----------------
/** @type {Map<string, any>} match id -> match */
const matches = new Map();
/** pid -> Set of sockets for that player (one player can have a few tabs) */
const sockets = new Map();
/** pid -> profile */
const profiles = new Map();

// ---------------- chat ----------------
// One group room ("arena") for everyone, plus a private room per match for its two players.
const ARENA = 'arena';
const arenaChat = [];
const CHAT_KEEP = 120;
const chatTimes = new Map(); // pid -> recent send times, for rate limiting
let chatSeq = 0;
/** Photos are too big to copy into every message; chat shows the generated avatar for those. */
const chatAvatar = (a) => (a && a.startsWith('https://api.dicebear.com/') ? a : '');
function chatAllowed(pid) {
  const now = Date.now();
  const t = (chatTimes.get(pid) || []).filter((x) => now - x < 8000);
  if (t.length >= 6) { chatTimes.set(pid, t); return false; }
  t.push(now); chatTimes.set(pid, t);
  return true;
}
function chatMsg(pid, extra) {
  const pr = profiles.get(pid) || { user: 'guest', country: 'US', avatar: '' };
  return { id: ++chatSeq, user: pr.user, country: pr.country, avatar: chatAvatar(pr.avatar), at: Date.now(), ...extra };
}
function cleanText(t) {
  return String(t || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 280);
}
function pushArena(msg) {
  arenaChat.push(msg);
  if (arenaChat.length > CHAT_KEEP) arenaChat.splice(0, arenaChat.length - CHAT_KEEP);
  const out = JSON.stringify({ t: 'chat', room: ARENA, msg });
  for (const set of sockets.values()) for (const ws of set) if (ws.readyState === 1) ws.send(out);
}
function pushMatchChat(m, msg) {
  (m.chat ||= []).push(msg);
  if (m.chat.length > CHAT_KEEP) m.chat.splice(0, m.chat.length - CHAT_KEEP);
  for (const c of ['w', 'b']) if (m.players[c]) toPid(m.players[c].pid, { t: 'chat', room: m.id, msg });
}

const TCS = { '1+0': [60, 0], '3+2': [180, 2], '5+0': [300, 0], '10+0': [600, 0] };
if (process.env.ARENA_TEST) TCS.test = [2, 0]; // a 2-second clock for the automated timeout test only
const ID_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const other = (c) => (c === 'w' ? 'b' : 'w');

function newId() {
  let id;
  do { id = 'CA-' + Array.from(crypto.randomBytes(6), (b) => ID_CHARS[b % ID_CHARS.length]).join(''); } while (matches.has(id));
  return id;
}
function cleanProfile(p = {}) {
  const user = String(p.user || '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20) || 'guest';
  const country = /^[A-Z]{2}$/.test(p.country) ? p.country : 'US';
  let avatar = typeof p.avatar === 'string' ? p.avatar : '';
  if (!(avatar.startsWith('https://api.dicebear.com/') || avatar.startsWith('data:image/jpeg;base64,')) || avatar.length > 120000) avatar = '';
  return { user, country, avatar };
}

function createMatch(pid, { stake, token, tc, color }) {
  const s = Math.round(Number(stake) * 100) / 100;
  if (!(s >= 1 && s <= 100000)) throw new Error('Pick a stake between 1 and 100,000');
  if (!TCS[tc]) throw new Error('Unknown time control');
  const tok = token === 'USDC' ? 'USDC' : 'USDT';
  const hostColor = color === 'b' ? 'b' : color === 'w' ? 'w' : Math.random() < 0.5 ? 'w' : 'b';
  const [base, inc] = TCS[tc];
  const m = {
    id: newId(), stake: s, token: tok, tc, base: base * 1000, inc: inc * 1000, createdAt: Date.now(),
    status: 'waiting', players: { w: null, b: null }, host: pid,
    chess: new Chess(), clock: { w: base * 1000, b: base * 1000 }, turnAt: 0,
    lastMove: null, result: null, drawOffer: null, rematch: null, next: null,
  };
  m.players[hostColor] = { pid, deposited: false };
  matches.set(m.id, m);
  return m;
}

const colorOf = (m, pid) => (m.players.w?.pid === pid ? 'w' : m.players.b?.pid === pid ? 'b' : null);
const online = (pid) => (sockets.get(pid)?.size || 0) > 0;

/** What one player is allowed to see. Player ids are secrets, so they never leave the server. */
function view(m, pid) {
  const pl = (c) => {
    const p = m.players[c];
    if (!p) return null;
    return { ...(profiles.get(p.pid) || { user: 'guest', country: 'US', avatar: '' }), connected: online(p.pid), deposited: p.deposited, rating: 1500 };
  };
  return {
    id: m.id, stake: m.stake, token: m.token, tc: m.tc, status: m.status, you: colorOf(m, pid),
    players: { w: pl('w'), b: pl('b') },
    fen: m.chess.fen(), history: m.chess.history(), lastMove: m.lastMove,
    clock: { w: m.clock.w, b: m.clock.b, turn: m.chess.turn(), running: m.status === 'live', at: m.turnAt },
    inCheck: m.chess.inCheck(), referee: { checks: m.checks || 0, ...MC_INFO, address: REFEREE.address }, result: m.result, drawOffer: m.drawOffer, rematch: m.rematch, next: m.next,
  };
}

function send(ws, msg) { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); }
function toPid(pid, msg) { for (const ws of sockets.get(pid) || []) send(ws, msg); }
function broadcast(m) {
  const now = Date.now();
  for (const c of ['w', 'b']) { const p = m.players[c]; if (p) toPid(p.pid, { t: 'state', now, match: view(m, p.pid) }); }
  for (const ws of m.watchers || []) send(ws, { t: 'state', now, match: view(m, null) });
}
function lobby() {
  const open = [...matches.values()].filter((m) => m.status === 'waiting').slice(-30).map((m) => {
    const c = m.players.w ? 'w' : 'b';
    return { id: m.id, stake: m.stake, token: m.token, tc: m.tc, hostColor: c, host: profiles.get(m.players[c].pid) || null };
  });
  const people = [...sockets.keys()].slice(0, 60).map((pid) => { const p = profiles.get(pid) || {}; return { user: p.user || 'guest', country: p.country || 'US', avatar: chatAvatar(p.avatar) }; });
  const msg = JSON.stringify({ t: 'lobby', matches: open, online: sockets.size, people });
  for (const set of sockets.values()) for (const ws of set) if (ws.readyState === 1) ws.send(msg);
}

/** Charge the side to move for the time since its turn began. Returns false if its flag fell. */
function tick(m, now = Date.now()) {
  if (m.status !== 'live') return true;
  const c = m.chess.turn();
  m.clock[c] -= now - m.turnAt;
  m.turnAt = now;
  if (m.clock[c] <= 0) { m.clock[c] = 0; finish(m, other(c), 'Timeout'); return false; }
  return true;
}
function finish(m, winner, reason) {
  m.status = 'over';
  m.result = { winner, reason, at: Date.now() };
  m.drawOffer = null;
  // Sign the result for the escrow contract, then send it to both players.
  signResult(REFEREE, ESCROW, m.id, winner, m.chess.history())
    .then((proof) => { m.result.proof = { ...proof, chainId: ESCROW.chainId, contract: ESCROW.contract }; broadcast(m); })
    .catch((e) => console.error('signing failed', e));
}
function checkGameEnd(m) {
  const g = m.chess;
  if (g.isCheckmate()) finish(m, other(g.turn()), 'Checkmate');
  else if (g.isStalemate()) finish(m, null, 'Stalemate');
  else if (g.isInsufficientMaterial()) finish(m, null, 'Insufficient material');
  else if (g.isThreefoldRepetition()) finish(m, null, 'Threefold repetition');
  else if (g.isDraw()) finish(m, null, 'Fifty-move rule');
}

// ---------------- messages ----------------
function handle(ws, msg) {
  const pid = ws.pid;
  if (msg.t === 'hello') {
    if (typeof msg.pid !== 'string' || !/^[a-zA-Z0-9_-]{16,64}$/.test(msg.pid)) return send(ws, { t: 'error', msg: 'Bad player id' });
    if (ws.pid && ws.pid !== msg.pid) sockets.get(ws.pid)?.delete(ws);
    ws.pid = msg.pid;
    profiles.set(ws.pid, cleanProfile(msg));
    if (!sockets.has(ws.pid)) sockets.set(ws.pid, new Set());
    sockets.get(ws.pid).add(ws);
    send(ws, { t: 'hello-ok' });
    send(ws, { t: 'chat-history', room: ARENA, msgs: arenaChat });
    // Resume any unfinished match this player is in, newest first.
    const mine = [...matches.values()].filter((m) => colorOf(m, ws.pid) && m.status !== 'over' && m.status !== 'cancelled').pop();
    if (mine) broadcast(mine);
    for (const m of matches.values()) if (colorOf(m, ws.pid) && m.status !== 'cancelled') broadcast(m);
    lobby();
    return;
  }
  if (!pid) return send(ws, { t: 'error', msg: 'Say hello first' });

  if (msg.t === 'profile') { profiles.set(pid, cleanProfile(msg)); for (const m of matches.values()) if (colorOf(m, pid)) broadcast(m); lobby(); return; }

  if (msg.t === 'chat' && (msg.room || ARENA) === ARENA) {
    const text = cleanText(msg.text);
    if (!text) return;
    if (!chatAllowed(pid)) return send(ws, { t: 'error', msg: 'Slow down a little', for: 'chat' });
    pushArena(chatMsg(pid, { kind: 'text', text }));
    return;
  }
  if (msg.t === 'chat') {
    const m = matches.get(String(msg.room || '').toUpperCase());
    if (!m || !colorOf(m, pid)) return send(ws, { t: 'error', msg: 'You are not in that match', for: 'chat' });
    const text = cleanText(msg.text);
    if (!text) return;
    if (!chatAllowed(pid)) return send(ws, { t: 'error', msg: 'Slow down a little', for: 'chat' });
    pushMatchChat(m, chatMsg(pid, { kind: 'text', text }));
    return;
  }
  if (msg.t === 'chat-sync') {
    const room = String(msg.room || ARENA).toUpperCase();
    if (room === 'ARENA') return send(ws, { t: 'chat-history', room: ARENA, msgs: arenaChat });
    const m = matches.get(room);
    if (m && colorOf(m, pid)) send(ws, { t: 'chat-history', room: m.id, msgs: m.chat || [] });
    return;
  }
  if (msg.t === 'chat-invite') {
    // Post your open match into the group chat so anyone can take the challenge.
    const m = matches.get(String(msg.id || '').toUpperCase());
    if (!m || !colorOf(m, pid) || m.status !== 'waiting') return send(ws, { t: 'error', msg: 'Create a match first, then share it', for: 'chat' });
    if (!chatAllowed(pid)) return send(ws, { t: 'error', msg: 'Slow down a little', for: 'chat' });
    const c = m.players.w ? 'w' : 'b';
    pushArena(chatMsg(pid, { kind: 'invite', match: { id: m.id, stake: m.stake, token: m.token, tc: m.tc, hostColor: c } }));
    return;
  }

  if (msg.t === 'create') {
    try {
      const m = createMatch(pid, msg);
      send(ws, { t: 'created', id: m.id });
      broadcast(m); lobby();
    } catch (e) { send(ws, { t: 'error', msg: e.message, for: 'create' }); }
    return;
  }

  const m = matches.get(String(msg.id || '').toUpperCase().trim());
  if (msg.t === 'watch') {
    if (!m) return send(ws, { t: 'error', msg: 'Match not found', for: 'watch' });
    if (!colorOf(m, pid)) (m.watchers ||= new Set()).add(ws);
    send(ws, { t: 'state', now: Date.now(), match: view(m, pid) });
    return;
  }
  if (!m) return send(ws, { t: 'error', msg: 'No match with that ID', for: msg.t });
  const me = colorOf(m, pid);

  switch (msg.t) {
    case 'join': {
      if (me) { broadcast(m); return; }
      if (m.status !== 'waiting') return send(ws, { t: 'error', msg: 'That match already has two players', for: 'join' });
      const free = m.players.w ? 'b' : 'w';
      m.players[free] = { pid, deposited: false };
      m.status = 'ready';
      broadcast(m); lobby();
      return;
    }
    case 'cancel': {
      if (!me || (m.status !== 'waiting' && m.status !== 'ready')) return;
      if (m.players.w?.deposited || m.players.b?.deposited) return send(ws, { t: 'error', msg: 'A deposit is in. Ask your opponent to withdraw first.' });
      m.status = 'cancelled';
      broadcast(m); lobby();
      return;
    }
    case 'deposit': {
      if (!me || m.status !== 'ready') return;
      m.players[me].deposited = true;
      if (m.players.w.deposited && m.players.b.deposited) { m.status = 'live'; m.turnAt = Date.now(); }
      broadcast(m);
      return;
    }
    case 'move': {
      if (!me || m.status !== 'live') return send(ws, { t: 'error', msg: 'The game is not live', for: 'move' });
      if (!tick(m)) { broadcast(m); return; }
      if (m.chess.turn() !== me) return send(ws, { t: 'error', msg: 'Not your turn', for: 'move', resync: true }), broadcast(m);
      // 1. The MoveCheck circuit (TapeOut) must accept the move.
      const fenBefore = m.chess.fen();
      let circuitOk = false;
      try { circuitOk = evalNand(MC, encodeInputs(fenBefore, String(msg.from), String(msg.to)))[0] === 1; } catch { circuitOk = false; }
      if (!circuitOk) { send(ws, { t: 'error', msg: 'Illegal move', for: 'move' }); broadcast(m); return; }
      // 2. chess.js applies it and adds the king-safety rule.
      let mv;
      try { mv = m.chess.move({ from: String(msg.from), to: String(msg.to), promotion: ['q', 'r', 'b', 'n'].includes(msg.promotion) ? msg.promotion : 'q' }); } catch { mv = null; }
      if (!mv) { send(ws, { t: 'error', msg: 'Illegal move', for: 'move' }); broadcast(m); return; }
      m.checks = (m.checks || 0) + 1;
      m.clock[me] += m.inc;
      m.lastMove = { from: mv.from, to: mv.to, san: mv.san, captured: mv.captured || null, color: me };
      if (m.drawOffer && m.drawOffer !== me) m.drawOffer = null; // moving declines a pending offer
      checkGameEnd(m);
      broadcast(m);
      return;
    }
    case 'resign': {
      if (!me || m.status !== 'live') return;
      tick(m);
      if (m.status === 'live') finish(m, other(me), 'Resignation');
      broadcast(m);
      return;
    }
    case 'draw-offer': {
      if (!me || m.status !== 'live' || m.drawOffer) return;
      m.drawOffer = me; broadcast(m); return;
    }
    case 'draw-accept': {
      if (!me || m.status !== 'live' || m.drawOffer !== other(me)) return;
      tick(m);
      if (m.status === 'live') finish(m, null, 'Agreement');
      broadcast(m);
      return;
    }
    case 'draw-decline': {
      if (!me || m.drawOffer !== other(me)) return;
      m.drawOffer = null; broadcast(m); return;
    }
    case 'rematch': {
      if (!me || m.status !== 'over' || m.next) return;
      if (!m.rematch) { m.rematch = me; broadcast(m); return; }
      if (m.rematch === me) return;
      // Both want it: same stake and clock, colours swapped, straight to deposits.
      const n = createMatch(m.players.b.pid, { stake: m.stake, token: m.token, tc: m.tc, color: 'w' });
      n.players.b = { pid: m.players.w.pid, deposited: false };
      n.status = 'ready';
      m.next = n.id;
      broadcast(m); broadcast(n); lobby();
      return;
    }
    default:
      send(ws, { t: 'error', msg: 'Unknown message' });
  }
}

// ---------------- sockets ----------------
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 256 * 1024 });
wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => (ws.isAlive = true));
  ws.on('message', (data) => {
    let msg;
    try { msg = JSON.parse(data); } catch { return send(ws, { t: 'error', msg: 'Bad message' }); }
    if (!msg || typeof msg.t !== 'string') return;
    try { handle(ws, msg); } catch (e) { console.error(e); send(ws, { t: 'error', msg: 'Server error' }); }
  });
  ws.on('close', () => {
    const set = sockets.get(ws.pid);
    if (set) { set.delete(ws); if (!set.size) sockets.delete(ws.pid); }
    for (const m of matches.values()) { m.watchers?.delete(ws); if (ws.pid && colorOf(m, ws.pid)) broadcast(m); }
    lobby();
  });
});

// Flags fall on the server, not the client. Also drop dead sockets and old finished games.
setInterval(() => {
  const now = Date.now();
  for (const m of matches.values()) {
    if (m.status === 'live') {
      const c = m.chess.turn();
      if (m.clock[c] - (now - m.turnAt) <= 0) { tick(m, now); broadcast(m); }
    }
    if ((m.status === 'over' || m.status === 'cancelled') && now - (m.result?.at || m.createdAt) > 6 * 3600e3) matches.delete(m.id);
  }
}, 200);
setInterval(() => { for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); } }, 15000);

server.listen(PORT, HOST, () => {
  console.log(`Chess Arena on http://${HOST}:${PORT}  (game server on /ws)`);
  console.log(`MoveCheck circuit: ${MC_INFO.gates} gates, netlist ${MC_INFO.netlistHash}; referee ${REFEREE.address}${process.env.REFEREE_KEY ? '' : ' (temporary key: set REFEREE_KEY)'}`);
});
