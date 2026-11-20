# ChessArenaEscrow

Stakes for Chess Arena on X Layer, in USDT, USD₮0 or USDC.

The money flow:
1. Both players lock the same stake.
2. The game is played under the referee, which checks every move with the TapeOut MoveCheck circuit.
3. The pot moves only with the referee's EIP-712 signature over `(matchId, outcome, gameHash)`. The winner gets the whole pot (there is no fee at launch, and the contract caps any future fee at 3%); a draw refunds both players in full.

Safety exits:
- the creator can cancel before anyone joins;
- if a live match is never settled, either player can take both stakes back after `settleTimeout` (1 day).

`checkMove(bytes)` calls the TapeOut MoveCheck circuit on chain.

```
npm install
npx hardhat test                                   # 15 tests
FORK=1 npx hardhat test test-fork/tapeout-fork.test.js   # tape out MoveCheck on a fork of X Layer mainnet
```

## Deploy

```
DEPLOYER_KEY=0x… REFEREE=0x… TREASURY=0x… npx hardhat run scripts/deploy.js --network xlayerTestnet
DEPLOYER_KEY=0x… REFEREE=0x… TREASURY=0x… MOVECHECK_CPU=0x… MOVECHECK_ID=… npx hardhat run scripts/deploy.js --network xlayer
```

- **`REFEREE`** is the address of the game server's `REFEREE_KEY`; the server prints it when it starts.
- **On testnet**, the script deploys test stablecoins that anyone can mint.
- **On mainnet**, it allows the real tokens, all checked on chain:
  - USDT `0x1E4a5963aBFD975d8c9021ce480b42188849D41d`
  - USD₮0 `0x779Ded0c9e1022225f8E0630b35a9b54bE713736`
  - USDC `0x74b7F16337b8972027F6196A17a631aC6dE26d22`
