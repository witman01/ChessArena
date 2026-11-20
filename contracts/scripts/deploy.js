// Deploy ChessArenaEscrow.
//   DEPLOYER_KEY=0x... REFEREE=0x... TREASURY=0x... npx hardhat run scripts/deploy.js --network xlayerTestnet
//   (mainnet: --network xlayer). Optional MOVECHECK_CPU / MOVECHECK_ID wire in the TapeOut circuit.
// REFEREE is the address of the game server's REFEREE_KEY (the server prints it on start).
const { ethers, network } = require('hardhat');

const MAINNET_TOKENS = {
  USDT: '0x1E4a5963aBFD975d8c9021ce480b42188849D41d',
  'USD₮0': '0x779Ded0c9e1022225f8E0630b35a9b54bE713736',
  USDC: '0x74b7F16337b8972027F6196A17a631aC6dE26d22',
};

async function main() {
  const [deployer] = await ethers.getSigners();
  const referee = process.env.REFEREE, treasury = process.env.TREASURY || deployer.address;
  if (!referee) throw new Error('Set REFEREE to the game server referee address');
  console.log(`network ${network.name} (${(await ethers.provider.getNetwork()).chainId}); deployer ${deployer.address}, ${ethers.formatEther(await ethers.provider.getBalance(deployer.address))} OKB`);

  let tokens;
  if (network.name === 'xlayer') tokens = Object.values(MAINNET_TOKENS);
  else {
    // Testnet: deploy test stablecoins so the whole flow can be tried without real money.
    const Stable = await ethers.getContractFactory('MockStable');
    const usdt = await Stable.deploy('Test USDT', 'tUSDT'); await usdt.waitForDeployment();
    const usdc = await Stable.deploy('Test USDC', 'tUSDC'); await usdc.waitForDeployment();
    tokens = [await usdt.getAddress(), await usdc.getAddress()];
    console.log('test tokens (anyone can mint):', tokens.join(', '));
  }
  const Escrow = await ethers.getContractFactory('ChessArenaEscrow');
  const escrow = await Escrow.deploy(deployer.address, referee, treasury, tokens);
  await escrow.waitForDeployment();
  const addr = await escrow.getAddress();
  console.log('ChessArenaEscrow:', addr);
  if (process.env.MOVECHECK_CPU) {
    await (await escrow.setMoveCheck(process.env.MOVECHECK_CPU, process.env.MOVECHECK_ID)).wait();
    console.log('MoveCheck circuit set:', process.env.MOVECHECK_CPU, '#' + process.env.MOVECHECK_ID);
  }
  console.log(`\nStart the game server with ESCROW_ADDRESS=${addr} CHAIN_ID=${(await ethers.provider.getNetwork()).chainId}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
