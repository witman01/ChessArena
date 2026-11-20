const { expect } = require('chai');
const { ethers } = require('hardhat');
const { time } = require('@nomicfoundation/hardhat-toolbox/network-helpers');
const path = require('path');
const { pathToFileURL } = require('url');

const U = (n) => ethers.parseUnits(String(n), 6); // 6-decimal stablecoins
const W = 1, B = 2, DRAW = 3;

describe('ChessArenaEscrow', function () {
  let escrow, usdt, usdc, proc, owner, refereeSigner, treasury, alice, bob, carol, ref, chainId;
  const code = 'CA-7F3K9Q';
  let id;

  before(async () => {
    // The very module the game server uses to sign results.
    ref = await import(pathToFileURL(path.join(__dirname, '..', '..', 'server', 'referee.mjs')).href);
  });

  beforeEach(async () => {
    [owner, treasury, alice, bob, carol] = await ethers.getSigners();
    refereeSigner = ethers.Wallet.createRandom();
    const Stable = await ethers.getContractFactory('MockStable');
    usdt = await Stable.deploy('Tether USD', 'USDT');
    usdc = await Stable.deploy('USD Coin', 'USDC');
    const Escrow = await ethers.getContractFactory('ChessArenaEscrow');
    escrow = await Escrow.deploy(owner.address, refereeSigner.address, treasury.address, [await usdt.getAddress(), await usdc.getAddress()]);
    proc = await (await ethers.getContractFactory('MockProcessor')).deploy();
    chainId = Number((await ethers.provider.getNetwork()).chainId);
    for (const p of [alice, bob, carol]) {
      await usdt.mint(p.address, U(10_000)); await usdc.mint(p.address, U(10_000));
      await usdt.connect(p).approve(await escrow.getAddress(), ethers.MaxUint256);
      await usdc.connect(p).approve(await escrow.getAddress(), ethers.MaxUint256);
    }
    id = ref.matchKey(code);
  });

  const sign = async (winner, moves, who = refereeSigner, c = code) => ref.signResult(who, { chainId, contract: await escrow.getAddress() }, c, winner, moves);
  const live = async (stake = 100, token = usdt) => {
    await escrow.connect(alice).createMatch(id, await token.getAddress(), U(stake), true);
    await escrow.connect(bob).joinMatch(id);
  };

  it('locks both stakes and records the colours', async () => {
    await live(250);
    const m = await escrow.matches(id);
    expect(m.white).to.equal(alice.address);
    expect(m.black).to.equal(bob.address);
    expect(m.status).to.equal(2n); // Live
    expect(await usdt.balanceOf(await escrow.getAddress())).to.equal(U(500));
  });

  it('pays the winner the whole pot while there is no fee', async () => {
    await live(50);
    expect(await escrow.feeBps()).to.equal(0n);
    const r = await sign('b', ['f3', 'e5', 'g4', 'Qh4#']);
    await expect(escrow.connect(carol).settle(id, r.outcome, r.gameHash, r.signature))
      .to.emit(escrow, 'MatchSettled').withArgs(id, B, r.gameHash, bob.address, U(100), 0n);
    expect(await usdt.balanceOf(bob.address)).to.equal(U(10_000 - 50 + 100));
    expect(await usdt.balanceOf(alice.address)).to.equal(U(10_000 - 50));
    expect(await usdt.balanceOf(treasury.address)).to.equal(0n);
    expect(await usdt.balanceOf(await escrow.getAddress())).to.equal(0n);
  });

  it('sends a fee to the treasury only if the owner sets one', async () => {
    await escrow.setFee(100, treasury.address); // 1%
    await live(100);
    const r = await sign('b', ['f3', 'e5', 'g4', 'Qh4#']);
    await expect(escrow.connect(carol).settle(id, r.outcome, r.gameHash, r.signature))
      .to.emit(escrow, 'MatchSettled').withArgs(id, B, r.gameHash, bob.address, U(198), U(2));
    expect(await usdt.balanceOf(treasury.address)).to.equal(U(2));
    expect(await usdt.balanceOf(await escrow.getAddress())).to.equal(0n);
  });

  it('refunds both players in full on a draw', async () => {
    await live(50, usdc);
    const r = await sign(null, ['e4', 'e5']);
    await escrow.settle(id, r.outcome, r.gameHash, r.signature);
    expect(r.outcome).to.equal(DRAW);
    expect(await usdc.balanceOf(alice.address)).to.equal(U(10_000));
    expect(await usdc.balanceOf(bob.address)).to.equal(U(10_000));
  });

  it('matches the signature digest the server computes', async () => {
    const r = await sign('w', ['e4']);
    expect(await escrow.resultDigest(id, r.outcome, r.gameHash)).to.equal(r.digest);
  });

  it('rejects a result signed by anyone but the referee', async () => {
    await live();
    const r = await sign('w', ['e4'], ethers.Wallet.createRandom());
    await expect(escrow.settle(id, r.outcome, r.gameHash, r.signature)).to.be.revertedWithCustomError(escrow, 'BadSignature');
  });

  it('rejects a signature whose outcome or game was changed', async () => {
    await live();
    const r = await sign('b', ['f3', 'e5', 'g4', 'Qh4#']);
    await expect(escrow.settle(id, W, r.gameHash, r.signature)).to.be.revertedWithCustomError(escrow, 'BadSignature');
    await expect(escrow.settle(id, r.outcome, ref.gameHash(['e4']), r.signature)).to.be.revertedWithCustomError(escrow, 'BadSignature');
  });

  it('rejects a signature from another match', async () => {
    await live();
    const r = await sign('w', ['e4'], refereeSigner, 'CA-OTHER1');
    await expect(escrow.settle(id, r.outcome, r.gameHash, r.signature)).to.be.revertedWithCustomError(escrow, 'BadSignature');
  });

  it('pays out only once', async () => {
    await live();
    const r = await sign('w', ['e4']);
    await escrow.settle(id, r.outcome, r.gameHash, r.signature);
    await expect(escrow.settle(id, r.outcome, r.gameHash, r.signature)).to.be.revertedWithCustomError(escrow, 'NotLive');
  });

  it('cannot settle a match that never started', async () => {
    await escrow.connect(alice).createMatch(id, await usdt.getAddress(), U(10), true);
    const r = await sign('w', []);
    await expect(escrow.settle(id, r.outcome, r.gameHash, r.signature)).to.be.revertedWithCustomError(escrow, 'NotLive');
  });

  it('lets the creator cancel before anyone joins, and nobody else', async () => {
    await escrow.connect(alice).createMatch(id, await usdt.getAddress(), U(10), false);
    await expect(escrow.connect(bob).cancelMatch(id)).to.be.revertedWithCustomError(escrow, 'NotCreator');
    await escrow.connect(alice).cancelMatch(id);
    expect(await usdt.balanceOf(alice.address)).to.equal(U(10_000));
    await expect(escrow.connect(bob).joinMatch(id)).to.be.revertedWithCustomError(escrow, 'NotOpen');
  });

  it('blocks joining your own match, a full match, or reusing an id', async () => {
    await escrow.connect(alice).createMatch(id, await usdt.getAddress(), U(10), true);
    await expect(escrow.connect(alice).joinMatch(id)).to.be.revertedWithCustomError(escrow, 'OwnMatch');
    await escrow.connect(bob).joinMatch(id);
    await expect(escrow.connect(carol).joinMatch(id)).to.be.revertedWithCustomError(escrow, 'NotOpen');
    await expect(escrow.connect(carol).createMatch(id, await usdt.getAddress(), U(10), true)).to.be.revertedWithCustomError(escrow, 'MatchExists');
  });

  it('only accepts listed tokens and a non-zero stake', async () => {
    const Stable = await ethers.getContractFactory('MockStable');
    const junk = await Stable.deploy('Junk', 'JNK');
    await expect(escrow.connect(alice).createMatch(id, await junk.getAddress(), U(10), true)).to.be.revertedWithCustomError(escrow, 'TokenNotAllowed');
    await expect(escrow.connect(alice).createMatch(id, await usdt.getAddress(), 0, true)).to.be.revertedWithCustomError(escrow, 'BadStake');
  });

  it('refunds both players if a live match is never settled', async () => {
    await live(40);
    await expect(escrow.connect(alice).refundExpired(id)).to.be.revertedWithCustomError(escrow, 'TooEarly');
    await time.increase(24 * 3600 + 1);
    await expect(escrow.connect(carol).refundExpired(id)).to.be.revertedWithCustomError(escrow, 'NotPlayer');
    await escrow.connect(bob).refundExpired(id);
    expect(await usdt.balanceOf(alice.address)).to.equal(U(10_000));
    expect(await usdt.balanceOf(bob.address)).to.equal(U(10_000));
  });

  it('keeps admin powers with the owner, and caps the fee at 3%', async () => {
    await expect(escrow.connect(alice).setReferee(alice.address)).to.be.revertedWithCustomError(escrow, 'OwnableUnauthorizedAccount');
    await expect(escrow.setFee(301, treasury.address)).to.be.revertedWithCustomError(escrow, 'BadConfig');
    await escrow.setFee(300, treasury.address);
    expect(await escrow.feeBps()).to.equal(300n);
  });

  it('asks the TapeOut MoveCheck circuit about a move', async () => {
    await expect(escrow.checkMove('0x00')).to.be.revertedWithCustomError(escrow, 'BadConfig');
    await escrow.setMoveCheck(await proc.getAddress(), 1);
    await proc.setOut('0x03'); // ok + capture
    let [ok] = await escrow.checkMove('0x00');
    expect(ok).to.equal(true);
    await proc.setOut('0x00');
    [ok] = await escrow.checkMove('0x00');
    expect(ok).to.equal(false);
  });
});
