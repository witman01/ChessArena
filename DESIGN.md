# Chess Arena: Design

> Real-time onchain chess on X Layer. Two players stake value, play a live game,
> and the result settles transparently onchain. Skill decides who wins, not luck.

This file is the source of truth. Update it whenever a decision changes.

---

## 1. The idea

Turn skill-based games, starting with chess, into verifiable, trustless competitive
markets.

- **Stake:** both players lock the same stake (OKB, or USDT/USDC) in an escrow contract.
- **Play:** the game itself is real-time and off-chain, so moves are instant. Every
  move is signed by the player who made it.
- **Settle:** the result goes onchain with proof: a signed result, a hash of the
  full move list, and a link to the stored game. The contract pays the winner, or
  refunds both players on a draw.
- **Verify:** anyone can open a finished match, replay it move by move, and check
  it against the hash stored onchain.

## 2. Hackathon: X Layer TapeOut Accelerate

- **Deadline:** 7 December 2026, 23:59 UTC, through the Google Form. Online event; shortlisted teams attend an offline Demo Day.
- **Prizes:** 100,000 USDT. 1st place gets 20k; five 2nd places get 10k each; five 3rd places get 6k each.
- **Hard requirement:** build within the TapeOut ecosystem. Either use TapeOut circuits, contracts or onchain data on X Layer, **or run on X Layer DeWEB**.
- **Submission must explain:**
  - the product, the target users and how to reach them;
  - the revenue model, and why users would pay and keep using it;
  - an access link;
  - which TapeOut projects or features it uses.
- **Judging:**
  - user value and commercial potential;
  - innovation;
  - ecosystem integration (DeWEB, FabX, TapeCode, TapeKit, TapeSend);
  - product readiness and UX;
  - a demo video of 3 minutes or less covering the problem, the core features, the users and business model, and the TapeOut usage.

