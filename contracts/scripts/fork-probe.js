// FORK=1 npx hardhat run scripts/fork-probe.js : does Hardhat's EVM survive a TapeOut eval on the fork?
const { ethers, network } = require('hardhat');
async function main() {
  await network.provider.send('hardhat_mine', ['0x1']);
  const abi = ['function eval(uint256 id, bytes inputs) view returns (bytes)'];
  const which = process.env.PROBE || 'small';
  const [cpu, id, input] = which === 'small' ? ['0xd5bc8e63950aa26f0a633d1d9851a20feacac5bb', 9, '0x15'] : ['0x2046aa63bfb03f393ad85a518011fdf8af3ddb53', 3, '0x5aa5'];
  console.log('calling eval on', cpu, '#' + id);
  const out = await new ethers.Contract(cpu, abi, ethers.provider).eval(id, input, { gasLimit: 30_000_000 });
  console.log('fork eval returned', out);
}
main().catch((e) => { console.error(e); process.exit(1); });
