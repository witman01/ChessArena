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

**How Chess Arena uses TapeOut** (to confirm against the TapeOut docs):

| Layer | Plan |
| --- | --- |
| Front end on **DeWEB** | The whole app is published to DeWEB on X Layer, so it can't be taken down or tampered with. This alone meets the requirement. |
| **TapeCode** hybrid app | The front end is on DeWEB, and the stakes and payouts go through the ChessArena contract. |
| **Circuit** (stretch) | A TapeOut circuit for the result check (for example, verifying the referee and player signatures or the game-hash commitment), called by the contract. |
| Onchain data | Match records and game hashes on X Layer, readable by anyone |

**Revenue:** a 2.5% fee on each pot. Later:
- paid tournaments with entry fees;
- sponsored arenas;
- premium styles and boards.

Players keep coming back for skill-based stakes, ratings and payouts.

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

The protocol takes a small fee (for example 2.5%), set in the contract and
visible to everyone.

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
| Chain | X Layer (EVM, gas in OKB). Testnet chain ID 1952 (check it against the OKX docs); mainnet 196 |
| Contracts | Solidity with Foundry or Hardhat; OpenZeppelin (ReentrancyGuard, EIP712, SafeERC20) |
| Web | Next.js with wagmi and viem, OKX Wallet first, with other wallets also supported |
| Game server | Node, WebSocket, chess.js (move checking, clocks), signs the referee results |
| Storage | PGN and signed moves in a database; IPFS optional |

## 8. Milestones

| # | Milestone | Status |
| --- | --- | --- |
| M0 | Clickable mockup in `mockup/`: a style chooser, then 16 frames in Classic and Japanese, light and dark | ✅ |
| M1 | `ChessArena.sol` and tests, deployed on X Layer testnet | ⏳ |
| M2 | Live play: lobby, WebSocket game, clocks, signed moves | ⏳ |
| M3 | Settlement end to end, match replay and verify page | ⏳ |
| M4 | Polish, demo video, submission | ⏳ |
