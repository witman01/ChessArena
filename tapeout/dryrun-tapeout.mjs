// Asks TapeOut's own contract on X Layer mainnet whether it would accept the MoveCheck netlist,
// without sending a transaction: a simulated tapeout (eth_call) from an address given a balance
// through a state override. Per TAP-02 §6, a well-formed netlist passes every check and only
// fails at the transistor-token burn; an ill-formed one fails earlier with its §3 reason.
import { buildMoveCheck } from './movecheck.mjs';
import { XLAYER, cpuAt, call, selector, abiEncode, abiWord, rpc } from './chain.mjs';

const built = buildMoveCheck();
const cpu = process.argv[2] || (await cpuAt(0));
const from = '0x000000000000000000000000000000000000c4e5';

let fee;
for (const sig of ['TAPEOUT_FEE()', 'tapeoutFee()']) {
  try { fee = abiWord(await call(cpu, selector(sig)), 0); console.log(`${sig} on ${cpu}: ${fee} wei (${Number(fee) / 1e18} OKB)`); break; } catch {}
}
if (fee === undefined) { fee = 2n * 10n ** 14n; console.log('fee getter not found; trying 0.0002 OKB'); }

const decodeRevert = (data) => {
  if (!data || data.length < 10) return '(no reason)';
  if (data.startsWith('0x08c379a0')) { const h = data.slice(10); const len = parseInt(h.substr(64, 64), 16); return Buffer.from(h.substr(128, len * 2), 'hex').toString(); }
  if (data.startsWith('0x03dee4c5')) { // ERC1155InsufficientBalance(address sender, uint256 balance, uint256 needed, uint256 tokenId)
    const w = (i) => BigInt('0x' + data.slice(10 + 64 * i, 74 + 64 * i));
    return `ERC1155InsufficientBalance: holds ${w(1)} transistor tokens, needs ${w(2)} (token id ${w(3)}). Every TAP-02 check passed; only the transistor burn is left`;
  }
  return data.slice(0, 74);
};
async function simulate(bytes, nIn, nOut, label) {
  const data = selector('tapeout(bytes,uint32,uint32)') + abiEncode([{ t: 'bytes', v: bytes }, { t: 'uint', v: nIn }, { t: 'uint', v: nOut }]);
  const overrides = { [from]: { balance: '0x' + (10n ** 21n).toString(16) } };
  try {
    const r = await rpc('eth_call', [{ from, to: cpu, data, value: '0x' + fee.toString(16), gas: '0x' + (60_000_000).toString(16) }, 'latest', overrides]);
    console.log(`${label}: accepted (returned ${r})`);
  } catch (e) {
    console.log(`${label}: reverted: "${decodeRevert(e.data)}" (${e.message})`);
  }
}
await simulate(built.bytes, built.nIn, built.nOut, `MoveCheck (${built.gates} gates)`);
// A deliberately broken netlist, to show the checks really run: a NAND that reads a future signal.
await simulate(Uint8Array.from([0x00, 0x00, 0x00, 0x09, 0x00, 0x00, 0x03]), 2, 1, 'broken netlist (forward reference)');
console.log(`processor ${cpu} on X Layer (${XLAYER.chainId}) via ${XLAYER.rpc}`);
