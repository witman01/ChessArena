// The arena's link to X Layer: real stakes in ChessArenaEscrow, paid for by the arena.
// Players only sign (no gas, no approve on the test token). The arena key submits their signed
// deposits, settles finished games with the referee signature, hands back unjoined stakes, and runs
// the test-USDT faucet. Without ARENA_KEY and an escrow address, everything stays simulated.
import fs from 'node:fs';
import path from 'node:path';
import { JsonRpcProvider, Wallet, Contract, Network, parseUnits, formatUnits, verifyTypedData, isAddress, getAddress } from 'ethers';
import { matchKey, depositTypedData, DEPOSIT_TYPES, domain } from './referee.mjs';

const ESCROW_ABI = [
  'function depositFor(bytes32 id, address player, address token, uint96 stake, bool asWhite, uint256 deadline, bytes signature)',
  'function settle(bytes32 id, uint8 outcome, bytes32 gameHash, bytes signature)',
  'function cancelMatch(bytes32 id)',
  'function matches(bytes32) view returns (address token, uint96 stake, address white, address black, uint8 status, uint64 startedAt)',
  'error TokenNotAllowed()', 'error BadStake()', 'error MatchExists()', 'error NotOpen()', 'error NotLive()', 'error OwnMatch()',
  'error NotCreator()', 'error NotPlayer()', 'error BadOutcome()', 'error BadSignature()', 'error TooEarly()', 'error BadConfig()',
  'error Expired()', 'error WrongSide()',
];
const TOKEN_ABI = ['function balanceOf(address) view returns (uint256)', 'function mint(address to, uint256 amount)'];
const FRIENDLY = {
  BadSignature: 'The wallet signature did not match', Expired: 'That signature expired. Try again.', WrongSide: 'That colour already has a stake',
  OwnMatch: 'You already have a stake in this match', NotOpen: 'This match is no longer open on chain', BadStake: 'The stake does not match the match',
  MatchExists: 'This match is already on chain', TokenNotAllowed: 'That token is not accepted',
};

export function loadChain(dir) {
  let f = {};
  const file = process.env.CHAIN_FILE || path.join(dir, 'chain.json');
  try { f = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
  const cfg = {
    rpc: process.env.CHAIN_RPC || f.rpc, chainId: +(process.env.CHAIN_NET_ID || f.chainId || 0),
    escrow: process.env.ESCROW_ADDRESS || f.escrow, token: process.env.TOKEN_ADDRESS || f.token,
    explorer: process.env.EXPLORER ?? f.explorer ?? '', symbol: f.symbol || 'tUSDT', decimals: f.decimals || 6,
    name: (process.env.CHAIN_NAME || f.chainName) || ((+f.chainId || 0) === 1952 ? 'X Layer testnet' : (+f.chainId || 0) === 196 ? 'X Layer' : 'Local chain'),
  };
  const key = process.env.ARENA_KEY;
  const off = (reason) => ({ enabled: false, reason, public: { enabled: false } });
  if (!key) return off('no ARENA_KEY');
  if (!cfg.rpc || !cfg.escrow || !cfg.token || !cfg.chainId) return off('no chain.json / escrow address');

  const provider = new JsonRpcProvider(cfg.rpc, Network.from(cfg.chainId), { staticNetwork: true, batchMaxCount: 1 });
  const wallet = new Wallet(key, provider);
  const escrow = new Contract(cfg.escrow, ESCROW_ABI, wallet);
  const token = new Contract(cfg.token, TOKEN_ABI, wallet);
  const units = (n) => parseUnits(String(n), cfg.decimals);

  // One transaction at a time, each waited for, so nonces never collide and a join always lands after its create.
  let q = Promise.resolve();
  const run = (label, fn) => {
    const p = q.then(async () => {
      const tx = await fn();
      const rc = await tx.wait();
      if (!rc || rc.status !== 1) throw new Error(label + ' failed on chain');
      return tx.hash;
    });
    q = p.catch(() => {});
    return p;
  };
  const why = (e) => {
    const data = e?.data || e?.info?.error?.data || e?.error?.data;
    try { const d = escrow.interface.parseError(data); if (d) return FRIENDLY[d.name] || d.name; } catch {}
    const m = String(e?.shortMessage || e?.message || e);
    if (/insufficient funds/i.test(m)) return 'The arena is out of gas money right now. Try again in a minute.';
    return m.length > 140 ? m.slice(0, 140) + '…' : m;
  };

  const api = {
    enabled: true, cfg, address: wallet.address, wallet, units,
    public: { enabled: true, chainId: cfg.chainId, name: cfg.name, escrow: cfg.escrow, token: cfg.token, symbol: cfg.symbol, decimals: cfg.decimals, explorer: cfg.explorer, faucet: 100 },
    isAddress: (a) => typeof a === 'string' && isAddress(a),
    async balance(addr) { return Number(formatUnits(await token.balanceOf(addr), cfg.decimals)); },
    async gas() { return Number(formatUnits(await provider.getBalance(wallet.address), 18)); },
    faucet(addr, amount = 100) { return run('faucet', () => token.mint(getAddress(addr), units(amount))).catch((e) => { throw new Error(why(e)); }); },
    /** The typed data a player signs to put their stake into a match. */
    depositRequest(code, player, stake, asWhite) {
      const d = { matchId: matchKey(code), player: getAddress(player), token: cfg.token, stake: units(stake).toString(), asWhite, deadline: Math.floor(Date.now() / 1000) + 30 * 60 };
      return depositTypedData(cfg.chainId, cfg.escrow, d);
    },
    /** Checks a signed deposit off chain first (cheap), then submits it. Resolves to the tx hash. */
    deposit(td, signature) {
      const msg = td.message;
      const types = { Deposit: DEPOSIT_TYPES.Deposit };
      let who;
      try { who = verifyTypedData(domain(cfg.chainId, cfg.escrow), types, msg, signature); } catch { who = null; }
      if (!who || who.toLowerCase() !== msg.player.toLowerCase()) return Promise.reject(new Error('The wallet signature did not match'));
      return run('deposit', () => escrow.depositFor(msg.matchId, msg.player, msg.token, msg.stake, msg.asWhite, msg.deadline, signature)).catch((e) => { throw new Error(why(e)); });
    },
    settle(proof) { return run('settle', () => escrow.settle(proof.matchId, proof.outcome, proof.gameHash, proof.signature)).catch((e) => { throw new Error(why(e)); }); },
    async cancel(code) {
      const id = matchKey(code);
      const m = await escrow.matches(id);
      if (Number(m.status) !== 1) return null; // nothing open on chain
      return run('cancel', () => escrow.cancelMatch(id)).catch((e) => { throw new Error(why(e)); });
    },
  };
  return api;
}
