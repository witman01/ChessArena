// Against a standalone fork node (FORK=1 npx hardhat node --port 8546): tape out MoveCheck as a
// transistor holder, then compare TapeOut's on-chain eval with our evaluator on real chess moves.
import { Chess } from 'chess.js';
import { buildMoveCheck, encodeInputs, squareName } from './movecheck.mjs';
import { load, evalNand, pack, bytesToHex } from './netlist.mjs';
import { rpc, selector, abiEncode, abiDecodeBytes, abiWord } from './chain.mjs';

const URL_ = process.env.FORK_RPC || 'http://127.0.0.1:8546';
const r = (m, p) => rpc(m, p, URL_);
const CPU = '0x839bdd6fa7a66416a609a735e11de5411b98574e', HOLDER = '0x571d447f4f24688ec35ccf07f1d6993655f6af15';

const built = buildMoveCheck();
const circ = load(built.bytes, built.nIn, built.nOut);
await r('hardhat_mine', ['0x1']);
await r('hardhat_impersonateAccount', [HOLDER]);
await r('hardhat_setBalance', [HOLDER, '0x56BC75E2D63100000']);
const fee = abiWord(await r('eth_call', [{ to: CPU, data: selector('TAPEOUT_FEE()') }, 'latest']), 0);
const tdata = selector('tapeout(bytes,uint32,uint32)') + abiEncode([{ t: 'bytes', v: built.bytes }, { t: 'uint', v: built.nIn }, { t: 'uint', v: built.nOut }]);
const id = abiWord(await r('eth_call', [{ from: HOLDER, to: CPU, data: tdata, value: '0x' + fee.toString(16), gas: '0x2faf080' }, 'latest']), 0);
const tx = await r('eth_sendTransaction', [{ from: HOLDER, to: CPU, data: tdata, value: '0x' + fee.toString(16), gas: '0x3938700' }]);
const rc = await r('eth_getTransactionReceipt', [tx]);
console.log(`taped out MoveCheck as circuit #${id} (status ${rc.status}, gas ${BigInt(rc.gasUsed)})`);

const g = new Chess();
let n = 0, same = 0;
let s = 7; const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
for (let ply = 0; ply < 16 && !g.isGameOver(); ply++) {
  const moves = g.moves({ verbose: true }), mv = moves[Math.floor(rnd() * moves.length)];
  for (const [f, t] of [[mv.from, mv.to], [mv.from, squareName(Math.floor(rnd() * 64))]]) {
    const bits = encodeInputs(g.fen(), f, t);
    const local = bytesToHex(pack(Array.from(evalNand(circ, bits))));
    const data = selector('eval(uint256,bytes)') + abiEncode([{ t: 'uint', v: id }, { t: 'bytes', v: pack(bits) }]);
    const onchain = bytesToHex(abiDecodeBytes(await r('eth_call', [{ to: CPU, data, gas: '0x1c9c380' }, 'latest'])));
    n++; if (onchain === local) same++;
    if (n === 1) console.log(`first move ${f}${t}: on-chain ${onchain}, local ${local}`);
  }
  g.move(mv);
}
console.log(`TapeOut on-chain eval vs local evaluator: ${same}/${n} identical`);
process.exit(same === n ? 0 : 1);
