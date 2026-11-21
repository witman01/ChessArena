// Chess Arena game server: serves the web app and runs live matches over WebSocket.
// The server is the referee. It holds every game, checks every move with chess.js,
// runs the clocks, and decides results. Clients only send intentions.
// Stakes and deposits are simulated here; X Layer and TapeOut come later.
// Local settings (Privy keys, SMTP) come from a git-ignored .env file; on Render they are environment variables.
try { process.loadEnvFile(); } catch {}
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import nodemailer from 'nodemailer';
import { createRemoteJWKSet, jwtVerify } from 'jose';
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
  return { id: ++chatSeq, from: uidOf(pid), user: pr.user, country: pr.country, avatar: chatAvatar(pr.avatar), at: Date.now(), ...extra };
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
    return { ...(profiles.get(p.pid) || { user: 'guest', country: 'US', avatar: '' }), connected: online(p.pid), deposited: p.deposited, rating: 1500, uid: uidOf(p.pid) };
  };
  return {
    id: m.id, stake: m.stake, token: m.token, tc: m.tc, status: m.status, you: colorOf(m, pid), tid: m.tid || null, tname: m.tname || null,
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
  const people = [...sockets.keys()].slice(0, 60).map((pid) => { const p = profiles.get(pid) || {}; return { uid: uidOf(pid), user: p.user || 'guest', country: p.country || 'US', avatar: chatAvatar(p.avatar) }; });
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
function finish(m, winner, reason) {
  m.status = 'over';
  m.result = { winner, reason, at: Date.now() };
  m.drawOffer = null;
  if (m.tid) setTimeout(() => tResult(m), 0);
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



// ---------------- email alerts ----------------
// A player gets an email when someone they've played before sends them a DM and they haven't read or
// answered it within 10 minutes. The address is confirmed with a 6-digit code first.
// Sending needs SMTP settings (a Gmail account with an app password works):
//   SMTP_USER, SMTP_PASS, optional SMTP_HOST (smtp.gmail.com), SMTP_PORT (465), MAIL_FROM, SITE_URL.
const MAIL = process.env.ARENA_TEST
  ? { t: nodemailer.createTransport({ jsonTransport: true }), test: true }
  : process.env.SMTP_USER && process.env.SMTP_PASS
    ? { t: nodemailer.createTransport({ host: process.env.SMTP_HOST || 'smtp.gmail.com', port: +(process.env.SMTP_PORT || 465), secure: String(process.env.SMTP_PORT || 465) === '465', auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } }) }
    : null;
const MAIL_FROM = process.env.MAIL_FROM || `Chess Arena <${process.env.SMTP_USER || 'alerts@chess-arena.local'}>`;
const SITE = process.env.SITE_URL || 'https://chess-arena-live.onrender.com';
const alerts = new Map(); // pid -> { email, verified, pending, code, codeAt, tries, prefs, last }
const ALERT_GAP = process.env.ARENA_TEST ? 0 : 15 * 60e3; // at most one email per conversation/match every 15 minutes
const escHtml = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function mailHtml(title, body, cta) {
  return `<div style="background:#1A120E;padding:32px 16px;font-family:Inter,Segoe UI,Arial,sans-serif">
  <div style="max-width:480px;margin:0 auto;background:#fffaf3;border-radius:16px;overflow:hidden">
    <div style="background:linear-gradient(160deg,#6B4A2E,#3A2418);padding:22px 24px;color:#F3E6D0;font:700 18px Georgia,serif">♞ Chess Arena</div>
    <div style="padding:24px;color:#3A2418;font-size:15px;line-height:1.6">
      <h1 style="margin:0 0 10px;font:700 21px Georgia,serif;color:#1A120E">${escHtml(title)}</h1>
      <div>${body}</div>
      ${cta ? `<p style="margin:22px 0 4px"><a href="${cta.url}" style="display:inline-block;background:#3A2418;color:#F3E6D0;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:99px">${escHtml(cta.label)}</a></p>` : ''}
    </div>
    <div style="padding:14px 24px;border-top:1px solid #e4d8c6;color:#8a7a68;font-size:12px">You get this because you turned on email alerts in Chess Arena. Turn them off any time in Settings → Email alerts.</div>
  </div></div>`;
}
async function sendMail(to, subject, text, html) {
  if (!MAIL) return false;
  try {
    await MAIL.t.sendMail({ from: MAIL_FROM, to, subject, text, html });
    if (MAIL.test) console.log('[mail] ' + JSON.stringify({ to, subject, text }));
    return true;
  } catch (e) { console.error('mail failed:', e.message); return false; }
}
const alertView = (pid) => {
  const a = alerts.get(pid) || {};
  return { t: 'alerts', enabled: !!MAIL, fromPrivy: !!a.fromPrivy, email: a.email || '', verified: !!a.verified, pending: a.pending || '', prefs: a.prefs || { dm: true } };
};
/** Email a player about something, but only if they asked for it and aren't on the site right now. */
function alertUser(pid, kind, key, subject, lines, cta) {
  const a = alerts.get(pid);
  if (!a || !a.verified || !a.prefs[kind]) return;
  const k = kind + ':' + key, now = Date.now();
  if (a.last[k] && now - a.last[k] < ALERT_GAP) return;
  a.last[k] = now;
  const url = SITE + (cta && cta.path ? cta.path : '');
  sendMail(a.email, subject, lines.join('\n') + `\n\n${cta ? cta.label + ': ' : 'Open Chess Arena: '}${url}\n\nTurn alerts off in Settings → Email alerts.`,
    mailHtml(subject, lines.map((l) => `<p style="margin:0 0 10px">${escHtml(l)}</p>`).join(''), { label: cta ? cta.label : 'Open Chess Arena', url }));
}
function alertHandle(ws, pid, msg) {
  const a = alerts.get(pid) || { email: '', verified: false, pending: '', prefs: { dm: true }, last: {} };
  if (msg.t === 'alert-get') return send(ws, alertView(pid));
  if (msg.t === 'alert-email') {
    if (!MAIL) return send(ws, { t: 'error', msg: 'Email alerts are not switched on on this server yet', for: 'alert' });
    const email = String(msg.email || '').trim().toLowerCase();
    if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/.test(email)) return send(ws, { t: 'error', msg: 'That email address does not look right', for: 'alert' });
    if (a.codeAt && Date.now() - a.codeAt < (process.env.ARENA_TEST ? 0 : 45e3)) return send(ws, { t: 'error', msg: 'Wait a few seconds before asking for another code', for: 'alert' });
    a.pending = email; a.code = String(crypto.randomInt(100000, 1000000)); a.codeAt = Date.now(); a.tries = 0;
    alerts.set(pid, a);
    sendMail(email, `Your Chess Arena code: ${a.code}`, `Your code is ${a.code}. Enter it in Chess Arena to turn on email alerts. It expires in 15 minutes.\n\nIf you didn't ask for this, ignore this email.`,
      mailHtml('Confirm your email', `<p style="margin:0 0 12px">Enter this code in Chess Arena to turn on email alerts:</p><p style="font:700 32px/1 ui-monospace,Consolas,monospace;letter-spacing:.2em;color:#1A120E;margin:0 0 12px">${a.code}</p><p style="margin:0;color:#8a7a68;font-size:13px">It expires in 15 minutes. If you didn't ask for this, ignore this email.</p>`))
      .then((ok) => send(ws, ok ? alertView(pid) : { t: 'error', msg: 'We could not send the email. Try again later.', for: 'alert' }));
    return;
  }
  if (msg.t === 'alert-verify') {
    if (!a.pending) return;
    if (++a.tries > 5 || Date.now() - a.codeAt > 15 * 60e3) { a.pending = ''; a.code = ''; send(ws, alertView(pid)); return send(ws, { t: 'error', msg: 'That code expired. Ask for a new one.', for: 'alert' }); }
    if (String(msg.code || '').trim() !== a.code) return send(ws, { t: 'error', msg: 'That code is not right', for: 'alert' });
    a.email = a.pending; a.verified = true; a.pending = ''; a.code = '';
    return send(ws, alertView(pid));
  }
  if (msg.t === 'alert-prefs') {
    if (typeof msg.dm === 'boolean') a.prefs.dm = msg.dm;
    alerts.set(pid, a);
    return send(ws, alertView(pid));
  }
  if (msg.t === 'alert-off') { alerts.delete(pid); return send(ws, alertView(pid)); }
}

