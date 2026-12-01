// Chess Arena's own TapeOut processor on X Layer mainnet, and the MoveCheck tape-out on it.
//
//   node tapeout/processor.mjs           dry run: shows the plan and the exact cost, sends nothing
//   node tapeout/processor.mjs --send    does it: create processor -> mint 4,130 NAND -> tape out -> verify -> withdraw
//
// Needs TAPEOUT_KEY in .env: a mainnet wallet with about 0.15 BEM and 0.003 OKB. Progress is saved to
// tapeout/deployment.json (public addresses and tx hashes only), so a re-run continues where it stopped.
//
// What it costs (rehearsed on a fork of mainnet): 0.1 BEM to create the processor, 0.01 BEM TapeOut fee to
// mint the 4,130 NAND transistors (our own mint price is 0), 0.0013 OKB tape-out fee, and about 13M gas.
try { process.loadEnvFile(); } catch {}
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JsonRpcProvider, Wallet, Contract, keccak256, formatEther, formatUnits } from 'ethers';
import { buildMoveCheck, encodeInputs } from './movecheck.mjs';
import { load, evalNand, pack, bytesToHex } from './netlist.mjs';

const SEND = process.argv.includes('--send');
const RPC = process.env.XLAYER_RPC || 'https://rpc.xlayer.tech';
const FACTORY = '0x1f09DAeFA827f02CBb40967cc91b259763760761';
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'deployment.json');
const CPU = {
  name: 'Chess Arena', symbol: 'CHESS',
  story: 'Chess Arena: real-time staked chess on X Layer. Every move is checked by the MoveCheck circuit (4,130 NAND gates) taped out on this processor; anyone can re-check a game with eval().',
  supply: 100_000n, price: 0n, // free to mint from our own processor: only TapeOut's protocol fee applies
};
if (!process.env.TAPEOUT_KEY) { console.log('Set TAPEOUT_KEY in .env'); process.exit(1); }

const provider = new JsonRpcProvider(RPC, 196, { staticNetwork: true, batchMaxCount: 1 });
const wallet = new Wallet(process.env.TAPEOUT_KEY, provider);
const factory = new Contract(FACTORY, [
  'function createCPU(string name, string symbol, string story, uint256 transistorSupply, uint256 mintPrice) payable returns (address transistors, address circuits)',
  'function deployFee() view returns (uint256)', 'function isCPU(address) view returns (bool)', 'function bem() view returns (address)',
], wallet);
const BEM_ABI = ['function balanceOf(address) view returns (uint256)', 'function allowance(address,address) view returns (uint256)', 'function approve(address,uint256) returns (bool)'];
const TR_ABI = ['function mint(uint256 id, uint256 amount) payable', 'function mintPrice() view returns (uint256)', 'function protocolFee() view returns (uint256)', 'function balanceOf(address,uint256) view returns (uint256)', 'function owed(address) view returns (uint256)', 'function withdraw()', 'function creator() view returns (address)'];
const CI_ABI = ['function tapeout(bytes nl, uint32 nIn, uint32 nOut) payable returns (uint256)', 'function TAPEOUT_FEE() view returns (uint256)', 'function eval(uint256 id, bytes inputs) view returns (bytes)', 'function circuitInfo(uint256 id) view returns (uint32 nIn, uint32 nOut, uint32 nState, uint32 gateCount)', 'function netlist(uint256 id) view returns (bytes)', 'function transistors() view returns (address)'];

