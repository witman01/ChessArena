// End-to-end test of the game server with two simulated players.
// Starts its own server on a spare port, plays real games through the WebSocket
// protocol, and checks the referee's decisions. Run with: npm test
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const PORT = 5299;
const here = path.dirname(fileURLToPath(import.meta.url));
const srv = spawn(process.execPath, [path.join(here, 'server.mjs')], { env: { ...process.env, PORT, ARENA_TEST: '1' }, stdio: ['ignore', 'pipe', 'inherit'] });
const mails = [];
srv.stdout.on('data', (d) => String(d).split(/\r?\n/).forEach((l) => { if (l.startsWith('[mail] ')) mails.push(JSON.parse(l.slice(7))); }));
await new Promise((res) => srv.stdout.on('data', (d) => String(d).includes('Chess Arena on') && res()));

let passed = 0, failed = 0;
const ok = (cond, name) => { if (cond) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A scripted player: keeps the last state and lets the test wait for conditions. */
function player(name, pid = name.padEnd(20, '0')) {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
  const p = { ws, name, state: null, errors: [], created: null, lobby: [], chat: {}, dm: {}, dmh: null, tours: null, uid: null, states: {} };
  p.ready = new Promise((r) => ws.on('open', () => { ws.send(JSON.stringify({ t: 'hello', pid, user: name, country: 'NG' })); r(); }));
  ws.on('message', (d) => {
    const m = JSON.parse(d);
    if (m.t === 'state') p.state = m.match;
    if (m.t === 'error') p.errors.push(m.msg);
    if (m.t === 'created') p.created = m.id;
    if (m.t === 'lobby') p.lobby = m.matches;
    if (m.t === 'hello-ok') p.uid = m.uid;
    if (m.t === 'alerts') p.alerts = m;
    if (m.t === 'dm') (p.dm[m.with] ||= []).push(m.msg);
    if (m.t === 'dm-history') p.dmh = m.threads;
    if (m.t === 'tournaments') p.tours = m.list;
    if (m.t === 'state') p.states[m.match.id] = m.match;
    if (m.t === 'chat-history') p.chat[m.room] = m.msgs;
    if (m.t === 'chat') (p.chat[m.room] ||= []).push(m.msg);
  });
  p.send = (msg) => ws.send(JSON.stringify(msg));
  p.until = async (fn, what, ms = 3000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (fn(p)) return true; await sleep(20); } throw new Error(`${name}: timed out waiting for ${what}`); };
  return p;
}

async function newGame(a, b, opts = {}) {
  a.created = null;
  a.send({ t: 'create', stake: 50, token: 'USDT', tc: '5+0', color: 'w', ...opts });
  await a.until((p) => p.created, 'created');
  const id = a.created;
  await b.until((p) => p.lobby.some((m) => m.id === id), 'match in lobby');
  b.send({ t: 'join', id });
  await a.until((p) => p.state?.id === id && p.state.status === 'ready', 'ready');
  a.send({ t: 'deposit', id }); b.send({ t: 'deposit', id });
  await a.until((p) => p.state?.status === 'live', 'live');
  await b.until((p) => p.state?.id === id && p.state.status === 'live', 'live (b)');
  return id;
}
const move = async (pl, other, id, from, to, promotion) => {
  const n = pl.state.history.length;
  pl.send({ t: 'move', id, from, to, promotion });
  await other.until((p) => p.state.history.length === n + 1 || p.state.status === 'over', `move ${from}${to}`);
};

