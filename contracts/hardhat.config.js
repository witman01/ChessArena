require('@nomicfoundation/hardhat-toolbox');

const accounts = process.env.DEPLOYER_KEY ? [process.env.DEPLOYER_KEY] : [];

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  mocha: { timeout: 600000 },
  solidity: { version: '0.8.24', settings: { optimizer: { enabled: true, runs: 500 }, evmVersion: 'cancun' } },
  networks: {
    // FORK=1: a local copy of X Layer mainnet, used to tape out MoveCheck through the real TapeOut contracts.
    hardhat: process.env.FORK
      ? { chainId: 196, hardfork: 'cancun', blockGasLimit: 60_000_000, forking: { url: process.env.XLAYER_RPC || 'https://xlayer.drpc.org' }, chains: { 196: { hardforkHistory: { cancun: 0 } } } }
      : {},
    localhost: { url: 'http://127.0.0.1:8545', chainId: 31337 },
    xlayer: { url: process.env.XLAYER_RPC || 'https://xlayer.drpc.org', chainId: 196, accounts },
    xlayerTestnet: { url: process.env.XLAYER_TESTNET_RPC || 'https://testrpc.xlayer.tech', chainId: 1952, accounts },
  },
};