// Who has played whom: a DM email only goes out for messages from someone you've played before.
const played = new Map(); // pid -> Set of opponent pids
function markPlayed(a, b) { (played.get(a) || played.set(a, new Set()).get(a)).add(b); (played.get(b) || played.set(b, new Set()).get(b)).add(a); }
const reads = new Map();  // "readerUid:peerUid" -> time the reader last had that conversation open
const REPLY_WAIT = process.env.ARENA_TEST ? 300 : 10 * 60e3;
/** After a wait, email the recipient if they still haven't read or answered a past opponent's message. */
function scheduleDmAlert(dest, from, cm) {
  if (!played.get(dest)?.has(from)) return;
  const a = alerts.get(dest);
  if (!a || !a.verified || !a.prefs.dm) return;
  setTimeout(() => {
    const du = uidOf(dest), fu = uidOf(from), list = dms.get(dmKey(du, fu)) || [];
    const lastRead = reads.get(du + ':' + fu) || 0;
    if (list.some((m) => m.from === du && m.at > cm.at) || lastRead >= cm.at) return;
    const waiting = list.filter((m) => m.from === fu && m.at > lastRead).slice(-5);
    const who = cm.user, mins = Math.round(REPLY_WAIT / 60e3);
    alertUser(dest, 'dm', fu, `@${who} is waiting for your reply`,
      [`@${who}, who you've played on Chess Arena, sent you ${waiting.length === 1 ? 'a message' : waiting.length + ' messages'}${mins ? ` ${mins} minutes ago` : ''}:`, ...waiting.map((m) => `"${m.text}"`)],
      { label: 'Reply on Chess Arena', path: '/?nointro' });
  }, REPLY_WAIT);
}

