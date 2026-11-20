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

To play yourself, open two tabs, two browsers, or a private window. Each tab is its own player. Create a match in one, then open the invite link in the other.

`npm test` plays scripted games between two simulated players and checks the referee. Stakes and deposits are still simulated; X Layer and TapeOut come next.

See `DESIGN.md` for the plan, the hackathon rules and how Chess Arena uses TapeOut.

Built by witman.