try {
  const A = player('alice'), B = player('bob'), C = player('carol');
  await Promise.all([A.ready, B.ready, C.ready]);

  console.log('Match set-up');
  const id = await newGame(A, B);
  ok(A.state.you === 'w' && B.state.you === 'b', 'host plays White, joiner plays Black');
  ok(A.state.players.b.user === 'bob' && B.state.players.w.user === 'alice', 'both see each other');
  ok(!JSON.stringify(B.state).includes('alice'.padEnd(20, '0')), 'player ids are never sent to the other side');
  C.errors = [];
  C.send({ t: 'join', id });
  await C.until((p) => p.errors.length, 'third-player error');
  ok(/two players/.test(C.errors[0]), 'a third player cannot join a full match');

  console.log('Move rules');
  B.errors = [];
  B.send({ t: 'move', id, from: 'e7', to: 'e5' });
  await B.until((p) => p.errors.length, 'turn error');
  ok(/Not your turn/.test(B.errors[0]), 'Black cannot move first');
  A.errors = [];
  A.send({ t: 'move', id, from: 'e2', to: 'e5' });
  await A.until((p) => p.errors.length, 'illegal error');
  ok(/Illegal/.test(A.errors[0]) && A.state.history.length === 0, 'an illegal pawn jump is rejected');
  A.send({ t: 'move', id, from: 'g1', to: 'g3' });
  await sleep(150);
  ok(A.state.history.length === 0, 'a knight move to the wrong square is rejected');

  console.log("Fool's mate");
  await move(B, A, id, 'f7', 'f6').catch(() => {});
  ok(A.state.history.length === 0, 'still nobody has moved after the bad attempts');
  await move(A, B, id, 'f2', 'f3');
  await move(B, A, id, 'e7', 'e5');
  await move(A, B, id, 'g2', 'g4');
  await move(B, A, id, 'd8', 'h4');
  ok(A.state.status === 'over' && A.state.result.winner === 'b' && A.state.result.reason === 'Checkmate', 'Qh4# ends the game: Black wins by checkmate');
  await B.until((p) => p.state.status === 'over', 'game over for the mover');
  ok(B.state.history.join(' ') === 'f3 e5 g4 Qh4#', 'both sides agree on the move list');
  ok(A.state.referee.checks === 4 && A.state.referee.gates > 4000, 'every move went through the MoveCheck circuit');
  await A.until((p) => p.state.result && p.state.result.proof, 'signed result');
  const { verifyTypedData } = await import('ethers');
  const { RESULT_TYPES, domain, matchKey, gameHash } = await import('./referee.mjs');
  const pr = A.state.result.proof;
  const signer = verifyTypedData(domain(pr.chainId, pr.contract), RESULT_TYPES, { matchId: pr.matchId, outcome: pr.outcome, gameHash: pr.gameHash }, pr.signature);
  ok(signer === A.state.referee.address && pr.outcome === 2 && pr.matchId === matchKey(id) && pr.gameHash === gameHash(['f3', 'e5', 'g4', 'Qh4#']), 'the result is signed by the referee for the escrow contract (Black wins, this game)');
  A.errors = [];
  A.send({ t: 'move', id, from: 'a2', to: 'a3' });
  await A.until((p) => p.errors.some((e) => /not live/.test(e)), 'over error', 5000);
  ok(A.errors.some((e) => /not live/.test(e)), 'no moves after the game is over');

  console.log('Rematch');
  A.send({ t: 'rematch', id });
  await B.until((p) => p.state.rematch === 'w', 'rematch offer');
  B.send({ t: 'rematch', id });
  await A.until((p) => p.state.id !== id && p.state.status === 'ready', 'rematch match');
  const r = A.state;
  ok(r.status === 'ready' && r.you === 'b', 'the rematch swaps colours and waits for deposits');

  console.log('Resignation, draw, promotion, castling');
  const id2 = await newGame(A, B);
  B.send({ t: 'resign', id: id2 });
  await A.until((p) => p.state.status === 'over', 'resign');
  ok(A.state.result.winner === 'w' && A.state.result.reason === 'Resignation', 'resigning gives the win to the other side');

  const id3 = await newGame(A, B);
  A.send({ t: 'draw-offer', id: id3 });
  await B.until((p) => p.state.drawOffer === 'w', 'draw offer');
  B.send({ t: 'draw-accept', id: id3 });
  await A.until((p) => p.state.status === 'over', 'draw');
  ok(A.state.result.winner === null && A.state.result.reason === 'Agreement', 'an accepted draw ends the game as a draw');

  const id4 = await newGame(A, B);
  const line = [['e2', 'e4'], ['e7', 'e5'], ['g1', 'f3'], ['b8', 'c6'], ['f1', 'c4'], ['g8', 'f6'], ['e1', 'g1']];
  for (let k = 0; k < line.length; k++) await move(k % 2 ? B : A, k % 2 ? A : B, id4, ...line[k]);
  ok(A.state.history.at(-1) === 'O-O', 'castling is accepted');
  const id5 = await newGame(A, B);
  const promo = [['a2', 'a4'], ['b7', 'b5'], ['a4', 'b5'], ['a7', 'a6'], ['b5', 'a6'], ['c8', 'b7'], ['a6', 'b7'], ['g8', 'f6']];
  for (let k = 0; k < promo.length; k++) await move(k % 2 ? B : A, k % 2 ? A : B, id5, ...promo[k]);
  await move(A, B, id5, 'b7', 'a8', 'n');
  ok(A.state.history.at(-1) === 'bxa8=N', 'promotion to a knight is honoured');

  console.log('Reconnect');
  B.ws.close();
  await A.until((p) => p.state.players.b.connected === false, 'offline flag');
  ok(true, 'the opponent is shown as offline when they drop');
  const B2 = player('bob', 'bob'.padEnd(20, '0'));
  await B2.ready;
  await B2.until((p) => p.state && p.state.id === id5 && p.state.you === 'b', 'resume');
  ok(B2.state.history.at(-1) === 'bxa8=N', 'refreshing puts the player back into the same game');
  await A.until((p) => p.state.players.b.connected === true, 'online again');
  ok(true, 'and they show as online again');

  console.log('Chat');
  A.send({ t: 'chat', room: 'arena', text: '  hello   arena <b>hi</b>  ' });
  await C.until((p) => (p.chat.arena || []).some((m) => m.user === 'alice'), 'arena message');
  const am = C.chat.arena.find((m) => m.user === 'alice');
  ok(am.text === 'hello arena <b>hi</b>' && am.country === 'NG' && typeof am.at === 'number', 'a group message reaches everyone, trimmed, with sender, country and time');
  const idc = await newGame(A, B2);
  A.send({ t: 'chat', room: idc, text: 'good luck' });
  await B2.until((p) => (p.chat[idc] || []).some((m) => m.text === 'good luck'), 'match message');
  await sleep(150);
  ok(!(C.chat[idc] || []).length, 'a match chat reaches only its two players');
  C.send({ t: 'chat', room: idc, text: 'let me in' });
  await C.until((p) => p.errors.includes('You are not in that match'), 'outsider refused');
  ok(true, 'an outsider cannot post in a match chat');
  A.created = null;
  A.send({ t: 'create', stake: 25, token: 'USDT', tc: '3+2', color: 'b' });
  await A.until((p) => p.created, 'created for invite');
  A.send({ t: 'chat-invite', id: A.created });
  await C.until((p) => (p.chat.arena || []).some((m) => m.kind === 'invite' && m.match.id === A.created), 'invite');
  ok(C.chat.arena.find((m) => m.kind === 'invite').match.stake === 25, 'a challenge posted to the group chat carries the stake and match ID');
  for (let i = 0; i < 8; i++) C.send({ t: 'chat', room: 'arena', text: 'spam ' + i });
  await C.until((p) => p.errors.includes('Slow down a little'), 'rate limit');
  ok(true, 'chat is rate limited');
  A.send({ t: 'cancel', id: A.created });

  console.log('Direct messages');
  await A.until((p) => p.uid, 'own public id');
  await C.until((p) => p.uid, 'carol public id');
  A.send({ t: 'dm', to: C.uid, text: 'hi carol' });
  await C.until((p) => (p.dm[A.uid] || []).some((m) => m.text === 'hi carol'), 'dm delivered');
  await sleep(150);
  ok(!Object.keys(B2.dm).length, 'a direct message reaches only its recipient');
  ok((A.dm[C.uid] || []).length === 1 && A.dm[C.uid][0].from === A.uid, 'and the sender sees it, marked as theirs');
  ok(!JSON.stringify(C.dm).includes('alice'.padEnd(20, '0')), 'secret player ids never leave the server');
  const C2 = player('carol');
  await C2.ready;
  await C2.until((p) => p.dmh && p.dmh.some((t) => t.peer.uid === A.uid && t.msgs.length === 1), 'dm history');
  ok(true, 'DM history comes back after a reconnect');
  A.send({ t: 'dm', to: A.uid, text: 'me' });
  await A.until((p) => p.errors.includes("You can't message yourself"), 'self dm refused');
  ok(true, "you can't DM yourself");

  console.log('Tournament');
  const D = player('dave');
  await D.ready;
  await A.until((p) => p.tours && p.tours.some((t) => t.status === 'open' && t.name === 'Arena Rapid Cup'), 'open tournament');
  const T = A.tours.find((t) => t.status === 'open' && t.name === 'Arena Rapid Cup');
  ok(T.size === 4 && T.fee === 10 && T.pool === 40 && T.prizes.join() === '28,12', 'there is always an open 4-player cup with its prize split');
  const four = [A, B2, C2, D];
  for (const p of four) p.send({ t: 't-join', id: T.id });
  const tv = (p) => (p.tours || []).find((t) => t.id === T.id);
  await A.until((p) => tv(p)?.status === 'live', 'tournament starts');
  ok(tv(A).rounds[0].length === 2 && tv(A).rounds[0].every((g) => g.match), 'when the seats fill, the bracket is drawn and both semifinals start');
  for (const p of four) await p.until((q) => Object.values(q.states).some((m) => m.tid === T.id && m.status === 'live' && m.you), 'own tournament game');
  ok(true, 'every player is put straight into a live game, no deposits needed');
  const byUid = Object.fromEntries(four.map((p) => [p.uid, p]));
  for (const g of tv(A).rounds[0]) byUid[g.b.uid].send({ t: 'resign', id: g.match });
  await A.until((p) => tv(p)?.rounds.length === 2 && tv(p).rounds[1][0].match, 'final paired', 4000);
  const semis = tv(A).rounds[0], fin = tv(A).rounds[1][0];
  ok(semis.every((g) => g.winner === g.a.uid) && [fin.a.uid, fin.b.uid].sort().join() === semis.map((g) => g.a.uid).sort().join(), 'the semifinal winners meet in the final');
  byUid[fin.b.uid].send({ t: 'draw-offer', id: fin.match });
  await sleep(100);
  byUid[fin.a.uid].send({ t: 'draw-accept', id: fin.match });
  await A.until((p) => tv(p)?.status === 'done', 'tournament done', 4000);
  ok(tv(A).champion.uid === (fin.b.uid) && tv(A).runnerUp.uid === fin.a.uid, 'a drawn tournament game goes to Black, and the champion is crowned');
  await A.until((p) => p.tours.some((t) => t.status === 'open' && t.name === 'Arena Rapid Cup' && t.id !== T.id), 'next cup');
  ok(true, 'a fresh cup opens for registration');

  console.log('Email alerts');
  const E = player('erin'), F = player('frank');
  await Promise.all([E.ready, F.ready]);
  await E.until((p) => p.uid && p.alerts, 'alerts state');
  ok(E.alerts.enabled && !E.alerts.verified, 'alerts start switched off for a new player');
  E.send({ t: 'alert-email', email: 'not-an-email' });
  await E.until((p) => p.errors.includes('That email address does not look right'), 'bad email refused');
  ok(true, 'a bad email address is refused');
  E.send({ t: 'alert-email', email: 'Erin@Example.com' });
  await E.until((p) => p.alerts.pending === 'erin@example.com', 'code sent');
  const codeMail = mails.find((m) => m.to === 'erin@example.com' && /code/.test(m.subject));
  const code = codeMail && codeMail.subject.match(/(\d{6})/)[1];
  ok(!!code, 'a 6-digit confirmation code is emailed');
  E.send({ t: 'alert-verify', code: '000000' });
  await E.until((p) => p.errors.includes('That code is not right'), 'wrong code');
  E.send({ t: 'alert-verify', code });
  await E.until((p) => p.alerts.verified && p.alerts.email === 'erin@example.com', 'verified');
  ok(true, 'the right code confirms the address');
  const waitMails = () => mails.filter((m) => m.to === 'erin@example.com' && /waiting for your reply/.test(m.subject));
  F.send({ t: 'dm', to: E.uid, text: 'hi stranger' });
  await sleep(700);
  ok(!waitMails().length, 'no email for a message from someone you have never played');
  const idEF = await newGame(F, E);
  F.send({ t: 'resign', id: idEF });
  await sleep(150);
  F.send({ t: 'dm', to: E.uid, text: 'rematch tonight?' });
  await E.until((p) => (p.dm[F.uid] || []).some((m) => m.text === 'rematch tonight?'), 'dm arrives');
  await sleep(700);
  const dmMail = waitMails()[0];
  ok(dmMail && dmMail.text.includes('rematch tonight?') && dmMail.subject.includes('@frank'), 'an unanswered message from a past opponent is emailed after the wait');
  let n = waitMails().length;
  F.send({ t: 'dm', to: E.uid, text: 'you up?' });
  await E.until((p) => (p.dm[F.uid] || []).some((m) => m.text === 'you up?'), 'second dm');
  E.send({ t: 'dm', to: F.uid, text: 'yes!' });
  await sleep(700);
  ok(waitMails().length === n, 'no email if you reply in time');
  await sleep(1500);
  F.send({ t: 'dm', to: E.uid, text: 'check this game' });
  await E.until((p) => (p.dm[F.uid] || []).some((m) => m.text === 'check this game'), 'third dm');
  E.send({ t: 'dm-read', with: F.uid });
  await sleep(700);
  ok(waitMails().length === n, 'no email if you read it in time');
  E.send({ t: 'alert-prefs', dm: false });
  await E.until((p) => p.alerts.prefs.dm === false, 'pref saved');
  ok(true, 'the alerts can be switched off');

  console.log('Clock');
  const id6 = await newGame(A, B2, { tc: 'test' });
  await A.until((p) => p.state.id === id6 && p.state.status === 'over', 'flag', 4000);
  ok(A.state.result.winner === 'b' && A.state.result.reason === 'Timeout', 'White loses on time when the clock runs out');
} catch (e) {
  failed++;
  console.log('  ✗ ' + e.message);
} finally {
  srv.kill();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