**Narrative (the user's):** Chess Arena runs on X Layer and uses TapeOut NAND and LATCH circuits as verifiable state machines for three things: board representation, legal-move checks and game progression. That makes anti-cheat tournaments possible, because every critical rule is enforced on-chain instead of trusted off-chain.
- **Entry:** players pay stakes in USDT (USD₮0) or USDC, and OKB covers gas.
- **Payouts:** the circuits (modular REFs plus hybrid on/off-chain execution) confirm valid moves and outcomes before prizes are released.
- **Submission:** product readiness on **mainnet (chain ID 196)**, a working demo of TapeOut-verified play, and real user value through fair competitive chess.

**Circuit (built and tested, see `tapeout/README.md`):** **MoveCheck** is a TAP-02 netlist of **4,130 NAND gates**.
- **Inputs:** the board, the side to move, the from and to squares, castling rights and the en-passant file.
- **Outputs:** ok, capture, promotion, castle and en passant.
- **What it checks:** whose piece it is, the movement pattern of every piece, a clear path for sliding pieces, captures, pawn double steps, en passant, promotion and castling.
- **What it leaves to chess.js on the server:** king safety, meaning not leaving your own king in check and not castling out of or through check.

How it was tested:
- MoveCheck matches the rules on 6.48M (from, to) pairs across 1,583 positions.
- X Layer's TapeOut contract accepts it in a simulated tape-out; only the transistor burn is left.
- It was taped out for real on a fork of X Layer mainnet (circuit #106).

Checking one move on chain costs about 9.6M gas (about 0.0002 OKB). Every move in the game server must pass the circuit, and every result is signed for the escrow.

To tape out on mainnet:
- 4,130 transistor tokens and 0.0013 OKB;
- `node tapeout/tapeout.mjs --send`.

**Fallback if the full rules don't fit in time:** verify the board state and move geometry on-chain for every move, keep king safety and checkmate as a dispute circuit, and keep the referee signatures as a backstop.

**Also from the ecosystem:** host the front end on **DeWEB**, so it can't be taken down, and keep match records and game hashes as on-chain data.

**Revenue:**
- no fee at launch: the winner takes the whole pot (the contract can never charge more than 3%);
- no cut of tournament entry fees at launch;
- later: sponsored tournaments and premium styles.

Players keep coming back for fair, skill-based stakes, ratings and tournaments.

## 3. Styles

**Classic is the default.** Every visitor opens in Classic (light), with grey call-to-action buttons. Japanese can be turned on in Settings, and the choice is remembered.

| Style | Look |
| --- | --- |
| **Classic** | A clean board with traditional pieces, built from the user's existing UI and enhanced |
| **Japanese** | The same English text and normal chess pieces; the Japanese feel comes from Yoru's motion. It has a three.js night garden behind the app, with a torii, paper lanterns, stone lanterns, a moon, rain and embers; in light mode it is dawn with falling petals. Ink floods the screen between pages, titles brush in letter by letter, seals stamp confirmations, the loader reads "Lighting the lanterns", pieces slide and captures splash ink, and koto music plays (toggle ♪). |

The logo is the user's chess sticker (`ui-reference/logo-sticker.webp`), with a white sticker outline added so it reads on dark backgrounds too. There are two versions: `img/logo-full.png` with the text, and `img/logo-mark.png` with only the emblem. Reference images go in `ui-reference/`.

**Accounts:** Privy only, for both sign-up and sign-in. Privy creates the user's wallet on X Layer. After the first sign-in, the user picks:
- an avatar: DiceBear Avataaars with natural tones, or their own photo;
- a username, checked for availability;
- a country, from a searchable list with flags.

**Stakes:** 10, 25, 50, 100, 250 or 500 USDT, or a custom amount. The default is 50.

## 4. Match flow

```
Sign in with Privy → profile (avatar, username, country) → Arena lobby
  → Create match: stake + time control (1+0, 3+2, 5+0, 10+0)
  → the creator's stake is locked in the contract (status: Open)
  → Opponent joins and locks the same stake (status: Live)
  → Live game: moves go over WebSocket, each one signed; clocks run on the server
  → Game ends (mate, resign, timeout, draw)
  → Settlement: signed result + move hash → contract → winner paid
  → Match page: replay, result, explorer transaction link
```

**Safety paths:**

- Nobody joins → the creator cancels and gets a refund.
- A player disconnects → their clock runs out, and they lose on time.
- The server goes down → after a timeout, both players can reclaim their stakes.

## 5. Settlement (trust model)

Checking every chess move onchain costs too much for a live game, so v1 uses a
**referee plus co-signature** model:

1. **Mutual:** both players sign the same result. The contract settles at once
   with no trust needed.
2. **Referee:** the game server checks every move with chess.js and signs the
   result (EIP-712). The contract accepts the referee's key.
3. **Transparency:** the result also carries `keccak256(PGN)`, and the PGN
   (signed moves) is stored, so anyone can replay it and check.
4. **Later (v2):** an optimistic window. A result can be challenged by submitting
   the signed move list, and an onchain verifier checks the disputed move.

There is no fee at launch. The contract has a hard cap of 3%, and any fee the
owner sets is visible to everyone on chain.

## 6. Contract: `ChessArena.sol`

| Function | What it does |
| --- | --- |
| `createMatch(token, stake, timeControl)` | Locks the creator's stake and opens the match |
| `joinMatch(id)` | Locks the opponent's stake and starts the match |
| `cancelMatch(id)` | Refunds the creator if nobody joined |
| `settle(id, result, pgnHash, sigs)` | Pays the winner, or refunds both on a draw; emits `Settled` |
| `reclaim(id)` | Refunds both players if a live match is never settled |

Events: `MatchCreated`, `MatchJoined`, `Settled`, `Cancelled`, `Reclaimed`.

## 7. Stack

| Part | Choice |
| --- | --- |
| Chain | X Layer **mainnet, chain ID 196** (gas in OKB); testnet 1952 for development only |
| Contracts | Solidity with Foundry or Hardhat; OpenZeppelin (ReentrancyGuard, EIP712, SafeERC20) |
| Web | Next.js with wagmi and viem, OKX Wallet first, with other wallets also supported |
| Game server | Node, WebSocket, chess.js (move checking, clocks), signs the referee results |
| Storage | PGN and signed moves in a database; IPFS optional |

## 8. Milestones

| # | Milestone | Status |
| --- | --- | --- |
| M0 | Clickable mockup in `mockup/`: a style chooser, then 16 frames in Classic and Japanese, light and dark | ✅ |
| M1 | `ChessArenaEscrow.sol` (USDT, USD₮0, USDC; referee-signed settlement; refunds) and 15 tests; MoveCheck circuit built, tested and taped out on a fork | ✅ built · ⏳ deploy and real tape-out (need keys, OKB, transistors) |
| M2 | Live play: lobby, WebSocket game, clocks, every move through MoveCheck, signed results | ✅ |
| M3 | Settlement end to end, match replay and verify page | ⏳ |
| M4 | Polish, demo video, submission | ⏳ |
