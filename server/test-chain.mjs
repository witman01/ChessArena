// End-to-end test with real stakes: a local chain (hardhat node), the real escrow and test USDT,
// the game server relaying signed deposits, a real game, and the payout on chain.
// Run with: npm run test:chain
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { JsonRpcProvider, Wallet, Contract, formatUnits } from 'ethers';

const here = path.dirname(fileURLToPath(import.meta.url));
const contracts = path.join(here, '..', 'contracts');
const PORT = 5298, RPC = 'http://127.0.0.1:8545';
// Hardhat's well-known first dev account: the arena key on the local chain only.
const ARENA_KEY = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
const chainFile = path.join(os.tmpdir(), 'chess-arena-chain-test.json');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const kids = [];
const sh = (args, env = {}) => { const p = spawn(npx, args, { cwd: contracts, env: { ...process.env, ...env }, shell: process.platform === 'win32' }); kids.push(p); return p; };

let passed = 0, failed = 0;
const ok = (cond, name) => { if (cond) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name); } };

function player(name, wallet) {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
  const p = { ws, name, wallet, state: null, errors: [], created: null, lobby: [], chain: null, balance: null, faucetTx: null, sign: null };
  p.ready = new Promise((r) => ws.on('open', () => { ws.send(JSON.stringify({ t: 'hello', pid: name.padEnd(20, '0'), user: name, country: 'US' })); r(); }));
  ws.on('message', async (d) => {
    const m = JSON.parse(d);
    if (m.t === 'state') p.state = m.match;
    if (m.t === 'error') p.errors.push(m.msg);
    if (m.t === 'created') p.created = m.id;
    if (m.t === 'lobby') p.lobby = m.matches;
    if (m.t === 'hello-ok') p.chain = m.chain;
    if (m.t === 'balance') p.balance = m.amount;
    if (m.t === 'faucet-ok') p.faucetTx = m.tx;
    if (m.t === 'deposit-sign') {
      // What the browser does with Privy: sign the typed data, send the signature back.
      const td = m.typedData, types = { Deposit: td.types.Deposit };
      const sig = await wallet.signTypedData(td.domain, types, td.message);
      p.sign = td;
      ws.send(JSON.stringify({ t: 'deposit', id: m.id, address: wallet.address, sig }));
    }
  });
  p.send = (msg) => ws.send(JSON.stringify(msg));
  p.until = async (fn, what, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (fn(p)) return true; await sleep(30); } throw new Error(`${name}: timed out waiting for ${what} (errors: ${p.errors.join(' | ')})`); };
  return p;
}