// ---------------- Privy sign-in ----------------
// The app signs players in with Privy. The server checks the Privy access token (an ES256 JWT) against
// Privy's public keys, then ties the Privy account to one player identity, so the same person is the same
// player on every device. With the app secret it also reads the player's email, which Privy has already
// confirmed, and uses it for email alerts.
const PRIVY_APP_ID = process.env.PRIVY_APP_ID || '';
const PRIVY_SECRET = process.env.PRIVY_APP_SECRET || '';
const PRIVY_JWKS = PRIVY_APP_ID ? createRemoteJWKSet(new URL(`https://auth.privy.io/api/v1/apps/${PRIVY_APP_ID}/jwks.json`)) : null;
const didPid = new Map(); // Privy user id -> player id
async function privyEmail(did) {
  if (!PRIVY_SECRET) return '';
  const r = await fetch(`https://auth.privy.io/api/v1/users/${encodeURIComponent(did)}`, {
    headers: { Authorization: 'Basic ' + Buffer.from(`${PRIVY_APP_ID}:${PRIVY_SECRET}`).toString('base64'), 'privy-app-id': PRIVY_APP_ID },
  });
  if (!r.ok) return '';
  const u = await r.json();
  const acc = (u.linked_accounts || []).find((a) => a.type === 'email' && a.address) || (u.linked_accounts || []).find((a) => a.type === 'google_oauth' && a.email);
  return acc ? String(acc.address || acc.email).toLowerCase() : '';
}
async function privyAuth(ws, token) {
  if (!PRIVY_JWKS) return send(ws, { t: 'error', msg: 'Sign-in is not set up on this server', for: 'auth' });
  let did;
  try { ({ payload: { sub: did } } = await jwtVerify(String(token || ''), PRIVY_JWKS, { issuer: 'privy.io', audience: PRIVY_APP_ID })); }
  catch { return send(ws, { t: 'error', msg: 'Your sign-in expired. Sign in again.', for: 'auth' }); }
  let owner = didPid.get(did);
  if (!owner) { owner = ws.pid; didPid.set(did, owner); }
  if (owner !== ws.pid) return send(ws, { t: 'auth-ok', switchTo: owner }); // this account already has a player: use it
  ws.did = did;
  send(ws, { t: 'auth-ok' });
  try {
    const email = await privyEmail(did);
    const a = alerts.get(owner);
    if (email && (!a || !a.verified)) {
      alerts.set(owner, { email, verified: true, pending: '', prefs: { dm: true }, last: {}, fromPrivy: true });
      toPid(owner, alertView(owner));
    }
  } catch (e) { console.error('privy user lookup failed:', e.message); }
}

