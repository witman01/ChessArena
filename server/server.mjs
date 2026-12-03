// Chess Arena game server: serves the web app and runs live matches over WebSocket.
// The server is the referee. It holds every game, checks every move with chess.js,
// runs the clocks, and decides results. Clients only send intentions.
// With ARENA_KEY and server/chain.json, stakes are real: they sit in ChessArenaEscrow on X Layer (see chain.mjs).
// Local settings (Privy keys, SMTP) come from a git-ignored .env file; on Render they are environment variables.
try { process.loadEnvFile(); } catch {}
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { Chess } from 'chess.js';
import { keccak256, JsonRpcProvider, Contract, hexlify } from 'ethers';
import { buildMoveCheck, encodeInputs } from '../tapeout/movecheck.mjs';
import { load as loadNetlist, evalNand, pack as packBits } from '../tapeout/netlist.mjs';
import { refereeWallet, signResult, matchKey } from './referee.mjs';
import { loadChain } from './chain.mjs';

// The MoveCheck circuit: the same netlist that is taped out on TapeOut (X Layer). Every move must
// pass it (piece, pattern, path, captures, castling, en passant, promotion); chess.js adds king safety.
const MC_BUILT = buildMoveCheck();
const MC = loadNetlist(MC_BUILT.bytes, MC_BUILT.nIn, MC_BUILT.nOut);
// Where MoveCheck lives on TapeOut (X Layer mainnet): tapeout/deployment.json holds the public addresses.
let MC_DEP = {}; try { MC_DEP = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'tapeout', 'deployment.json'), 'utf8')); } catch {}
const MC_INFO = { gates: MC_BUILT.gates, netlistHash: keccak256(MC_BUILT.bytes), cpu: process.env.MOVECHECK_CPU || MC_DEP.circuits || null, id: process.env.MOVECHECK_ID || MC_DEP.circuitId || null, tx: MC_DEP.tapeoutTx || null, onchain: false };
// Every move is also sent to the circuit on X Layer mainnet. Reading it is free (no gas, no wallet) and runs
// beside the game, so a slow network never holds up a move. The count of on-chain confirmations is shown in the game.
const MC_RPC = process.env.XLAYER_RPC || 'https://rpc.xlayer.tech';
const MC_CHAIN = MC_INFO.cpu && MC_INFO.id && process.env.MOVECHECK_ONCHAIN !== '0'
  ? new Contract(MC_INFO.cpu, ['function eval(uint256 id, bytes inputs) view returns (bytes)', 'function netlist(uint256 id) view returns (bytes)'], new JsonRpcProvider(MC_RPC, 196, { staticNetwork: true }))
  : null;
if (MC_CHAIN) MC_CHAIN.netlist(BigInt(MC_INFO.id)).then((nl) => { MC_INFO.onchain = keccak256(nl) === MC_INFO.netlistHash; console.log(`MoveCheck on TapeOut: circuit #${MC_INFO.id} on ${MC_INFO.cpu}, same netlist: ${MC_INFO.onchain}`); }).catch((e) => console.log('MoveCheck on-chain check skipped:', e.shortMessage || e.message));
function chainCheck(m, bits) {
  if (!MC_CHAIN || !MC_INFO.onchain) return;
  MC_CHAIN.eval(BigInt(MC_INFO.id), hexlify(packBits(bits))).then((out) => {
    m.chainChecks = (m.chainChecks || 0) + 1;
    if ((parseInt(out.slice(2, 4), 16) & 1) === 1) m.chainOk = (m.chainOk || 0) + 1; else console.error('MoveCheck on-chain disagreed', m.id);
    if (m.status === 'live') broadcast(m);
  }).catch(() => {});
}
// The referee key signs results for ChessArenaEscrow.settle(). Set REFEREE_KEY in production.
// When the chain is on, the arena key is the referee too (it is the referee the escrow was deployed with).
const CHAIN = loadChain(path.dirname(fileURLToPath(import.meta.url)));
const REFEREE = CHAIN.enabled ? CHAIN.wallet : refereeWallet(process.env.REFEREE_KEY);
const ESCROW = CHAIN.enabled ? { chainId: CHAIN.cfg.chainId, contract: CHAIN.cfg.escrow }
  : { chainId: +(process.env.CHAIN_ID || 196), contract: process.env.ESCROW_ADDRESS || '0x0000000000000000000000000000000000000000' };


const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'mockup');
const PORT = +(process.env.PORT || 5210);
// A fingerprint of the app files. Open tabs compare it on reconnect and reload themselves after a deploy.
const APP_VER = crypto.createHash('sha256').update(['index.html', 'app.js', 'chat.css', 'mobile.css', 'style.css'].map((f) => { try { return fs.readFileSync(path.join(ROOT, f)); } catch { return ''; } }).join('|')).digest('hex').slice(0, 12);
// Hosts like Railway and Render need the server to listen on every interface; locally it stays on this machine.
const HOST = process.env.HOST || (process.env.RAILWAY_ENVIRONMENT || process.env.RENDER ? '0.0.0.0' : '127.0.0.1');

// ---------------- static files ----------------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg', '.json': 'application/json', '.ico': 'image/x-icon',
};
const server = http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (p === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }).end('ok'); return; }
  if (process.env.REDIRECT_TO) { res.writeHead(301, { Location: process.env.REDIRECT_TO.replace(/\/$/, '') + req.url }).end(); return; }
  const avm = /^\/av\/([0-9a-f]{12})\.jpg$/.exec(p);
  if (avm) {
    const ph = photos.get(avm[1]);
    if (!ph) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable' }).end(ph.buf);
    return;
  }
  const blm = /^\/blob\/([0-9a-f]{24})$/.exec(p);
  if (blm) {
    const b = blobs.get(blm[1]);
    if (b) { res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'private, max-age=86400' }).end(b.buf); return; }
    // Not in memory (the server restarted): read it from the data folder.
    fs.readFile(path.join(BLOB_DIR, blm[1]), (err, buf) => {
      if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Gone'); return; }
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'private, max-age=86400' }).end(buf);
    });
    return;
  }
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

