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
cd mockup
python -m http.server 5210
```

Open http://127.0.0.1:5210. Everything onchain in the mockup is simulated.

See `DESIGN.md` for the plan, the hackathon rules and how Chess Arena uses TapeOut.

Built by witman.