// ---------------- direct messages ----------------
// Players are addressed by a public id derived from their secret player id, so the secret never leaves the server.
const uidOf = (pid) => crypto.createHash('sha256').update('ca-uid:' + pid).digest('hex').slice(0, 12);
const pidByUid = new Map();
const dms = new Map(); // "uidA:uidB" (sorted) -> messages
const dmKey = (a, b) => (a < b ? a + ':' + b : b + ':' + a);
function peerCard(uid) {
  const pid = pidByUid.get(uid);
  const p = profiles.get(pid) || {};
  return { uid, user: p.user || 'guest', country: p.country || 'US', avatar: chatAvatar(p.avatar || ''), online: pid ? online(pid) : false };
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
  const fee = Math.round(Number(o.fee) * 100) / 100;
  if (!(fee >= 0 && fee <= 10000)) throw new Error('Pick an entry fee between 0 and 10,000');
  if (!TCS[o.tc] || o.tc === 'test' && !process.env.ARENA_TEST) throw new Error('Unknown time control');
  let id; do { id = 'T-' + Array.from(crypto.randomBytes(4), (x) => ID_CHARS[x % ID_CHARS.length]).join(''); } while (tournaments.has(id));
  const name = String(o.name || '').replace(/[^\p{L}\p{N} .,'!&#-]/gu, '').trim().slice(0, 40) || `Arena Cup #${++tSeq}`;
  const t = { id, name, size, fee, token: o.token === 'USDC' ? 'USDC' : 'USDT', tc: o.tc, host, players: [], status: 'open', rounds: [], champion: null, runnerUp: null, createdAt: Date.now(), system: host === 'system' };
  tournaments.set(id, t);
  return t;
}
function ensureOpenTournament() {
  if (![...tournaments.values()].some((t) => t.system && t.status === 'open')) createTournament('system', { name: 'Arena Rapid Cup', size: 4, fee: 10, token: 'USDT', tc: process.env.ARENA_TEST_TC || '3+2' });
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
  markPlayed(g.a, g.b);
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
    profiles.set(ws.pid, cleanProfile(msg));
    if (!sockets.has(ws.pid)) sockets.set(ws.pid, new Set());
    sockets.get(ws.pid).add(ws);
    pidByUid.set(uidOf(ws.pid), ws.pid);
    send(ws, { t: 'hello-ok', uid: uidOf(ws.pid) });
    send(ws, { t: 'dm-history', threads: dmHistory(ws.pid) });
    send(ws, alertView(ws.pid));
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
  if (msg.t === 'dm') {
    const to = String(msg.to || ''), dest = pidByUid.get(to);
    if (!dest) return send(ws, { t: 'error', msg: 'That player is not around', for: 'dm' });
    if (dest === pid) return send(ws, { t: 'error', msg: "You can't message yourself", for: 'dm' });
    const text = cleanText(msg.text);
    if (!text) return;
    if (!chatAllowed(pid)) return send(ws, { t: 'error', msg: 'Slow down a little', for: 'dm' });
    const me = uidOf(pid), cm = chatMsg(pid, { kind: 'text', text }), k = dmKey(me, to);
    const list = dms.get(k) || []; list.push(cm); if (list.length > 150) list.splice(0, list.length - 150); dms.set(k, list);
    toPid(pid, { t: 'dm', with: to, peer: peerCard(to), msg: cm });
    toPid(dest, { t: 'dm', with: me, peer: peerCard(me), msg: cm });
    scheduleDmAlert(dest, pid, cm);
    return;
  }
  if (msg.t === 'auth') return void privyAuth(ws, msg.token);
  if (msg.t === 'dm-read') { const w = String(msg.with || ''); if (pidByUid.has(w)) reads.set(uidOf(pid) + ':' + w, Date.now()); return; }
  if (msg.t && msg.t.startsWith('t-')) return tHandle(ws, pid, msg);
  if (msg.t && msg.t.startsWith('alert-')) return alertHandle(ws, pid, msg);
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
      if (m.players.w.deposited && m.players.b.deposited) { m.status = 'live'; m.turnAt = Date.now(); markPlayed(m.players.w.pid, m.players.b.pid); }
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
      if (!me || m.status !== 'over' || m.next || m.tid) return;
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
      if (m.clock[c] - Math.max(0, now - m.turnAt) <= 0) { tick(m, now); broadcast(m); }
    }
    if ((m.status === 'over' || m.status === 'cancelled') && now - (m.result?.at || m.createdAt) > 6 * 3600e3) matches.delete(m.id);
  }
}, 200);
setInterval(() => { for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); } }, 15000);

server.listen(PORT, HOST, () => {
  console.log(`Chess Arena on http://${HOST}:${PORT}  (game server on /ws)`);
  console.log(`Privy sign-in: ${PRIVY_APP_ID ? 'on (app ' + PRIVY_APP_ID + ')' : 'off'}${PRIVY_SECRET ? ', email lookup on' : ''}; email alerts: ${MAIL ? 'on' : 'off'}`);
  console.log(`MoveCheck circuit: ${MC_INFO.gates} gates, netlist ${MC_INFO.netlistHash}; referee ${REFEREE.address}${process.env.REFEREE_KEY ? '' : ' (temporary key: set REFEREE_KEY)'}`);
});