let srv;
try {
  const node = sh(['hardhat', 'node']);
  await new Promise((res, rej) => { node.stdout.on('data', (d) => String(d).includes('Started HTTP') && res()); node.on('exit', () => rej(new Error('hardhat node exited'))); });
  const dep = sh(['hardhat', 'run', 'scripts/deploy-arena.js', '--network', 'localhost'], { OUT: chainFile });
  let depOut = ''; dep.stdout.on('data', (d) => (depOut += d)); dep.stderr.on('data', (d) => (depOut += d));
  await new Promise((res) => dep.on('exit', res));
  const cfg = JSON.parse(fs.readFileSync(chainFile, 'utf8'));
  console.log('Local chain: escrow', cfg.escrow, 'token', cfg.token);

  srv = spawn(process.execPath, [path.join(here, 'server.mjs')], { env: { ...process.env, PORT, ARENA_TEST: '1', CHAIN_FILE: chainFile, ARENA_KEY }, stdio: ['ignore', 'pipe', 'inherit'] });
  let log = '';
  await new Promise((res) => srv.stdout.on('data', (d) => { log += d; if (log.includes('MoveCheck circuit')) res(); }));
  ok(log.includes('Stakes: real'), 'the server runs with real stakes when it has a chain and the arena key');

  const provider = new JsonRpcProvider(RPC);
  const token = new Contract(cfg.token, ['function balanceOf(address) view returns (uint256)'], provider);
  const escrowC = new Contract(cfg.escrow, ['function matches(bytes32) view returns (address,uint96,address,address,uint8,uint64)'], provider);
  const bal = async (a) => Number(formatUnits(await token.balanceOf(a), 6));
  // Fresh wallets with no gas at all: players never pay gas.
  const wa = Wallet.createRandom(), wb = Wallet.createRandom();
  const A = player('alice_chain', wa), B = player('bob_chain', wb);
  await A.ready; await B.ready;
  await A.until((p) => p.chain, 'hello-ok');
  ok(A.chain.enabled && A.chain.symbol === 'tUSDT' && A.chain.escrow === cfg.escrow, 'players are told the chain, escrow and token');

  console.log('Faucet');
  A.send({ t: 'faucet', address: wa.address }); B.send({ t: 'faucet', address: wb.address });
  await A.until((p) => p.faucetTx && p.balance === 100, 'faucet A'); await B.until((p) => p.faucetTx && p.balance === 100, 'faucet B');
  ok(await bal(wa.address) === 100 && await bal(wb.address) === 100, 'the faucet mints 100 test USDT to each new wallet');
  ok((await provider.getBalance(wa.address)) === 0n, 'and the players still have zero gas');

  console.log('Real stakes');
  A.send({ t: 'create', stake: 25, token: 'USDT', tc: '5+0', color: 'w' });
  await A.until((p) => p.created, 'created');
  const id = A.created;
  await B.until((p) => p.lobby.some((m) => m.id === id), 'lobby');
  B.send({ t: 'join', id });
  await A.until((p) => p.state?.status === 'ready', 'ready');
  ok(A.state.onchain === true, 'the match says its stakes are on chain');
  A.send({ t: 'deposit', id, address: wa.address });
  await A.until((p) => p.state?.players.w.deposited && p.state.players.w.tx, 'A deposited');
  ok(await bal(cfg.escrow) === 25, "after one signature, White's 25 tUSDT is in the escrow");
  B.send({ t: 'deposit', id, address: wb.address });
  await A.until((p) => p.state?.status === 'live', 'live');
  ok(await bal(cfg.escrow) === 50 && A.state.players.b.tx, 'after both sign, the escrow holds the 50 tUSDT pot and the game starts');
  const onc = await escrowC.matches(A.sign ? A.sign.message.matchId : '0x');
  ok(onc[2] === wa.address && onc[3] === wb.address && Number(onc[4]) === 2, 'on chain: White, Black and status Live match the arena');

  // Fool's mate. Alice is White (f3, g4), Bob is Black (e5, Qh4#).
  for (const [who, from, to] of [[A, 'f2', 'f3'], [B, 'e7', 'e5'], [A, 'g2', 'g4'], [B, 'd8', 'h4']]) {
    const n = A.state.history.length;
    who.send({ t: 'move', id, from, to });
    await A.until((p) => p.state.history.length > n || p.state.status === 'over', 'move ' + from + to);
  }
  await A.until((p) => p.state.status === 'over', 'over');
  ok(A.state.result.winner === 'b' && A.state.result.reason === 'Checkmate', "fool's mate: Black wins by checkmate");
  await A.until((p) => p.state.result.settle?.status === 'done', 'settled');
  ok(/^0x[0-9a-f]{64}$/.test(A.state.result.settle.tx), 'the arena settles on chain and both players get the payout transaction');
  ok(await bal(wb.address) === 125 && await bal(wa.address) === 75 && await bal(cfg.escrow) === 0, 'the winner is paid the whole 50 tUSDT pot (0% fee); the escrow is empty');

  console.log('Refund when nobody else stakes');
  A.send({ t: 'create', stake: 10, token: 'USDT', tc: '5+0', color: 'b' }); A.created = null;
  await A.until((p) => p.created, 'created 2');
  const id2 = A.created;
  await B.until((p) => p.lobby.some((m) => m.id === id2), 'lobby 2');
  B.send({ t: 'join', id: id2 });
  await A.until((p) => p.state?.id === id2 && p.state.status === 'ready', 'ready 2');
  A.send({ t: 'deposit', id: id2, address: wa.address });
  await A.until((p) => p.state?.players.b.tx, 'A deposited 2');
  ok(await bal(wa.address) === 65, 'Alice stakes 10');
  B.send({ t: 'cancel', id: id2 });
  await A.until((p) => p.state?.status === 'cancelled' && p.state.refund?.status === 'done', 'refunded');
  ok(await bal(wa.address) === 75 && await bal(cfg.escrow) === 0, 'when the other player leaves before staking, the referee refunds the stake on chain');

  console.log('Guards');
  const C = player('carol_chain', Wallet.createRandom()); await C.ready;
  await C.until((p) => p.chain, 'hello C');
  C.send({ t: 'create', stake: 20, token: 'USDT', tc: '5+0', color: 'w' });
  await C.until((p) => p.created, 'created 3');
  const id3 = C.created;
  A.send({ t: 'join', id: id3 });
  await C.until((p) => p.state?.status === 'ready', 'ready 3');
  C.send({ t: 'deposit', id: id3, address: C.wallet.address });
  await C.until((p) => p.errors.some((e) => /You need 20 tUSDT/.test(e)), 'low balance');
  ok(true, 'a player without enough test USDT is told to use the faucet (nothing is sent on chain)');
  A.send({ t: 'deposit', id: id3, address: wa.address });
  await A.until((p) => p.state?.id === id3 && (p.state.players.b.tx || p.errors.length), 'A deposit 3');
  ok(!!A.state.players.b.tx, 'the joiner can stake first; the match opens on chain with their colour');
} catch (e) {
  failed++;
  console.log('  ✗ ' + e.message);
} finally {
  srv?.kill();
  for (const k of kids) { try { process.platform === 'win32' ? spawn('taskkill', ['/pid', String(k.pid), '/T', '/F']) : k.kill(); } catch {} }
  console.log(`\n${passed} passed, ${failed} failed`);
  setTimeout(() => process.exit(failed ? 1 : 0), 800);
}
