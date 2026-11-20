// Runs on a local fork of X Layer mainnet (FORK=1). Tapes out the MoveCheck circuit through
// TapeOut's real contracts, deploys ChessArenaEscrow, and checks that escrow.checkMove (which
// calls TapeOut's on-chain evaluator) agrees with our local evaluator on real chess moves.
const { expect } = require('chai');
const { ethers, network } = require('hardhat');
const path = require('path');
const { pathToFileURL } = require('url');

const CPU = '0x839bdd6fa7a66416a609a735e11de5411b98574e';            // a TapeOut processor on X Layer
const TRANSISTORS = '0xbe0eee424c49d44592e4d498740f5b031ef8e26d';    // transistor token (ERC-1155, id 0)
const HOLDER = '0x571d447f4f24688ec35ccf07f1d6993655f6af15';         // an address holding transistors
const USDT = '0x1E4a5963aBFD975d8c9021ce480b42188849D41d', USDC = '0x74b7F16337b8972027F6196A17a631aC6dE26d22', USDT0 = '0x779Ded0c9e1022225f8E0630b35a9b54bE713736';

describe('MoveCheck on a fork of X Layer mainnet', function () {
  if (!process.env.FORK) return;
  let mc, nl, chess, circuitId, escrow;
  const imp = (rel) => import(pathToFileURL(path.join(__dirname, '..', '..', rel)).href);

  before(async () => {
    await network.provider.send('hardhat_mine', ['0x1']); // run on a local block, not the forked one
    mc = await imp('tapeout/movecheck.mjs');
    nl = await imp('tapeout/netlist.mjs');
    chess = await imp('node_modules/chess.js/dist/esm/chess.js');
  });

  it('tapes out MoveCheck through the real TapeOut processor contract', async () => {
    const built = mc.buildMoveCheck();
    await network.provider.request({ method: 'hardhat_impersonateAccount', params: [HOLDER] });
    await network.provider.send('hardhat_setBalance', [HOLDER, '0x56BC75E2D63100000']); // 100 OKB for gas on the fork
    const holder = await ethers.getSigner(HOLDER);
    const cpu = new ethers.Contract(CPU, [
      'function tapeout(bytes netlist, uint32 nIn, uint32 nOut) payable returns (uint256)',
      'function TAPEOUT_FEE() view returns (uint256)',
      'function circuitInfo(uint256) view returns (uint32 nIn, uint32 nOut, uint32 nState, uint32 gateCount)',
      'function netlist(uint256) view returns (bytes)',
      'function eval(uint256 id, bytes inputs) view returns (bytes)',
    ], holder);
    const tok = new ethers.Contract(TRANSISTORS, ['function balanceOf(address,uint256) view returns (uint256)'], holder);
    const fee = await cpu.TAPEOUT_FEE();
    const before = await tok.balanceOf(HOLDER, 0);
    circuitId = await cpu.tapeout.staticCall(built.bytes, built.nIn, built.nOut, { value: fee });
    const tx = await cpu.tapeout(built.bytes, built.nIn, built.nOut, { value: fee, gasLimit: 60_000_000 });
    const rc = await tx.wait();
    const info = await cpu.circuitInfo(circuitId);
    console.log(`      taped out as circuit #${circuitId} on ${CPU}; gas ${rc.gasUsed}; fee ${ethers.formatEther(fee)} OKB`);
    console.log(`      circuitInfo: ${info.nIn} in, ${info.nOut} out, ${info.nState} state, ${info.gateCount} gates; transistors burned: ${before - (await tok.balanceOf(HOLDER, 0))}`);
    expect(Number(info.gateCount)).to.equal(built.gates);
    expect(ethers.hexlify(await cpu.netlist(circuitId))).to.equal(ethers.hexlify(built.bytes));
  });

  it('escrow.checkMove agrees with the local evaluator on real positions', async () => {
    const [owner] = await ethers.getSigners();
    escrow = await (await ethers.getContractFactory('ChessArenaEscrow')).deploy(owner.address, owner.address, owner.address, [USDT, USDT0, USDC]);
    await escrow.setMoveCheck(CPU, circuitId);
    const built = mc.buildMoveCheck();
    const circ = nl.load(built.bytes, built.nIn, built.nOut);
    const { Chess } = chess;
    const g = new Chess();
    let checked = 0, legalOk = 0, illegalRejected = 0;
    let s = 42; const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    console.log('      escrow deployed; checking moves');
    for (let ply = 0; ply < 24 && !g.isGameOver(); ply++) {
      const fen = g.fen(), moves = g.moves({ verbose: true });
      const legal = moves[Math.floor(rnd() * moves.length)];
      const bad = { from: legal.from, to: mc.squareName(Math.floor(rnd() * 64)) };
      for (const mv of [legal, bad]) {
        const bits = mc.encodeInputs(fen, mv.from, mv.to);
        const local = nl.pack(Array.from(nl.evalNand(circ, bits)));
        if (checked === 0) console.log('      first on-chain checkMove…');
        const [ok, out] = await escrow.checkMove(nl.pack(bits), { gasLimit: 30_000_000 });
        expect(ethers.hexlify(out)).to.equal(ethers.hexlify(local));
        checked++;
        if (mv === legal) { expect(ok).to.equal(true); legalOk++; } else if (!moves.some((m) => m.from === bad.from && m.to === bad.to) && !ok) illegalRejected++;
      }
      g.move(legal);
    }
    const gas = await ethers.provider.estimateGas({ gasLimit: 30_000_000, to: CPU, data: new ethers.Interface(['function eval(uint256,bytes)']).encodeFunctionData('eval', [circuitId, nl.pack(mc.encodeInputs(g.fen(), 'e2', 'e4'))]) });
    console.log(`      ${checked} on-chain checks identical to local; ${legalOk} legal moves accepted; ${illegalRejected} random illegal moves rejected; eval gas ≈ ${gas}`);
  });
});