// ---------------- player directory ----------------
// Every player who has ever connected, by public id: name, country, public TapeRelay address and their record.
// It lets players find each other by username (online or not) and is saved to disk between restarts.
// It holds public data only; secret player ids never go in it.
const DIR_FILE = process.env.PLAYERS_FILE || path.join(path.dirname(fileURLToPath(import.meta.url)), 'data', 'players.json');
const dir = new Map(); // uid -> { uid, user, country, avatar, tr, seen, w, l, d }
// Profile photos: kept by public id and served at /av/<uid>.jpg so chat and search can show them.
const photos = new Map(); // uid -> { buf, v, b64 }
function setPhoto(uid, a) {
  if (!a || !a.startsWith('data:image/jpeg;base64,')) { photos.delete(uid); return; }
  const b64 = a.slice(23), v = crypto.createHash('sha256').update(b64).digest('hex').slice(0, 10);
  if (photos.get(uid)?.v !== v) photos.set(uid, { buf: Buffer.from(b64, 'base64'), v, b64 });
}
try {
  for (const e of JSON.parse(fs.readFileSync(DIR_FILE, 'utf8'))) if (e && /^[0-9a-f]{12}$/.test(e.uid)) {
    dir.set(e.uid, e);
    if (e.ph) setPhoto(e.uid, 'data:image/jpeg;base64,' + e.ph);
  }
} catch {}
// Usernames are unique. These are never given out.
const RESERVED = new Set(['guest', 'admin', 'arena', 'chessarena', 'system', 'support', 'moderator', 'practice_bot', 'taperelay', 'tapeout']);
/** The public id that owns this username, if any. */
function nameOwner(user) {
  for (const e of dir.values()) if (e.user === user) return e.uid;
  return null;
}
const nameFree = (user, uid) => user.length >= 3 && !RESERVED.has(user) && !/^guest/.test(user) && (() => { const o = nameOwner(user); return !o || o === uid; })();
let dirTimer = null;
function dirSave() {
  if (dirTimer) return;
  dirTimer = setTimeout(() => {
    dirTimer = null;
    const list = [...dir.values()].sort((a, b) => b.seen - a.seen).slice(0, 20000);
    fs.mkdir(path.dirname(DIR_FILE), { recursive: true }, () => fs.writeFile(DIR_FILE + '.tmp', JSON.stringify(list), (e) => { if (!e) fs.rename(DIR_FILE + '.tmp', DIR_FILE, () => {}); }));
  }, 2000);
  dirTimer.unref?.();
}
// Photos in private messages. The sender's browser encrypts each photo with a fresh key and uploads only the
// encrypted bytes here; the key travels to the other player inside the TapeRelay message. This server cannot see them.
const blobs = new Map(); // id -> { buf, at, pid }
const BLOB_MAX = 600 * 1024, BLOB_KEEP = 3 * 864e5, blobTimes = new Map();
const BLOB_DIR = path.join(path.dirname(DIR_FILE), 'blobs'); // encrypted bytes only, kept with the player directory
/** Photos are kept for 3 days, in memory and on disk. */
function blobSweep() {
  const now = Date.now();
  for (const [k, b] of blobs) if (now - b.at > BLOB_KEEP) blobs.delete(k);
  fs.readdir(BLOB_DIR, (err, names) => (names || []).filter((n) => /^[0-9a-f]{24}$/.test(n)).forEach((n) => {
    const f = path.join(BLOB_DIR, n);
    fs.stat(f, (e, st) => { if (!e && now - st.mtimeMs > BLOB_KEEP) fs.unlink(f, () => {}); });
  }));
}
blobSweep(); setInterval(blobSweep, 3600e3).unref();
function blobPut(ws, msg) {
  const pid = ws.pid, data = String(msg.data || '');
  if (!data || data.length > BLOB_MAX * 1.37) return send(ws, { t: 'error', msg: 'That photo is too large', for: 'blob', rid: msg.rid });
  const now = Date.now(), times = (blobTimes.get(pid) || []).filter((x) => now - x < 3600e3);
  if (times.length >= 40) return send(ws, { t: 'error', msg: 'Too many photos for now. Try again later.', for: 'blob', rid: msg.rid });
  times.push(now); blobTimes.set(pid, times);
  let buf; try { buf = Buffer.from(data, 'base64'); } catch { return send(ws, { t: 'error', msg: 'Bad photo', for: 'blob', rid: msg.rid }); }
  if (!buf.length || buf.length > BLOB_MAX) return send(ws, { t: 'error', msg: 'That photo is too large', for: 'blob', rid: msg.rid });
  for (const [k, b] of blobs) if (now - b.at > BLOB_KEEP) blobs.delete(k);
  while (blobs.size >= 800) blobs.delete(blobs.keys().next().value);
  const id = crypto.randomBytes(12).toString('hex');
  blobs.set(id, { buf, at: now, pid });
  fs.mkdir(BLOB_DIR, { recursive: true }, () => fs.writeFile(path.join(BLOB_DIR, id), buf, () => {}));
  send(ws, { t: 'blob-ok', rid: String(msg.rid || '').slice(0, 24), id });
}
const recOf = (uid) => { const e = dir.get(uid); return e ? { w: e.w || 0, l: e.l || 0, d: e.d || 0 } : { w: 0, l: 0, d: 0 }; };

