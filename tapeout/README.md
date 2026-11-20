# TapeOut: the MoveCheck circuit

Chess Arena checks every move with **MoveCheck**, a TapeOut circuit (TAP-02 netlist of NAND gates) that runs on X Layer.

| File | What it is |
| --- | --- |
| `netlist.mjs` | TAP-02 decoder, encoder, well-formedness checks and one-beat evaluator (a port of TapeOut's reference implementation) |
| `compiler.mjs` | Builds logic out of NAND gates and emits a TAP-02 netlist (structural hashing, constant folding, dead-gate removal) |
| `movecheck.mjs` | The MoveCheck circuit: 277 inputs (board, side, from, to, castling, en passant), 5 outputs (ok, capture, promotion, castle, en passant), **4,130 gates** |
| `chain.mjs` | Read-only access to TapeOut on X Layer mainnet (factory, processors, `circuitInfo`, `netlist`, `eval`) |
| `test-vectors.mjs` | Checks our evaluator against TapeOut's official TAP-02 vectors |
| `verify-xlayer.mjs` | Checks our evaluator against real circuits on X Layer mainnet |
| `test-movecheck.mjs` | Checks MoveCheck on every (from, to) pair of many positions against a reference that is itself checked against chess.js |
| `dryrun-tapeout.mjs` | Asks TapeOut's X Layer contract whether it accepts MoveCheck (simulated, no transaction) |
| `tapeout.mjs` | Tapes MoveCheck out for real (`TAPEOUT_KEY=… node tapeout/tapeout.mjs --send`) and proves it on chain |
| `fork-eval.mjs` | Tapes out and evaluates on a local fork node (see "Known issue") |
| `vendor/` | TAP-02 reference implementation and test vectors (MIT / CC0, from TapeOutProtocol/TAPs) |

## Results (2026-11-20)

- **TapeOut's own vectors:** 301 of 301 pass, including mainnet circuit #3151.
- **X Layer mainnet:** 60 of 60 random evaluations identical to TapeOut's `eval`, across 10 real circuits of up to 1,204 gates.
- **MoveCheck correctness:** across 1,583 positions, 6,483,968 of 6,483,968 (from, to) pairs are identical on all 5 outputs. The reference matches chess.js on all 49,329 legal moves.
- **Accepted by TapeOut on X Layer:** a simulated `tapeout` passes every TAP-02 check and stops only at the transistor burn: "holds 0, needs 4130". A broken netlist is refused with "NAND: future signal".
- **Taped out on a fork of X Layer mainnet:** became circuit #106; 12.07M gas; 4,130 transistors burned; the stored netlist is byte-identical.
- **Cost of checking one move on chain:** about 9.6M gas, roughly 0.0002 OKB at 0.021 gwei. It is free as a read-only call.

## What MoveCheck decides

A move is **ok** when every one of these holds:
- the piece belongs to the side to move;
- its movement pattern fits;
- sliding pieces have a clear path;
- it doesn't land on its own piece;
- the pawn, en passant, promotion and castling rules hold.

Two checks are not part of the circuit: leaving your own king in check, and castling out of or through check. The referee (chess.js) adds those. The circuit's outputs also say whether the move is a capture, a promotion, a castle or en passant.

Input layout (LSB first, TAP-02 packing):
- **Board** (bits 0–255): square *i* (a1 = 0 … h8 = 63) is bits 4*i*…4*i*+3. Type: 0 empty, 1 P, 2 N, 3 B, 4 R, 5 Q, 6 K. Bit 3 is the colour (1 = black).
- **Side** (bit 256).
- **From** (257–262) and **to** (263–268).
- **Castling** (269–272): K, Q, k, q.
- **En passant** (273–276): bit 273 says it is available; bits 274–276 hold the file.

## To tape out on X Layer mainnet

The wallet needs:
- **4,130 transistor tokens** (ERC-1155 id 0 at `0xbe0eee424c49d44592e4d498740f5b031ef8e26d`);
- **0.0013 OKB** for the fee, plus gas.

Contract addresses:
- **TapeOut factory:** `0x1f09DAeFA827f02CBb40967cc91b259763760761`
- **BEM token:** `0x60e62efa9405d6873c5deabd4e6cc91c25363952`

## Known issue

Hardhat's local EVM crashes (a native segfault) when it evaluates a circuit this large, on Windows. Smaller circuits evaluate fine on the fork, and taping out on the fork works. The real chain is not affected; the final on-chain `eval` check runs as part of `tapeout.mjs --send`.
