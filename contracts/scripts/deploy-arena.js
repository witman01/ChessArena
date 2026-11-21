// Deploy the playable testnet setup: Test USDT (faucet-minted, gasless deposits) + ChessArenaEscrow,
// with the arena key as deployer, referee, relayer and faucet. Writes ../server/chain.json (public data only).
//   DEPLOYER_KEY=$ARENA_KEY npx hardhat run scripts/deploy-arena.js --network xlayerTestnet
const fs = require('fs');
const path = require('path');
const { ethers, network } = require('hardhat');

async function main() {
  if (network.name === 'xlayer') throw new Error('This script is for testnet. Use deploy.js for mainnet.');
  const [arena] = await ethers.getSigners();
  const chainId = Number((await ethers.provider.getNetwork()).chainId);
  console.log(`network ${network.name} (${chainId}); arena ${arena.address}, ${ethers.formatEther(await ethers.provider.getBalance(arena.address))} OKB`);
  const token = await (await ethers.getContractFactory('TestUSDT')).deploy(arena.address);
  await token.waitForDeployment();
  const escrow = await (await ethers.getContractFactory('ChessArenaEscrow')).deploy(arena.address, arena.address, arena.address, [await token.getAddress()]);
  await escrow.waitForDeployment();
  await (await token.setEscrow(await escrow.getAddress())).wait();
  if (process.env.MOVECHECK_CPU) await (await escrow.setMoveCheck(process.env.MOVECHECK_CPU, process.env.MOVECHECK_ID)).wait();
  const out = {
    network: network.name, chainId,
    rpc: network.config.url || 'http://127.0.0.1:8545',
    escrow: await escrow.getAddress(), token: await token.getAddress(), symbol: 'tUSDT', decimals: 6,
    explorer: chainId === 1952 ? 'https://www.okx.com/web3/explorer/xlayer-test' : '',
    deployedAt: new Date().toISOString(),
  };
  const file = process.env.OUT || path.join(__dirname, '..', '..', 'server', 'chain.json');
  fs.writeFileSync(file, JSON.stringify(out, null, 2) + '\n');
  console.log(JSON.stringify(out, null, 2), '\nwritten to', file);
}
main().catch((e) => { console.error(e); process.exit(1); });