let st = {};
try { st = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch {}
const save = () => fs.writeFileSync(OUT, JSON.stringify({ ...st, chainId: 196, factory: FACTORY, updatedAt: new Date().toISOString() }, null, 2) + '\n');
const okb = (v) => formatEther(v) + ' OKB';
const bemFmt = (v) => formatUnits(v, 8) + ' BEM';
const gasPrice = (await provider.getFeeData()).gasPrice; // X Layer is cheap: about 0.02 gwei
const tx0 = { gasPrice, type: 0 };
const bem = new Contract(await factory.bem(), BEM_ABI, wallet);
/** TapeOut takes its fees in BEM: let the contract pull exactly what this step needs. */
async function allowBem(spender, amount, what) {
  if (amount === 0n || (await bem.allowance(wallet.address, spender)) >= amount) return;
  console.log(`   approve ${bemFmt(amount)} for ${what}`);
  if (!SEND) return;
  const t = await bem.approve(spender, amount, tx0); await t.wait();
}

const built = buildMoveCheck();
const N = BigInt(built.gates);
const bal = await provider.getBalance(wallet.address);
const deployFee = await factory.deployFee();
console.log(`wallet ${wallet.address}: ${okb(bal)}, ${bemFmt(await bem.balanceOf(wallet.address))}`);
console.log(`MoveCheck: ${built.gates} NAND gates, netlist ${keccak256(built.bytes)}`);

// 1. processor
if (!st.circuits) {
  console.log(`\n1. Create the "${CPU.name}" processor: ${CPU.supply} transistors, free to mint, deploy fee ${bemFmt(deployFee)}`);
  const haveBem = await bem.balanceOf(wallet.address), tapeFee = 1_300_000_000_000_000n, needBem = deployFee + 1_000_000n;
  const okbNeed = tapeFee + gasPrice * 14_000_000n;
  console.log(`   needs about ${bemFmt(needBem)} and ${okb(okbNeed)}; wallet has ${bemFmt(haveBem)} and ${okb(bal)}`);
  if (haveBem < needBem || bal < okbNeed) { console.log('   Not enough yet. Nothing was sent.'); process.exit(1); }
  if (!SEND) { console.log('\nDry run only. Balances are enough. Run with --send.'); process.exit(0); }
  await allowBem(FACTORY, deployFee, 'the processor deploy fee');
  const [tr, ci] = await factory.createCPU.staticCall(CPU.name, CPU.symbol, CPU.story, CPU.supply, CPU.price);
  const gas = await factory.createCPU.estimateGas(CPU.name, CPU.symbol, CPU.story, CPU.supply, CPU.price);
  console.log(`   simulated OK (${gas} gas), circuits ${ci}, transistors ${tr}`);
  const tx = await factory.createCPU(CPU.name, CPU.symbol, CPU.story, CPU.supply, CPU.price, { ...tx0, gasLimit: (gas * 13n) / 10n });
  console.log('   sent', tx.hash); const rc = await tx.wait();
  let circuits = ci, transistors = tr;
  if (!(await factory.isCPU(circuits))) {
    // Someone else created a processor in between: find ours among the contracts that logged in our receipt.
    for (const a of [...new Set(rc.logs.map((l) => l.address))]) if (await factory.isCPU(a).catch(() => false)) { circuits = a; transistors = await new Contract(a, CI_ABI, provider).transistors(); }
  }
  st = { ...st, processor: { ...CPU, supply: String(CPU.supply), price: String(CPU.price) }, circuits, transistors, createTx: tx.hash, deployer: wallet.address };
  save(); console.log(`   processor created: circuits ${circuits}, transistors ${transistors}`);
} else console.log(`\n1. Processor already created: circuits ${st.circuits}`);

const tr = new Contract(st.transistors, TR_ABI, wallet), ci = new Contract(st.circuits, CI_ABI, wallet);

// 2. transistors
const have = await tr.balanceOf(wallet.address, 0);
if (st.circuitId == null && have < N) {
  const [price, pf] = await Promise.all([tr.mintPrice(), tr.protocolFee()]);
  const need = N - have, value = price * need;
  console.log(`2. Mint ${need} NAND transistors: TapeOut fee ${bemFmt(pf)}`);
  if (!SEND) process.exit(0);
  await allowBem(st.transistors, pf, 'the mint fee');
  const tx = await tr.mint(0, need, { ...tx0, value }); console.log('   sent', tx.hash); await tx.wait();
  st.mintTx = tx.hash; save();
} else console.log(`2. Transistors: ${have} held`);

// 3. tape out
if (st.circuitId == null) {
  const fee = await ci.TAPEOUT_FEE();
  const id = await ci.tapeout.staticCall(built.bytes, built.nIn, built.nOut, { value: fee });
  const gas = await ci.tapeout.estimateGas(built.bytes, built.nIn, built.nOut, { value: fee });
  console.log(`3. Tape out MoveCheck: fee ${okb(fee)}, ${gas} gas, becomes circuit #${id}`);
  if (!SEND) process.exit(0);
  const tx = await ci.tapeout(built.bytes, built.nIn, built.nOut, { ...tx0, value: fee, gasLimit: (gas * 12n) / 10n });
  console.log('   sent', tx.hash); const rc = await tx.wait();
  st.circuitId = String(id); st.tapeoutTx = tx.hash; st.tapeoutBlock = rc.blockNumber; save();
} else console.log(`3. MoveCheck already taped out as circuit #${st.circuitId}`);

// 4. prove it
const id = BigInt(st.circuitId);
const info = await ci.circuitInfo(id);
const same = keccak256(await ci.netlist(id)) === keccak256(built.bytes);
const circ = load(built.bytes, built.nIn, built.nOut);
const fen = 'r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R w KQkq - 4 9';
let agree = true;
for (const [f, t] of [['e1', 'g1'], ['c4', 'f7'], ['e1', 'e3'], ['a2', 'a5']]) {
  const bits = encodeInputs(fen, f, t);
  const on = await ci.eval(id, pack(bits)), local = bytesToHex(pack(Array.from(evalNand(circ, bits))));
  agree = agree && on.toLowerCase() === local.toLowerCase();
  console.log(`   ${f}${t}: on chain ${on}, local ${local}`);
}
console.log(`4. circuit #${id}: ${info.gateCount} gates; stored netlist identical: ${same}; on-chain eval agrees: ${agree}`);
st.verified = same && agree; save();

// 5. withdraw the transistor money we paid to ourselves
const owed = await tr.owed(wallet.address).catch(() => 0n);
if (owed > 0n && SEND) { const tx = await tr.withdraw(tx0); await tx.wait(); console.log(`5. withdrew ${okb(owed)} of mint income`); }
console.log(`\nDone. Game server: MOVECHECK_CPU=${st.circuits} MOVECHECK_ID=${st.circuitId}`);
