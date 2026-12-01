# Chess Arena

Real-time staked chess on X Layer. Two players stake USDT, play live, and the result settles onchain. Skill decides the winner, not luck.

This repo holds the **clickable mockup** (M0), built for the X Layer TapeOut Accelerate hackathon.

- **Two styles**, switchable from Settings or the top bar:
  - **Classic:** walnut and cream.
  - **Japanese:** a living three.js night garden with lanterns, ink transitions and koto music.
- **Light and dark** modes in both styles.
- **17 screens:** choose your arena, landing, sign-in, wallet, lobby, create and join, waiting room, escrow deposit, live match (real chess rules), result, security and settings.

## Run locally

```
npm install
npm start
```

Open http://127.0.0.1:5210. The Node server serves the app and runs live games over WebSocket (`/ws`). It is the referee: it holds every game, checks every move with chess.js, runs the clocks, and decides checkmate, stalemate, draws, resignations and timeouts.

To play yourself, open two browsers, or a normal and a private window. Each one is its own player. On phones the app has a bottom bar: Home, Search (find players), a button to create a match, Inbox (chat) and Profile. Create a match in one, then open the invite link in the other.

`npm test` plays scripted games between two simulated players and checks the referee (simulated stakes).
`npm run test:chain` runs the same server against a local chain with the real escrow: faucet, signed deposits, a game, the payout and a refund.

## Chat: group rooms and encrypted messages (TapeRelay)

The Chat page (`#/chat`) has the Arena group chat, a private room for each match, and private messages between players.

Players can find each other by username, online or not. The server keeps a directory of every player who has joined (public id, name, country, public TapeRelay address and their win/loss/draw record) in `server/data/players.json`, which is git-ignored. Set `PLAYERS_FILE` to keep it somewhere else, for example on a persistent disk. Profiles show this real record; there is no made-up rating.

Private messages are end-to-end encrypted and carried by **TapeRelay**, TapeOut's relay network on X Layer (`@taperelay/client`, bundled into `mockup/relay.js` by `npm run build:relay` from `mockup/relay-src.mjs`):

- Each browser creates its own TapeRelay identity (`key:0x…@relay1.taperelay.com`) and an X25519 key pair, and publishes the public key signed by its identity key.
- Messages are sealed in the sender's browser (X25519 + XChaCha20-Poly1305), signed, and delivered by the relay, which only holds ciphertext. The history is kept in each player's browser.
- TapeRelay only delivers mail from approved senders. The game server keeps a directory of players' public TapeRelay addresses, so every player's browser approves the other arena players automatically. The server never sees message text or keys.
- Players can propose a match inside a private chat (stake, time control, start time). Once it is accepted, the proposer opens the match and the other player gets a Join button. Agreed matches show a countdown and a reminder when they are due.
- If TapeRelay is unreachable, or the other player has not connected to it yet, messages go through the game server and are labelled "Not encrypted yet".

## Real stakes (X Layer testnet)

Stakes go into `ChessArenaEscrow` on X Layer. Players never pay gas and never approve anything:

1. **Get test USDT.** One tap; the arena mints 100 tUSDT to your Privy wallet.
2. **Stake with one signature.** You sign a `Deposit` message (EIP-712) for exactly this match, colour and amount. The arena submits it with `depositFor` and pays the gas. The money can't go anywhere else.
3. **Play.** Every move passes the TapeOut MoveCheck circuit; the referee signs the result.
4. **Get paid.** The arena calls `settle` the moment the game ends. The escrow pays the winner the whole pot (0% fee) or refunds both on a draw. If the other player never stakes, the referee hands your stake straight back.

Tournaments are free to enter for now. Staked tournament entries need their own escrow, which is not built yet.

The arena key (`ARENA_KEY`) is the deployer, referee, relayer and faucet on testnet. It lives only in `.env` locally and in the host's private settings.

Set it up:

```
# 1. fund the arena address with testnet OKB from the OKX X Layer testnet faucet
# 2. deploy Test USDT + the escrow; this writes server/chain.json (public addresses only)
cd contracts && DEPLOYER_KEY=$ARENA_KEY npx hardhat run scripts/deploy-arena.js --network xlayerTestnet
# 3. start the server with ARENA_KEY set: it prints "Stakes: real, on X Layer testnet"
```

Without `ARENA_KEY` or `server/chain.json`, stakes stay simulated.

See `DESIGN.md` for the plan, the hackathon rules and how Chess Arena uses TapeOut.

Built by witman.

## MoveCheck on TapeOut (X Layer mainnet)

The MoveCheck circuit (4,130 NAND gates) is taped out on TapeOut, on X Layer mainnet:

- Processor ("Chess Arena", circuits contract): `0x35C6EcB626f32663Ad3B11d4312cec17e6b854A6`
- Circuit ID: `1`
- Tape-out transaction: `0xc201e00b5993acb042abe5a0043f5b944524d21763209a4c4dac093c85a3fa2d`

The game server checks every move with its local copy of the netlist, then asks circuit #1 on mainnet
for the same answer (a free read, no gas). The match screen shows how many moves the mainnet circuit
confirmed. `tapeout/processor.mjs` is the script that created the processor and taped the circuit out;
`tapeout/deployment.json` records the public addresses.
