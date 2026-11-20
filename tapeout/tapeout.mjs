// Tape out the MoveCheck circuit on X Layer mainnet (chain 196), then prove it on chain.
//
//   TAPEOUT_KEY=0x...  node tapeout/tapeout.mjs          dry run: checks everything, sends nothing
//   TAPEOUT_KEY=0x...  node tapeout/tapeout.mjs --send   tapes out for real
//
// The wallet needs 4,130 transistor tokens (ERC-1155 id 0 at 0xbe0e…e26d, burned one per gate)
// and a little OKB (0.0013 OKB tape-out fee plus gas, about 12M gas).
// TAPEOUT_CPU picks the processor contract (defaults to the first processor on X Layer).
import { JsonRpcProvider, Wallet, Contract, keccak256, formatEther } from 'ethers';
import { buildMoveCheck, encodeInputs } from './movecheck.mjs';
import { load, evalNand, pack, bytesToHex } from './netlist.mjs';
import { XLAYER, cpuAt } from './chain.mjs';

const SEND = process.argv.includes('--send');
const TRANSISTORS = '0xbe0eee424c49d44592e4d498740f5b031ef8e26d';
if (!process.env.TAPEOUT_KEY) { console.log('Set TAPEOUT_KEY to the private key of the wallet that holds the transistor tokens.'); process.exit(1); }

const provider = new JsonRpcProvider(XLAYER.rpc, XLAYER.chainId, { staticNetwork: true, batchMaxCount: 1 }); // free RPC plans limit batching
const wallet = new Wallet(process.env.TAPEOUT_KEY, provider);
const cpuAddr = process.env.TAPEOUT_CPU || (await cpuAt(0));
const cpu = new Contract(cpuAddr, [
  'function tapeout(bytes netlist, uint32 nIn, uint32 nOut) payable returns (uint256)',
  'function TAPEOUT_FEE() view returns (uint256)',
  'function circuitInfo(uint256) view returns (uint32 nIn, uint32 nOut, uint32 nState, uint32 gateCount)',
  'function netlist(uint256) view returns (bytes)',
  'function eval(uint256 id, bytes inputs) view returns (bytes)',
], wallet);
const tok = new Contract(TRANSISTORS, ['function balanceOf(address,uint256) view returns (uint256)'], provider);

const built = buildMoveCheck();
const [fee, okb, trans] = await Promise.all([cpu.TAPEOUT_FEE(), provider.getBalance(wallet.address), tok.balanceOf(wallet.address, 0)]);
console.log(`wallet ${wallet.address}: ${formatEther(okb)} OKB, ${trans} transistors`);
console.log(`MoveCheck: ${built.gates} gates, ${built.bytes.length} bytes, netlist hash ${keccak256(built.bytes)}`);
console.log(`processor ${cpuAddr}; fee ${formatEther(fee)} OKB`);
if (trans < BigInt(built.gates)) console.log(`✗ needs ${built.gates} transistors, holds ${trans}`);

if (okb < fee) { console.log(`✗ needs at least ${formatEther(fee)} OKB plus gas; holds ${formatEther(okb)}`); process.exit(1); }
let id, gas;
try {
  id = await cpu.tapeout.staticCall(built.bytes, built.nIn, built.nOut, { value: fee });
  gas = await cpu.tapeout.estimateGas(built.bytes, built.nIn, built.nOut, { value: fee });
} catch (e) {
  console.log(`✗ the processor refused the dry run: ${e.shortMessage || e.message}`);
  console.log('  (with too few transistors this is ERC1155InsufficientBalance; run node tapeout/dryrun-tapeout.mjs for a decoded reason)');
  process.exit(1);
}
console.log(`dry run OK: would become circuit #${id}, about ${gas} gas`);
if (!SEND) { console.log('Nothing sent. Add --send to tape out for real.'); process.exit(0); }

const tx = await cpu.tapeout(built.bytes, built.nIn, built.nOut, { value: fee, gasLimit: (gas * 12n) / 10n });
console.log('sent', tx.hash);
const rc = await tx.wait();
console.log(`taped out in block ${rc.blockNumber}`);

// Prove it: the stored netlist matches, and on-chain eval agrees with the local evaluator.
const info = await cpu.circuitInfo(id);
const stored = await cpu.netlist(id);
console.log(`circuitInfo #${id}: ${info.nIn} in, ${info.nOut} out, ${info.gateCount} gates; netlist matches: ${keccak256(stored) === keccak256(built.bytes)}`);
const circ = load(built.bytes, built.nIn, built.nOut);
const fen = 'r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R w KQkq - 4 9';
for (const [f, t] of [['e1', 'g1'], ['c4', 'f7'], ['e1', 'e3']]) {
  const bits = encodeInputs(fen, f, t);
  const onchain = await cpu.eval(id, pack(bits));
  console.log(`  ${f}${t}: on chain ${onchain}, local ${bytesToHex(pack(Array.from(evalNand(circ, bits))))}`);
}
console.log(`\nSet MOVECHECK_CPU=${cpuAddr} MOVECHECK_ID=${id} for the game server, and call escrow.setMoveCheck(${cpuAddr}, ${id}).`);