// ---------------- chat ----------------
// One group room ("arena") for everyone, plus a private room per match for its two players.
const ARENA = 'arena';
const arenaChat = [];
// An example conversation so a new visitor sees how the Arena chat is used. Every message is marked
// "example" and the app labels it as such; these names are not real accounts.
{
  const P = { tobi_gm: 'NG', mei_chen: 'CN', lucas_br: 'BR', sumi_ink: 'JP', kwame_88: 'GH', priya_r: 'IN', adaeze_k: 'KE', jonas_de: 'DE' };
  const lines = [
    ['tobi_gm', 'gm everyone. anyone up for a 3+2 before work?'],
    ['mei_chen', "I'm in. 10 USDT?"],
    ['tobi_gm', 'make it 25, I need to win back yesterday'],
    ['mei_chen', 'deal, sending the link'],
    ['lucas_br', 'who else plays the London every single game'],
    ['sumi_ink', 'guilty. it just works under 3 minutes'],
    ['kwame_88', 'London players when you go ...Bf5 early: panic'],
    ['lucas_br', 'haha true'],
    ['priya_r', 'is there going to be a tournament this weekend?'],
    ['kwame_88', 'we should run an 8 player knockout. free entry, winner takes the prize pool'],
    ['priya_r', '+1. Saturday 18:00 UTC works for me'],
    ['sumi_ink', '16 would be better. two groups of 8, winners meet in the final'],
    ['adaeze_k', 'count me in. blitz or rapid?'],
    ['kwame_88', '5+0 for the early rounds, 10+0 for the final'],
    ['jonas_de', 'just won my first staked game. the payout was in my wallet before I closed the tab'],
    ['adaeze_k', 'nice! what stake?'],
    ['jonas_de', '5 USDT. starting small'],
    ['tobi_gm', 'gg @mei_chen, that endgame was brutal'],
    ['mei_chen', 'gg. rematch at 21:00?'],
    ['tobi_gm', 'yes, same stake'],
    ['lucas_br', 'anyone want a 10+0? I want longer games today'],
    ['priya_r', 'me. send it over'],
    ['sumi_ink', 'tip: in a private chat you can propose the time and stake before opening the match'],
    ['jonas_de', 'just tried that with a friend in Berlin. works well'],
    ['kwame_88', "so who's organising Saturday? I can make the bracket"],
    ['adaeze_k', 'do it. post the sign up here when it is ready'],
  ];
  const t0 = Date.now() - lines.length * 4 * 60e3;
  if (process.env.EXAMPLE_CHAT !== '0') lines.forEach(([user, text], i) => arenaChat.push({ id: 'ex' + i, from: '', user, country: P[user], avatar: `https://api.dicebear.com/9.x/avataaars/svg?seed=${user}&radius=50&backgroundColor=c0aede,d1d4f9,ffd5dc,ffdfbf,b6e3f4`, at: t0 + i * 4 * 60e3 + (i % 3) * 37e3, kind: 'text', text, example: true }));
}
const CHAT_KEEP = 120;
const chatTimes = new Map(); // pid -> recent send times, for rate limiting
let chatSeq = 0;
/** Photos are too big to copy into every message; chat shows the generated avatar for those. */
const chatAvatar = (a, uid) => {
  if (!a) return '';
  if (a.startsWith('https://api.dicebear.com/') || a.startsWith('/av/')) return a;
  const ph = uid && photos.get(uid);
  return ph && a.startsWith('data:image/jpeg;base64,') ? `/av/${uid}.jpg?v=${ph.v}` : '';
};
function chatAllowed(pid) {
  const now = Date.now();
  const t = (chatTimes.get(pid) || []).filter((x) => now - x < 8000);
  if (t.length >= 6) { chatTimes.set(pid, t); return false; }
  t.push(now); chatTimes.set(pid, t);
  return true;
}
/** A quoted message in a reply: only an id, a name and a short piece of text. */
function cleanRe(r) {
  if (!r || typeof r !== 'object') return undefined;
  const text = String(r.text || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 90);
  const id = String(r.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  if (!id) return undefined;
  return { id, user: String(r.user || '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20), text };
}
function chatMsg(pid, extra) {
  const pr = profiles.get(pid) || { user: 'guest', country: 'US', avatar: '' };
  return { id: ++chatSeq, from: uidOf(pid), user: pr.user, country: pr.country, avatar: chatAvatar(pr.avatar, uidOf(pid)), at: Date.now(), ...extra };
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
  if (!(avatar.startsWith('https://api.dicebear.com/') || avatar.startsWith('data:image/jpeg;base64,') || /^\/av\/[0-9a-f]{12}\.jpg\?v=[0-9a-f]{1,16}$/.test(avatar)) || avatar.length > 120000) avatar = '';
  return { user, country, avatar };
}

function createMatch(pid, { stake, token, tc, color }) {
  const s = Math.round(Number(stake) * 100) / 100;
  if (!(s >= 1 && s <= 100000)) throw new Error('Pick a stake between 1 and 100,000');
  if (!TCS[tc]) throw new Error('Unknown time control');
  const tok = token === 'USDC' && !CHAIN.enabled ? 'USDC' : 'USDT';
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
    return { ...(profiles.get(p.pid) || { user: 'guest', country: 'US', avatar: '' }), connected: online(p.pid), deposited: p.deposited, pending: !!p.pending, tx: p.tx || null, rec: recOf(uidOf(p.pid)), uid: uidOf(p.pid) };
  };
  return {
    id: m.id, stake: m.stake, token: m.token, tc: m.tc, status: m.status, you: colorOf(m, pid), tid: m.tid || null, tname: m.tname || null,
    onchain: CHAIN.enabled && !m.tid, refund: m.refund || null, why: m.why || null, quick: !!m.quick,
    players: { w: pl('w'), b: pl('b') },
    fen: m.chess.fen(), history: m.chess.history(), lastMove: m.lastMove,
    clock: { w: m.clock.w, b: m.clock.b, turn: m.chess.turn(), running: m.status === 'live', at: m.turnAt },
    inCheck: m.chess.inCheck(), referee: { checks: m.checks || 0, chainChecks: m.chainChecks || 0, chainOk: m.chainOk || 0, ...MC_INFO, address: REFEREE.address }, result: m.result, drawOffer: m.drawOffer, rematch: m.rematch, rematchNo: m.rematchNo || null, next: m.next,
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
  const people = [...sockets.keys()].filter((pid) => { const u = (profiles.get(pid) || {}).user; return u && u !== 'guest'; }).slice(0, 60).map((pid) => { const p = profiles.get(pid) || {}; return { uid: uidOf(pid), user: p.user || 'guest', country: p.country || 'US', avatar: chatAvatar(p.avatar, uidOf(pid)), tr: trOf.get(pid) || null, rec: recOf(uidOf(pid)) }; });
  const msg = JSON.stringify({ t: 'lobby', matches: open, online: sockets.size, people });
  for (const set of sockets.values()) for (const ws of set) if (ws.readyState === 1) ws.send(msg);
}

/** Charge the side to move for the time since its turn began. Returns false if its flag fell. */
function tick(m, now = Date.now()) {
  if (m.status !== 'live') return true;
  const c = m.chess.turn();
  m.clock[c] -= Math.max(0, now - m.turnAt);
  m.turnAt = Math.max(now, m.turnAt);
  if (m.clock[c] <= 0) { m.clock[c] = 0; finish(m, other(c), 'Timeout'); return false; }
  return true;
}
const faucetAt = new Map(); // address or pid -> last faucet time
/** The match this player is in right now (open, depositing or being played), if any. Tournament games aside. */
function activeOf(pid) { return [...matches.values()].find((x) => colorOf(x, pid) && ['waiting', 'ready', 'live'].includes(x.status) && !x.tid) || null; }
function joinMatch(m, pid) {
  const free = m.players.w ? 'b' : 'w';
  m.players[free] = { pid, deposited: false };
  m.status = 'ready'; m.readyAt = Date.now();
  broadcast(m); lobby();
}
function finish(m, winner, reason) {
  m.status = 'over';
  m.result = { winner, reason, at: Date.now() };
  m.drawOffer = null;
  const staked = !!(m.players.w?.tx && m.players.b?.tx);
  if (m.players.w && m.players.b && (staked || m.chess.history().length >= 2)) {
    for (const c of ['w', 'b']) {
      const uid = uidOf(m.players[c].pid), e = dir.get(uid); if (!e) continue;
      if (!winner) e.d = (e.d || 0) + 1; else if (winner === c) e.w = (e.w || 0) + 1; else e.l = (e.l || 0) + 1;
      // The player's money history: what each finished game paid or cost them.
      const o = c === 'w' ? 'b' : 'w', op = profiles.get(m.players[o].pid) || {};
      const out = !winner ? 'd' : winner === c ? 'w' : 'l';
      e.h = [{ id: m.id, stake: m.stake, token: m.token, tc: m.tc, out, net: out === 'w' ? m.stake : out === 'l' ? -m.stake : 0, staked, at: Date.now(), opp: { user: op.user || 'guest', country: op.country || 'US', avatar: chatAvatar(op.avatar || '', uidOf(m.players[o].pid)) } }, ...(e.h || [])].slice(0, 30);
      toPid(m.players[c].pid, { t: 'rec', rec: recOf(uid), hist: e.h });
    }
    dirSave();
  }
  if (m.tid) setTimeout(() => tResult(m), 0);
  // Sign the result for the escrow contract, then send it to both players.
  signResult(REFEREE, ESCROW, m.id, winner, m.chess.history())
    .then((proof) => {
      m.result.proof = { ...proof, chainId: ESCROW.chainId, contract: ESCROW.contract };
      // Real stakes: pay out on X Layer straight away (draws refund both players).
      if (CHAIN.enabled && m.players.w?.tx && m.players.b?.tx) {
        m.result.settle = { status: 'pending' };
        CHAIN.settle(proof)
          .then((tx) => {
            m.result.settle = { status: 'done', tx };
            for (const c of ['w', 'b']) { const e = dir.get(uidOf(m.players[c].pid)); const h = e && (e.h || []).find((x) => x.id === m.id); if (h) { h.tx = tx; toPid(m.players[c].pid, { t: 'rec', rec: recOf(e.uid), hist: e.h }); } }
            dirSave();
          })
          .catch((e) => { console.error('settle failed', m.id, e.message); m.result.settle = { status: 'failed', error: e.message }; })
          .finally(() => broadcast(m));
      }
      broadcast(m);
    })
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



// ---------------- Privy sign-in ----------------
// The app signs players in with Privy. The server checks the Privy access token (an ES256 JWT) against
// Privy's public keys, then ties the Privy account to one player identity, so the same person is the same
// player on every device.
const PRIVY_APP_ID = process.env.PRIVY_APP_ID || '';
const PRIVY_JWKS = PRIVY_APP_ID ? createRemoteJWKSet(new URL(`https://auth.privy.io/api/v1/apps/${PRIVY_APP_ID}/jwks.json`)) : null;
// A Privy account's player id is derived from the account with a server-only key, so it is the same on
// every device and after every restart or deploy, with nothing to store.
const ACCOUNT_KEY = process.env.ACCOUNT_SALT || process.env.ARENA_KEY || 'local-dev-only';
const pidOfAccount = (did) => 'a' + crypto.createHmac('sha256', ACCOUNT_KEY).update('ca-account:' + did).digest('hex').slice(0, 40);
async function privyAuth(ws, token) {
  if (!PRIVY_JWKS) return send(ws, { t: 'error', msg: 'Sign-in is not set up on this server', for: 'auth' });
  let did;
  try { ({ payload: { sub: did } } = await jwtVerify(String(token || ''), PRIVY_JWKS, { issuer: 'privy.io', audience: PRIVY_APP_ID })); }
  catch { return send(ws, { t: 'error', msg: 'Your sign-in expired. Sign in again.', for: 'auth' }); }
  const owner = pidOfAccount(did);
  if (owner !== ws.pid && !/^a[0-9a-f]{40}$/.test(ws.pid)) {
    // This browser was a guest player before signing in: free its name so the account can choose it.
    const oldUid = uidOf(ws.pid);
    if (dir.has(oldUid)) { dir.delete(oldUid); photos.delete(oldUid); dirSave(); }
  }
  // The account's profile, if it has one here. With none, the player sets one up.
  const ae = dir.get(uidOf(owner)), ap = profiles.get(owner);
  const prof = ap && ap.user && ap.user !== 'guest' ? ap : ae && ae.user && ae.user !== 'guest' ? ae : null;
  const profile = prof ? { user: prof.user, country: prof.country, avatar: chatAvatar(prof.avatar || '', uidOf(owner)) } : null;
  if (owner !== ws.pid) return send(ws, { t: 'auth-ok', switchTo: owner, profile });
  ws.did = did;
  send(ws, { t: 'auth-ok', profile });
}

// ---------------- direct messages ----------------
// Players are addressed by a public id derived from their secret player id, so the secret never leaves the server.
const uidOf = (pid) => crypto.createHash('sha256').update('ca-uid:' + pid).digest('hex').slice(0, 12);
const pidByUid = new Map();
const dms = new Map(); // "uidA:uidB" (sorted) -> messages
const dmKey = (a, b) => (a < b ? a + ':' + b : b + ':' + a);
function peerCard(uid) {
  const pid = pidByUid.get(uid), e = dir.get(uid) || {};
  const p = profiles.get(pid) || e;
  return { uid, user: p.user || 'guest', country: p.country || 'US', avatar: chatAvatar(p.avatar || '', uid), online: pid ? online(pid) : false, tr: (pid && trOf.get(pid)) || e.tr || null, rec: recOf(uid), seen: e.seen || 0 };
}
function dirTouch(pid) {
  const uid = uidOf(pid), p = profiles.get(pid) || {}, e = dir.get(uid) || { uid, w: 0, l: 0, d: 0 };
  e.user = p.user || e.user || 'guest'; e.country = p.country || e.country || 'US';
  if (p.avatar !== undefined && p.avatar.startsWith('/av/')) { e.avatar = p.avatar.startsWith('/av/' + uid + '.jpg') && photos.has(uid) ? p.avatar : ''; }
  else if (p.avatar !== undefined) { setPhoto(uid, p.avatar); e.avatar = chatAvatar(p.avatar || '', uid); e.ph = photos.get(uid)?.b64; if (!e.ph) delete e.ph; }
  if (trOf.get(pid)) e.tr = trOf.get(pid);
  e.seen = Date.now();
  dir.set(uid, e); dirSave();
}
/** Find players by username. Exact names first, then names that start with the search, then the rest; online players first. */
function findPlayers(q, me) {
  q = String(q || '').toLowerCase().replace(/^@/, '').replace(/[^a-z0-9_]/g, '').slice(0, 20);
  if (!q) return [];
  const out = [];
  for (const e of dir.values()) {
    if (e.uid === me || !e.user) continue;
    const i = e.user.indexOf(q);
    if (i < 0 || (e.user === 'guest' && q !== 'guest')) continue;
    const pid = pidByUid.get(e.uid);
    out.push({ e, on: pid && online(pid) ? 1 : 0, rank: e.user === q ? 0 : i === 0 ? 1 : 2 });
  }
  out.sort((a, b) => a.rank - b.rank || b.on - a.on || b.e.seen - a.e.seen);
  return out.slice(0, 25).map((x) => peerCard(x.e.uid));
}

// ---------------- TapeRelay directory ----------------
// Private messages are end-to-end encrypted in the browser and travel over TapeRelay (TapeOut's relay network),
// never through this server. TapeRelay only delivers mail from senders the recipient approved, so this server
// keeps a directory of each player's public TapeRelay address and tells players when someone has approved them.
// It never sees message text or keys.
const TR_RE = /^key:0x[0-9a-f]{40}@relay1\.taperelay\.com$/;
const trOf = new Map();        // pid -> TapeRelay address
const pidByTr = new Map();     // TapeRelay address -> pid
const trAllowedBy = new Map(); // TapeRelay address -> Set of addresses it approved
function trDirectory(pid) {
  const me = uidOf(pid);
  return [...dir.values()].filter((e) => e.tr && e.uid !== me).sort((a, b) => b.seen - a.seen).slice(0, 500)
    .map((e) => { const p = pidByUid.get(e.uid); return { uid: e.uid, tr: e.tr, user: e.user, country: e.country, avatar: e.avatar || '', online: p ? online(p) : false }; });
}
function trHello(ws, msg) {
  const pid = ws.pid, tr = String(msg.account || '');
  if (!TR_RE.test(tr)) return send(ws, { t: 'error', msg: 'Bad TapeRelay address', for: 'tr' });
  const old = trOf.get(pid); if (old && old !== tr) pidByTr.delete(old);
  trOf.set(pid, tr); pidByTr.set(tr, pid); dirTouch(pid);
  const set = new Set((Array.isArray(msg.allowed) ? msg.allowed : []).map(String).filter((a) => TR_RE.test(a)).slice(0, 5000));
  trAllowedBy.set(tr, set);
  const readyBy = [...trAllowedBy].filter(([a, s]) => a !== tr && s.has(tr)).map(([a]) => a);
  send(ws, { t: 'tr-dir', list: trDirectory(pid), readyBy });
  const me = { uid: uidOf(pid), tr, user: (profiles.get(pid) || {}).user || 'guest', country: (profiles.get(pid) || {}).country || 'US', avatar: chatAvatar((profiles.get(pid) || {}).avatar || '', uidOf(pid)) };
  for (const p of sockets.keys()) if (p !== pid) toPid(p, { t: 'tr-new', peer: me });
  for (const a of set) { const p = pidByTr.get(a); if (p && p !== pid) toPid(p, { t: 'tr-ready', tr, uid: me.uid }); }
}
function trAllowed(ws, msg) {
  const tr = trOf.get(ws.pid); if (!tr) return;
  const set = trAllowedBy.get(tr) || new Set();
  for (const a of (Array.isArray(msg.accounts) ? msg.accounts : []).slice(0, 500).map(String)) {
    if (!TR_RE.test(a) || set.has(a)) continue;
    if (set.size < 5000) set.add(a);
    const p = pidByTr.get(a); if (p && p !== ws.pid) toPid(p, { t: 'tr-ready', tr, uid: uidOf(ws.pid) });
  }
  trAllowedBy.set(tr, set);
}
/** Match proposals in private messages: "play at 21:00, 25 USDT, 3+2". Only these fields pass through. */
function cleanDmData(d) {
  if (!d || typeof d !== 'object') return null;
  const oid = String(d.oid || '').replace(/[^a-z0-9]/gi, '').slice(0, 16);
  if (!oid) return null;
  if (d.k === 'offer') {
    const stake = Number(d.stake), at = Number(d.at) || 0;
    if (!(stake > 0 && stake <= 100000) || !/^\d{1,2}\+\d{1,2}$/.test(String(d.tc))) return null;
    return { k: 'offer', oid, stake, tc: String(d.tc), at: at > 0 && at < Date.now() + 14 * 864e5 ? at : 0 };
  }
  if (d.k === 'offer-reply') return { k: 'offer-reply', oid, ok: !!d.ok };
  if (d.k === 'img') { const bid = String(d.bid || ''), key = String(d.key || ''), iv = String(d.iv || ''); return /^[0-9a-f]{24}$/.test(bid) && /^[A-Za-z0-9+/=_-]{40,48}$/.test(key) && /^[A-Za-z0-9+/=_-]{14,20}$/.test(iv) ? { k: 'img', oid, bid, key, iv, w: Math.min(4000, Math.max(1, Number(d.w) || 1)), h: Math.min(4000, Math.max(1, Number(d.h) || 1)) } : null; }
  if (d.k === 'invite') { const mid = String(d.mid || '').toUpperCase(); return /^CA-[A-Z0-9]{6}$/.test(mid) ? { k: 'invite', oid, mid, stake: Number(d.stake) || 0, tc: String(d.tc || '').slice(0, 5) } : null; }
  return null;
}
function dmHistory(pid) {
  const me = uidOf(pid), out = [];
  for (const [k, msgs] of dms) {
    const [a, b] = k.split(':');
    if (a !== me && b !== me) continue;
    out.push({ peer: peerCard(a === me ? b : a), msgs: msgs.slice(-60) });
  }
  return out;
}

// ---------------- tournaments ----------------
// Knockout tournaments of 4 or 8. When every seat is taken the bracket is drawn at random and the
// games start by themselves (entry fees are the stake, so there are no per-game deposits).
// A drawn tournament game goes to Black (the Armageddon rule), so every game has a winner.
const tournaments = new Map();
const PRIZES = { 4: [0.7, 0.3], 8: [0.6, 0.25, 0.075, 0.075] };
const T_GRACE = process.env.ARENA_TEST ? 300 : 10000;   // seconds of grace before a tournament clock starts
const T_NEXT = process.env.ARENA_TEST ? 200 : 5000;    // pause before the next round is paired
let tSeq = 0;
function createTournament(host, o = {}) {
  const size = [4, 8].includes(+o.size) ? +o.size : 4;
  // Entry is free for now: staked tournament entries need their own escrow, which is not built yet.
  const fee = 0;
  if (!TCS[o.tc] || o.tc === 'test' && !process.env.ARENA_TEST) throw new Error('Unknown time control');
  let id; do { id = 'T-' + Array.from(crypto.randomBytes(4), (x) => ID_CHARS[x % ID_CHARS.length]).join(''); } while (tournaments.has(id));
  const name = String(o.name || '').replace(/[^\p{L}\p{N} .,'!&#-]/gu, '').trim().slice(0, 40) || `Arena Cup #${++tSeq}`;
  const t = { id, name, size, fee, token: o.token === 'USDC' ? 'USDC' : 'USDT', tc: o.tc, host, players: [], status: 'open', rounds: [], champion: null, runnerUp: null, createdAt: Date.now(), system: host === 'system' };
  tournaments.set(id, t);
  return t;
}
function ensureOpenTournament() {
  if (![...tournaments.values()].some((t) => t.system && t.status === 'open')) createTournament('system', { name: 'Arena Rapid Cup', size: 4, fee: 0, token: 'USDT', tc: process.env.ARENA_TEST_TC || '3+2' });
}
function tView(t, pid) {
  const card = (p) => (p ? { ...peerCard(uidOf(p)), you: p === pid } : null);
  const pool = +(t.fee * t.size).toFixed(2);
  const cur = t.rounds[t.rounds.length - 1] || [];
  const mine = cur.find((g) => !g.winner && g.mid && (g.a === pid || g.b === pid));
  const out = t.status === 'live' && t.players.includes(pid) && !cur.some((g) => g.a === pid || g.b === pid);
  return {
    id: t.id, name: t.name, size: t.size, fee: t.fee, token: t.token, tc: t.tc, status: t.status, pool,
    prizes: PRIZES[t.size].map((x) => +(x * pool).toFixed(2)), players: t.players.map(card), joined: t.players.includes(pid),
    rounds: t.rounds.map((r) => r.map((g) => ({ a: card(g.a), b: card(g.b), winner: g.winner ? uidOf(g.winner) : null, match: g.mid, status: g.mid ? matches.get(g.mid)?.status || 'over' : 'pending' }))),
    champion: card(t.champion), runnerUp: card(t.runnerUp), myMatch: mine ? mine.mid : null, out, mine: t.host === pid,
  };
}
function tBroadcast() {
  const list = [...tournaments.values()].sort((a, b) => (a.status === 'done') - (b.status === 'done') || b.createdAt - a.createdAt).slice(0, 20);
  for (const pid of sockets.keys()) toPid(pid, { t: 'tournaments', list: list.map((t) => tView(t, pid)) });
}
function tGame(t, g) {
  const m = createMatch(g.a, { stake: 1, token: t.token, tc: t.tc, color: 'w' });
  m.stake = 0; m.tid = t.id; m.tname = t.name;
  m.players.w.deposited = true;
  m.players.b = { pid: g.b, deposited: true };
  m.status = 'live';
  m.turnAt = Date.now() + T_GRACE;
  g.mid = m.id;
  broadcast(m);
}
function tStart(t) {
  t.status = 'live';
  const p = [...t.players];
  for (let i = p.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [p[i], p[j]] = [p[j], p[i]]; }
  const round = [];
  for (let i = 0; i < p.length; i += 2) round.push({ a: p[i], b: p[i + 1], mid: null, winner: null });
  t.rounds = [round];
  round.forEach((g) => tGame(t, g));
  ensureOpenTournament();
  tBroadcast();
}
function tResult(m) {
  const t = tournaments.get(m.tid);
  if (!t || t.status !== 'live') return;
  const r = t.rounds[t.rounds.length - 1];
  const g = r.find((x) => x.mid === m.id);
  if (!g || g.winner) return;
  g.winner = m.players[m.result.winner || 'b'].pid;
  if (r.every((x) => x.winner)) {
    if (r.length === 1) {
      t.status = 'done'; t.champion = g.winner; t.runnerUp = g.a === g.winner ? g.b : g.a; t.finishedAt = Date.now();
      ensureOpenTournament();
    } else {
      const next = [];
      for (let i = 0; i < r.length; i += 2) next.push({ a: r[i].winner, b: r[i + 1].winner, mid: null, winner: null });
      t.rounds.push(next);
      setTimeout(() => { next.forEach((x) => tGame(t, x)); tBroadcast(); }, T_NEXT);
    }
  }
  tBroadcast();
}
function tHandle(ws, pid, msg) {
  if (msg.t === 't-list') return send(ws, { t: 'tournaments', list: [...tournaments.values()].slice(-20).map((t) => tView(t, pid)) });
  if (msg.t === 't-create') {
    try { const t = createTournament(pid, msg); t.players.push(pid); send(ws, { t: 't-created', id: t.id }); tBroadcast(); }
    catch (e) { send(ws, { t: 'error', msg: e.message, for: 't-create' }); }
    return;
  }
  const t = tournaments.get(String(msg.id || '').toUpperCase());
  if (!t) return send(ws, { t: 'error', msg: 'No tournament with that ID', for: msg.t });
  if (msg.t === 't-join') {
    if (t.status !== 'open') return send(ws, { t: 'error', msg: 'Registration for that tournament is closed', for: 't-join' });
    if (t.players.includes(pid)) return;
    if ([...tournaments.values()].some((x) => x !== t && x.status !== 'done' && x.players.includes(pid))) return send(ws, { t: 'error', msg: 'You are already in another tournament', for: 't-join' });
    t.players.push(pid);
    if (t.players.length === t.size) tStart(t); else tBroadcast();
    return;
  }
  if (msg.t === 't-leave') {
    if (t.status !== 'open' || !t.players.includes(pid)) return;
    t.players = t.players.filter((x) => x !== pid);
    if (!t.players.length && !t.system) tournaments.delete(t.id);
    tBroadcast();
  }
}
ensureOpenTournament();

// ---------------- messages ----------------
function handle(ws, msg) {
  const pid = ws.pid;
  if (msg.t === 'hello') {
    if (typeof msg.pid !== 'string' || !/^[a-zA-Z0-9_-]{16,64}$/.test(msg.pid)) return send(ws, { t: 'error', msg: 'Bad player id' });
    if (ws.pid && ws.pid !== msg.pid) sockets.get(ws.pid)?.delete(ws);
    ws.pid = msg.pid;
    const hp = cleanProfile(msg);
    if (/^guest/.test(hp.user) || !nameFree(hp.user, uidOf(ws.pid))) hp.user = 'guest'; // no name yet, or it belongs to another player
    profiles.set(ws.pid, hp);
    if (!sockets.has(ws.pid)) sockets.set(ws.pid, new Set());
    sockets.get(ws.pid).add(ws);
    pidByUid.set(uidOf(ws.pid), ws.pid);
    dirTouch(ws.pid);
    send(ws, { t: 'hello-ok', uid: uidOf(ws.pid), user: hp.user, chain: CHAIN.public, rec: recOf(uidOf(ws.pid)), hist: (dir.get(uidOf(ws.pid)) || {}).h || [], ver: APP_VER });
    send(ws, { t: 'dm-history', threads: dmHistory(ws.pid) });
    send(ws, { t: 'tournaments', list: [...tournaments.values()].sort((a, b) => (a.status === 'done') - (b.status === 'done') || b.createdAt - a.createdAt).slice(0, 20).map((t) => tView(t, ws.pid)) });
    send(ws, { t: 'chat-history', room: ARENA, msgs: arenaChat });
    // Resume any unfinished match this player is in, newest first.
    const mine = [...matches.values()].filter((m) => colorOf(m, ws.pid) && m.status !== 'over' && m.status !== 'cancelled').pop();
    if (mine) broadcast(mine);
    for (const m of matches.values()) if (colorOf(m, ws.pid) && m.status !== 'cancelled') broadcast(m);
    lobby();
    return;
  }
  if (!pid) return send(ws, { t: 'error', msg: 'Say hello first' });

  if (msg.t === 'name-check') { const user = cleanProfile({ user: msg.user }).user; return send(ws, { t: 'name', user, ok: nameFree(user, uidOf(pid)) }); }
  if (msg.t === 'profile') {
    const np = cleanProfile(msg);
    if (!nameFree(np.user, uidOf(pid))) return send(ws, { t: 'error', for: 'name', user: np.user, msg: np.user.length < 3 ? 'Use at least 3 characters' : '@' + np.user + ' is taken. Try another.' });
    profiles.set(pid, np); dirTouch(pid); send(ws, { t: 'profile-ok', user: np.user });
    { const card = peerCard(uidOf(pid)); for (const p of sockets.keys()) if (p !== pid) toPid(p, { t: 'peer', peer: card }); } for (const m of matches.values()) if (colorOf(m, pid)) broadcast(m); lobby(); return; }

  if (msg.t === 'chat' && (msg.room || ARENA) === ARENA) {
    const text = cleanText(msg.text);
    if (!text) return;
    if (!chatAllowed(pid)) return send(ws, { t: 'error', msg: 'Slow down a little', for: 'chat' });
    pushArena(chatMsg(pid, { kind: 'text', text, re: cleanRe(msg.re) }));
    return;
  }
  if (msg.t === 'chat') {
    const m = matches.get(String(msg.room || '').toUpperCase());
    if (!m || !colorOf(m, pid)) return send(ws, { t: 'error', msg: 'You are not in that match', for: 'chat' });
    const text = cleanText(msg.text);
    if (!text) return;
    if (!chatAllowed(pid)) return send(ws, { t: 'error', msg: 'Slow down a little', for: 'chat' });
    pushMatchChat(m, chatMsg(pid, { kind: 'text', text, re: cleanRe(msg.re) }));
    return;
  }
  if (msg.t === 'dm') {
    const to = String(msg.to || ''), dest = pidByUid.get(to);
    if (!dest && !dir.has(to)) return send(ws, { t: 'error', msg: 'No player with that id', for: 'dm' });
    if (dest === pid) return send(ws, { t: 'error', msg: "You can't message yourself", for: 'dm' });
    const data = cleanDmData(msg.data);
    const text = data ? '' : cleanText(msg.text);
    if (!text && !data) return;
    if (!chatAllowed(pid)) return send(ws, { t: 'error', msg: 'Slow down a little', for: 'dm' });
    const me = uidOf(pid), cm = chatMsg(pid, data ? { kind: data.k, text: '', data } : { kind: 'text', text, re: cleanRe(msg.re) }), k = dmKey(me, to);
    const list = dms.get(k) || []; list.push(cm); if (list.length > 150) list.splice(0, list.length - 150); dms.set(k, list);
    toPid(pid, { t: 'dm', with: to, peer: peerCard(to), msg: cm });
    if (dest) toPid(dest, { t: 'dm', with: me, peer: peerCard(me), msg: cm });
    return;
  }
  if (msg.t === 'find') return send(ws, { t: 'found', q: String(msg.q || '').slice(0, 24), list: findPlayers(msg.q, uidOf(pid)) });
  if (msg.t === 'tr-hello') return trHello(ws, msg);
  if (msg.t === 'blob-put') return blobPut(ws, msg);
  if (msg.t === 'tr-allowed') return trAllowed(ws, msg);
  if (msg.t === 'auth') return void privyAuth(ws, msg.token);
  if (msg.t && msg.t.startsWith('t-')) return tHandle(ws, pid, msg);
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
    const busy = activeOf(pid);
    if (busy) return send(ws, { t: 'error', msg: `Finish your match ${busy.id} first`, for: 'create', busy: busy.id });
    try {
      const m = createMatch(pid, msg);
      send(ws, { t: 'created', id: m.id });
      broadcast(m); lobby();
    } catch (e) { send(ws, { t: 'error', msg: e.message, for: 'create' }); }
    return;
  }

  if (msg.t === 'balance') {
    if (!CHAIN.enabled || !CHAIN.isAddress(msg.address)) return;
    CHAIN.balance(msg.address).then((amount) => send(ws, { t: 'balance', address: msg.address, amount })).catch(() => {});
    return;
  }
  if (msg.t === 'faucet') {
    if (!CHAIN.enabled) return send(ws, { t: 'error', msg: 'Test USDT is only on the testnet arena', for: 'faucet' });
    if (!CHAIN.isAddress(msg.address)) return send(ws, { t: 'error', msg: 'Your wallet is still being created. Try again in a moment.', for: 'faucet' });
    const k = msg.address.toLowerCase(), now = Date.now(), gap = process.env.ARENA_TEST ? 0 : 10 * 60e3;
    if ((faucetAt.get(k) || 0) + gap > now || (faucetAt.get(pid) || 0) + gap > now) return send(ws, { t: 'error', msg: 'You just got test USDT. Try again in a few minutes.', for: 'faucet' });
    faucetAt.set(k, now); faucetAt.set(pid, now);
    CHAIN.balance(msg.address).then((bal) => {
      if (bal >= 500) { faucetAt.delete(k); faucetAt.delete(pid); return send(ws, { t: 'error', msg: 'You already have plenty of test USDT', for: 'faucet' }); }
      return CHAIN.faucet(msg.address, CHAIN.public.faucet).then(async (tx) => {
        send(ws, { t: 'faucet-ok', tx, amount: CHAIN.public.faucet });
        send(ws, { t: 'balance', address: msg.address, amount: await CHAIN.balance(msg.address) });
      });
    }).catch((e) => { faucetAt.delete(k); faucetAt.delete(pid); send(ws, { t: 'error', msg: 'Faucet: ' + e.message, for: 'faucet' }); });
    return;
  }
  if (msg.t === 'quick') {
    // One tap to a game: take an open match with the same stake (and clock if possible), or open one.
    const active = [...matches.values()].find((x) => colorOf(x, pid) && ['waiting', 'ready', 'live'].includes(x.status) && !x.tid);
    if (active) return broadcast(active);
    const stake = Math.round(Number(msg.stake) * 100) / 100 || 10, tc = TCS[msg.tc] ? msg.tc : '3+2';
    const open = [...matches.values()].filter((x) => x.status === 'waiting' && !colorOf(x, pid) && online(x.host) && x.token === 'USDT');
    const pick = open.find((x) => x.stake === stake && x.tc === tc) || open.find((x) => x.stake === stake);
    if (pick) { joinMatch(pick, pid); return; }
    try {
      const n = createMatch(pid, { stake, token: 'USDT', tc, color: 'r' });
      n.quick = true;
      send(ws, { t: 'created', id: n.id });
      const c = n.players.w ? 'w' : 'b';
      if (chatAllowed(pid)) pushArena(chatMsg(pid, { kind: 'invite', match: { id: n.id, stake: n.stake, token: n.token, tc: n.tc, hostColor: c } }));
      broadcast(n); lobby();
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
      { const busy = activeOf(pid); if (busy) return send(ws, { t: 'error', msg: `Finish your match ${busy.id} first`, for: 'join', busy: busy.id }); }
      joinMatch(m, pid);
      return;
    }
    case 'cancel': {
      if (!me || (m.status !== 'waiting' && m.status !== 'ready')) return;
      if (m.players.w?.pending || m.players.b?.pending) return send(ws, { t: 'error', msg: 'A deposit is confirming on X Layer. Try again in a few seconds.' });
      if (!CHAIN.enabled && (m.players.w?.deposited || m.players.b?.deposited)) return send(ws, { t: 'error', msg: 'A deposit is in. Ask your opponent to withdraw first.' });
      cancelMatch(m);
      return;
    }
    case 'deposit': {
      if (!me || m.status !== 'ready') return;
      const p = m.players[me];
      if (p.deposited || p.pending) return broadcast(m);
      if (!CHAIN.enabled) {
        p.deposited = true;
        if (m.players.w.deposited && m.players.b.deposited) { m.status = 'live'; m.turnAt = Date.now(); }
        broadcast(m);
        return;
      }
      // Real stake. Step 1: the player asks and gets back exactly what to sign. Step 2: they send the signature.
      if (!CHAIN.isAddress(msg.address)) return send(ws, { t: 'error', msg: 'Your wallet is still being created. Try again in a moment.', for: 'deposit' });
      if (!msg.sig) {
        CHAIN.balance(msg.address).then((bal) => {
          if (bal < m.stake) return send(ws, { t: 'error', msg: `You need ${m.stake} ${CHAIN.public.symbol} and have ${bal}. Tap "Get test USDT" first.`, for: 'deposit', low: true });
          const td = CHAIN.depositRequest(m.id, msg.address, m.stake, me === 'w');
          p.ask = td;
          send(ws, { t: 'deposit-sign', id: m.id, typedData: td });
        }).catch((e) => send(ws, { t: 'error', msg: 'Could not reach X Layer: ' + e.message, for: 'deposit' }));
        return;
      }
      const td = p.ask;
      if (!td || td.message.player.toLowerCase() !== String(msg.address).toLowerCase()) return send(ws, { t: 'error', msg: 'Start the deposit again', for: 'deposit' });
      p.ask = null; p.pending = true; p.address = td.message.player;
      broadcast(m);
      CHAIN.deposit(td, String(msg.sig))
        .then((tx) => {
          p.pending = false; p.deposited = true; p.tx = tx;
          if (m.status === 'ready' && m.players.w?.deposited && m.players.b?.deposited) { m.status = 'live'; m.turnAt = Date.now(); }
          toPid(pid, { t: 'deposit-ok', id: m.id, tx });
        })
        .catch((e) => { p.pending = false; send(ws, { t: 'error', msg: 'Deposit failed: ' + e.message, for: 'deposit' }); })
        .finally(() => broadcast(m));
      return;
    }
    case 'move': {
      if (!me || m.status !== 'live') return send(ws, { t: 'error', msg: 'The game is not live', for: 'move' });
      if (!tick(m)) { broadcast(m); return; }
      if (m.chess.turn() !== me) return send(ws, { t: 'error', msg: 'Not your turn', for: 'move', resync: true }), broadcast(m);
      // 1. The MoveCheck circuit (TapeOut) must accept the move.
      const fenBefore = m.chess.fen();
      let circuitOk = false;
      let mcBits = null;
      try { mcBits = encodeInputs(fenBefore, String(msg.from), String(msg.to)); circuitOk = evalNand(MC, mcBits)[0] === 1; } catch { circuitOk = false; }
      if (!circuitOk) { send(ws, { t: 'error', msg: 'Illegal move', for: 'move' }); broadcast(m); return; }
      // 2. chess.js applies it and adds the king-safety rule.
      let mv;
      try { mv = m.chess.move({ from: String(msg.from), to: String(msg.to), promotion: ['q', 'r', 'b', 'n'].includes(msg.promotion) ? msg.promotion : 'q' }); } catch { mv = null; }
      if (!mv) { send(ws, { t: 'error', msg: 'Illegal move', for: 'move' }); broadcast(m); return; }
      m.checks = (m.checks || 0) + 1;
      chainCheck(m, mcBits);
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
      if (!me || m.status !== 'over' || m.next || m.tid) return;
      if (!m.rematch) { m.rematch = me; m.rematchNo = null; broadcast(m); return; }
      if (m.rematch === me) return;
      // Both want it: same stake and clock, colours swapped, straight to deposits.
      const n = createMatch(m.players.b.pid, { stake: m.stake, token: m.token, tc: m.tc, color: 'w' });
      n.players.b = { pid: m.players.w.pid, deposited: false };
      n.status = 'ready'; n.readyAt = Date.now();
      m.next = n.id;
      broadcast(m); broadcast(n); lobby();
      return;
    }
    case 'rematch-no': {
      if (!me || m.status !== 'over' || !m.rematch || m.rematch === me) return;
      m.rematch = null; m.rematchNo = me; broadcast(m);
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
/** Call off a match before it starts. A stake already in the escrow goes straight back to its owner. */
function cancelMatch(m, why) {
  const staked = ['w', 'b'].find((c) => m.players[c]?.tx);
  m.status = 'cancelled'; m.why = why || null;
  if (staked && CHAIN.enabled) {
    m.refund = { status: 'pending', to: staked };
    CHAIN.cancel(m.id)
      .then((tx) => { m.refund = { status: 'done', tx, to: staked }; })
      .catch((e) => { console.error('refund failed', m.id, e.message); m.refund = { status: 'failed', error: e.message, to: staked }; })
      .finally(() => broadcast(m));
  }
  broadcast(m); lobby();
}
const DEPOSIT_WAIT = 3 * 60e3; // after this long without the second stake, the first one is refunded
setInterval(() => {
  const now = Date.now();
  for (const m of matches.values()) {
    if (m.status === 'ready' && m.readyAt && now - m.readyAt > DEPOSIT_WAIT && !m.players.w?.pending && !m.players.b?.pending && !(m.players.w?.deposited && m.players.b?.deposited)) cancelMatch(m, 'The other player did not deposit in time. Any stake paid in goes back.');
    if (m.status === 'live') {
      const c = m.chess.turn();
      if (m.clock[c] - Math.max(0, now - m.turnAt) <= 0) { tick(m, now); broadcast(m); }
    }
    if ((m.status === 'over' || m.status === 'cancelled') && now - (m.result?.at || m.createdAt) > 6 * 3600e3) matches.delete(m.id);
  }
}, 200);
setInterval(() => { for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); } }, 15000);

// Render's free plan puts the service to sleep after 15 idle minutes, and the first player then waits up to a minute.
// Pinging our own public URL every 10 minutes keeps it awake (one service running all month fits the free hours).
const SELF_URL = process.env.KEEP_AWAKE_URL || process.env.RENDER_EXTERNAL_URL; // Railway does not sleep, so no self-ping there
if (SELF_URL && process.env.KEEP_AWAKE !== '0') setInterval(() => fetch(SELF_URL.replace(/\/$/, '') + '/healthz').catch(() => {}), 10 * 60 * 1000).unref();

server.listen(PORT, HOST, () => {
  console.log(`Chess Arena on http://${HOST}:${PORT}  (game server on /ws)`);
  if (SELF_URL && process.env.KEEP_AWAKE !== '0') console.log(`Keep-awake: pinging ${SELF_URL}/healthz every 10 min`);
  console.log(`Privy sign-in: ${PRIVY_APP_ID ? 'on (app ' + PRIVY_APP_ID + ')' : 'off'}`);
  console.log(CHAIN.enabled ? `Stakes: real, on ${CHAIN.cfg.name} (chain ${CHAIN.cfg.chainId}), escrow ${CHAIN.cfg.escrow}, token ${CHAIN.cfg.token}; arena ${CHAIN.address}` : `Stakes: simulated (${CHAIN.reason})`);
  if (CHAIN.enabled) CHAIN.gas().then((g) => console.log(`Arena gas: ${g} OKB${g < 0.01 ? '  <- top this up from the faucet' : ''}`)).catch((e) => console.log('Chain RPC not reachable:', e.message));
  console.log(`MoveCheck circuit: ${MC_INFO.gates} gates, netlist ${MC_INFO.netlistHash}; referee ${REFEREE.address}${CHAIN.enabled || process.env.REFEREE_KEY ? "" : " (temporary key: set REFEREE_KEY)"}`);
});
