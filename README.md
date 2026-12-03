<div align="center">

# ♞ Chess Arena

**Real-time staked chess on X Layer.**<br/>
**One signature to stake · every move checked by a TapeOut circuit · encrypted private chat.**

### [▶ Try it live: chess-arena-live.onrender.com](https://chess-arena-live.onrender.com)

[@ChessArenaHQ on X](https://x.com/ChessArenaHQ) · built for the X Layer TapeOut Accelerate hackathon

![Stakes](https://img.shields.io/badge/stakes-X%20Layer%20testnet-1A120E)
![Circuit](https://img.shields.io/badge/MoveCheck-TapeOut%20·%20X%20Layer%20mainnet-1b2f5e)
![Solidity](https://img.shields.io/badge/contract-Solidity%200.8.24-6B4A2E)
![Tests](https://img.shields.io/badge/tests-42%20server%20·%2020%20contract-4F7D2C)
![Gates](https://img.shields.io/badge/circuit-4%2C130%20NAND%20gates-A88462)

</div>

![The Chess Arena landing page](docs/screenshots/hero.jpg)

Two players stake the same amount, play live chess, and an escrow contract on
X Layer pays the winner. Players sign in with Google, get a wallet without a
seed phrase, and never pay gas. Every move runs through **MoveCheck**, a
4,130-gate circuit we designed and taped out on **TapeOut**. Players find each
other by username and agree the match in a private chat that is end-to-end
encrypted over **TapeRelay**.

> **Staking runs on X Layer testnet with test USDT, which has no cash value.**
> Only the MoveCheck circuit is on X Layer mainnet.

## Contents

| | |
|---|---|
| [Why we built it](#why-we-built-it) | [The escrow contract](#the-escrow-contract) |
| [Why players need this](#why-players-need-this) | [Encrypted chat](#encrypted-chat) |
| [Use cases](#use-cases) | [Security and trust](#security-and-trust) |
| [How a match works](#how-a-match-works) | [The experience](#the-experience) |
| [Architecture](#architecture) | [Run it](#run-it) |
| [MoveCheck on TapeOut](#movecheck-on-tapeout) | [Limits](#limits) |

---

## Why we built it

Playing a friend for money online usually means trusting a website three times:
to judge the moves, to hold the stakes, and to pay.

| | A typical site | Chess Arena |
|---|---|---|
| **Who holds the stakes** | The company's account | An escrow contract on X Layer |
| **Who checks the moves** | A private server | A public circuit on TapeOut that anyone can query, next to the server |
| **What you need to start** | Card details and a deposit | A Google account; the wallet is created for you |
| **Gas** | Not applicable, or yours to pay | Paid by the arena |
| **How you agree a match** | A public lobby | A private encrypted chat, a link, or the open lobby |
| **If the result never comes** | Contact support | After one day, either player can return both stakes |

One part still needs trust: our server signs the result. See
[Security and trust](#security-and-trust).

## Why players need this

Two people who want to play chess for a stake can find a board anywhere. What
they can't easily find is a neutral place to put the money, a way to check the
moves, and a wallet setup that doesn't end the conversation.

| Problem today | With Chess Arena |
|---|---|
| You need a wallet, a seed phrase and an extension first | Sign in with Google; Privy creates the wallet |
| You need tokens for gas | You sign once; the arena pays the gas |
| Someone has to hold the stakes | An escrow contract on X Layer holds both |
| Your opponent stakes late, or never | After 3 minutes the match is called off and your stake goes back |
| You can't see how moves are judged | Each move is also put to a public circuit on TapeOut that anyone can query |
| The winner has to chase the payment | The escrow pays once the result is signed |
| Agreeing terms happens in someone else's app | Propose stake, clock and time in an end-to-end encrypted chat |
| The server disappears mid-game | After one day either player can return both stakes |

## Use cases

| | Use case | In one line |
|---|---|---|
| ♔ | **Friendly rivalry** | Two friends put an equal stake on a game and let the contract hold it |
| ♕ | **Open challenge** | Post a match in the Arena chat and anyone can take it |
| ♖ | **Private match** | Agree the stake, clock and time in an encrypted chat before anything opens |
| ♗ | **Rematch** | Ask again at the same stake; the opponent accepts or declines |
| ♘ | **First time onchain** | Someone with only a Google account plays a staked game with no gas |
| ♙ | **Practice** | Play the bot with nothing staked |
| ♞ | **Settle a doubt** | Re-check a move against the movement rules yourself with MoveCheck's `eval()` |
| ♜ | **Builders** | Any chess app can read the MoveCheck circuit on X Layer mainnet |

## How a match works

| Step | | What happens |
|---|---|---|
| 1 | **Sign in** | Google sign-in through Privy, which creates a wallet. New players get 100 test USDT |
| 2 | **Agree** | Propose a stake, clock and time in a private chat, or create a match and share the link |
| 3 | **Stake** | Each player signs one `Deposit` message (EIP-712) for exactly this match, colour and amount. The arena submits it and pays the gas |
| 4 | **Play** | Live chess on server clocks. Every move must pass MoveCheck; the game server adds king safety |
| 5 | **Settle** | The referee signs the result and the escrow pays the whole pot. A draw refunds both. The fee is 0% |
| 6 | **Again** | Ask for a rematch. The opponent accepts or declines, and both stake again |

If the second player does not stake within 3 minutes, the match is called off
and the first stake goes back. A player can be in one match at a time.

## Architecture

```mermaid
sequenceDiagram
    autonumber
    participant A as Player A<br/>(Privy wallet)
    participant B as Player B<br/>(Privy wallet)
    participant R as TapeRelay<br/>(encrypted chat)
    participant S as Game server<br/>(referee)
    participant M as MoveCheck circuit 1<br/>(TapeOut, X Layer mainnet)
    participant E as Escrow<br/>(X Layer testnet)

    A->>R: sealed match proposal
    R->>B: delivers ciphertext
    B->>R: sealed "accept"
    A->>S: signed Deposit (no gas)
    S->>E: depositFor(A), gas paid by the arena
    B->>S: signed Deposit (no gas)
    S->>E: depositFor(B), the match is live
    loop every move
        A->>S: move
        S->>S: MoveCheck netlist, then king safety
        S-->>M: eval(), a free read that confirms the move
    end
    S->>S: sign result (EIP-712)
    S->>E: settle(result, signature)
    E->>A: pays the winner
```

| Component | Built with | Role |
|---|---|---|
| `contracts/` | Solidity 0.8.24, Hardhat, OpenZeppelin | Escrow: signed deposits, settlement, refunds |
| `server/` | Node, ws, chess.js, ethers | Game server, clocks, referee signature, gas, player directory |
| `tapeout/` | Node, our own netlist compiler | The MoveCheck circuit, its tests and the tape-out script |
| `mockup/` | Plain JavaScript and CSS, no build step | The web app |
| Sign-in | Privy | Google sign-in and embedded wallets |
| Private chat | TapeRelay (`@taperelay/client`) | End-to-end encrypted delivery |

## MoveCheck on TapeOut

MoveCheck is a logic circuit made only of NAND gates. It reads a position and a
move (277 bits) and answers with 5 bits: legal, capture, promotion, castle, en
passant.

| | |
|---|---|
| **Gates** | 4,130 NAND |
| **Processor** ("Chess Arena") | [`0x35C6EcB626f32663Ad3B11d4312cec17e6b854A6`](https://www.okx.com/web3/explorer/xlayer/address/0x35C6EcB626f32663Ad3B11d4312cec17e6b854A6) |
| **Circuit** | #1 |
| **Tape-out transaction** | [`0xc201e00b…a3fa2d`](https://www.okx.com/web3/explorer/xlayer/tx/0xc201e00b5993acb042abe5a0043f5b944524d21763209a4c4dac093c85a3fa2d) |
| **Network** | X Layer mainnet (chain 196) |

| It checks | It does not check |
|---|---|
| Piece type and movement pattern | Whether your own king is left in check |
| Clear path for sliding pieces | Castling out of or through check |
| Captures, en passant, promotion | Draw rules and clocks |
| Castling rights and empty squares | |

The right-hand column is enforced by the game server with chess.js.

**How a move is checked.** The server runs the same netlist locally and rejects
the move if it fails. It then asks circuit #1 on mainnet for its answer. That
read is free and runs beside the game, so a slow network never holds up a move.
The match screen shows how many moves the mainnet circuit confirmed.

**How the circuit was tested** (`node tapeout/test-movecheck.mjs`)

| Test | Result |
|---|---|
| Reference rules against chess.js | 644 of 644 positions identical (19,787 legal moves) |
| Circuit against the reference | 2,637,824 of 2,637,824 from/to pairs identical on all 5 outputs |
| Netlist stored on mainnet against ours | Identical |

Anyone can re-check a move by calling `eval(1, inputs)` on the processor.

## The escrow contract

`ChessArenaEscrow` on X Layer testnet:
[`0x43dCb8A11e805cAd7f1bAf7A6D9631fD834E3765`](https://www.okx.com/web3/explorer/xlayer-test/address/0x43dCb8A11e805cAd7f1bAf7A6D9631fD834E3765)
· test USDT:
[`0xD642913eB224322d53e6da0B07943cC330693134`](https://www.okx.com/web3/explorer/xlayer-test/address/0xD642913eB224322d53e6da0B07943cC330693134)

| Method | Who can call | What it does |
|---|---|---|
| `depositFor(...)` | Anyone holding the player's signature (the arena) | Stakes for a player. The first deposit opens the match; the second starts it |
| `createMatch` · `joinMatch` | The player | The same, paying your own gas |
| `cancelMatch(id)` | The creator or the referee | Before anyone joins; pays only the creator |
| `settle(id, outcome, gameHash, signature)` | Anyone holding the referee's signature | Pays the winner, or refunds both on a draw |
| `refundExpired(id)` | Either player, one day after the start | Returns both stakes if no result was ever settled |
| `checkMove(inputs)` | Anyone (view) | Calls MoveCheck when one is configured on the same chain |

**A real game, end to end.** Match `CA-ZFDS44` was played by two automated test
players: seven moves, all seven confirmed by the mainnet circuit, and the pot of
50 test USDT
[paid out here](https://www.okx.com/web3/explorer/xlayer-test/tx/0x1e60215c5ca693b7db78da5727e817ea9d485ea1f9516c628cbc401a27e317ed).

## Encrypted chat

| | Private messages | Arena group chat |
|---|---|---|
| **Who can read it** | Only the two players | Everyone in the arena |
| **Carried by** | TapeRelay | Our game server |
| **Encryption** | X25519 + XChaCha20-Poly1305, signed by the sender | None: it is an open room |
| **Photos** | Encrypted in the browser (AES-GCM); our server stores only ciphertext and the key travels inside the sealed message | Not available |

If the other player has not connected to TapeRelay yet, private messages go
through our game server instead, and the chat says so. In that case the server
could read them, photo keys included.

## Security and trust

| Question | Answer |
|---|---|
| Can the arena take a deposit for something else? | No. The signature names the match, colour, token, amount and deadline |
| Can it send a stake to a third party? | Not through `settle` or the refunds: they pay only the two players, minus a fee that is 0% now and capped at 3% |
| Can it declare the wrong winner? | **Yes, this part is trusted.** The referee key signs the outcome, and the contract owner can change the referee. MoveCheck makes moves checkable, but the escrow does not replay the game |
| What if the server disappears mid-game? | After one day either player calls `refundExpired` and both stakes return |
| Who holds the player's wallet key? | Privy's embedded wallet. Players can export it; we never see it |
| Where are our own keys? | In the host's private settings, never in this repository |

Not audited and testnet only. See [SECURITY.md](SECURITY.md) to report a
vulnerability.

## The experience

### On a laptop

| | |
|---|---|
| ![A live game on a laptop](docs/screenshots/laptop-live.jpg) | ![The result page on a laptop](docs/screenshots/laptop-result.jpg) |
| **Play.** Each move is checked by MoveCheck and confirmed by circuit #1. | **Result.** The payout, the move checks and the settlement link. |
| ![Private chat with a match proposal on a laptop](docs/screenshots/laptop-chat.jpg) | ![The deposit screen on a laptop](docs/screenshots/laptop-deposit.jpg) |
| **Private chat.** A match proposal, end-to-end encrypted over TapeRelay. | **Stake.** One slide, one signature, no gas. |
| ![Home on a laptop](docs/screenshots/laptop-home.jpg) | ![The Arena group chat on a laptop](docs/screenshots/laptop-arena.jpg) |
| **Home.** Quick match, create, join and practice. | **Arena.** The open group chat (not encrypted). |

### On a phone

| | | |
|---|---|---|
| ![Home](docs/screenshots/home.jpg) | ![Private chat with a match proposal](docs/screenshots/private-chat.jpg) | ![The deposit screen](docs/screenshots/deposit.jpg) |
| **Home.** Quick match, create, join, and who is online. | **Private chat.** A photo and a match proposal, end-to-end encrypted. | **Stake.** One slide, one signature, no gas. |
| ![A live game](docs/screenshots/live-game.jpg) | ![The result page](docs/screenshots/result.jpg) | ![Profile and winnings](docs/screenshots/profile.jpg) |
| **Play.** Server clocks and a gold set. | **Result.** The payout and the on-chain move checks. | **Profile.** Balance, winnings and every payout. |

The screenshots come from a local copy running against X Layer testnet, with two
automated test players.

| Feature | Details |
|---|---|
| **Find players** | Search by username, online or not; unique names and profile photos |
| **Chat** | Private and group rooms, replies, photos, match proposals with Accept and Decline |
| **Matches** | Quick match, invite link, one at a time, rematch on request |
| **Practice** | Play the bot with nothing staked |
| **Profile** | USDT won, lost and net; win-loss-draw record; recent games with payout links |
| **Tournaments** | Coming soon |

## Run it

| What | Command |
|---|---|
| Install | `npm install` |
| App and game server | `npm start`, then open http://127.0.0.1:5210 |
| Server tests (42) | `npm test` |
| Server against a local chain | `npm run test:chain` |
| Contract tests (20) | `cd contracts && npm install && npx hardhat test` |
| MoveCheck tests (about 5 minutes) | `node tapeout/test-movecheck.mjs` |
| Rebuild the TapeRelay bundle | `npm run build:relay` |

Open two browsers, or a normal and a private window, to play yourself. Without
`ARENA_KEY`, stakes are simulated.

| Variable | What it does |
|---|---|
| `ARENA_KEY` | Testnet key that pays gas, signs results and runs the faucet. Turns real testnet stakes on |
| `PRIVY_APP_ID` | Privy app used to verify sign-ins; it must match the ID in `mockup/privy.js` |
| `PLAYERS_FILE` | Where the player directory is kept, for example on a persistent disk |
| `MOVECHECK_ONCHAIN=0` | Turns off the mainnet confirmation of moves |
| `EXAMPLE_CHAT=0` | Starts the Arena chat without its labelled example conversation |

To deploy your own escrow and test USDT, see
[contracts/README.md](contracts/README.md).

## Repository

| Path | What |
|---|---|
| `mockup/` | The web app and the [whitepaper](mockup/whitepaper.html) |
| `server/` | Game server, referee, chain client and tests |
| `contracts/` | `ChessArenaEscrow`, its tests and the deploy scripts |
| `tapeout/` | MoveCheck: circuit, compiler, tests, tape-out script and `deployment.json` |
| `docs/` | Screenshots |
| `SECURITY.md` | Trust model and how to report a vulnerability |
| `DESIGN.md` | The original design notes |

## Limits

| Limit | Note |
|---|---|
| Testnet stakes | Not audited; do not use with real funds |
| Trusted referee | The result is signed by our server, as explained above |
| Data on the free host | A redeploy clears usernames, photos, records and server-relayed messages unless `PLAYERS_FILE` is on a persistent disk |
| Chat history | Encrypted messages are kept in each player's browser, so clearing site data removes them |
| Photos | Encrypted photos are removed after about 3 days |
| Tournaments | Not open yet; staked entries need their own escrow |

## Credits

Built by **witman**. Marks of X Layer, TapeOut and Privy belong to their owners.
Chess rules: [chess.js](https://github.com/jhlywa/chess.js). Avatars:
[DiceBear](https://www.dicebear.com). Flags: [Flagcdn](https://flagcdn.com).

Audio from the retired Japanese style, still in the repository:
Koto performance by Torsodog
([CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)) · Shika no Tōne,
shakuhachi, Araki Kodō III (public domain).
