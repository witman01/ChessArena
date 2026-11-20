// MoveCheck: a TapeOut circuit that decides whether a chess move obeys the movement rules.
//
// Inputs (277 bits, LSB first, TAP-02 packing):
//   0..255   board: square i (a1 = 0, b1 = 1 … h8 = 63) uses bits 4i..4i+3:
//            bits 0-2 = piece type (0 empty, 1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king),
//            bit 3 = colour (0 white, 1 black)
//   256      side to move (0 white, 1 black)
//   257..262 from square (6 bits)
//   263..268 to square (6 bits)
//   269..272 castling rights: white king side, white queen side, black king side, black queen side
//   273..276 en passant: bit 273 = available, bits 274..276 = file
// Outputs (5 bits): ok, capture, promotion, castle, enPassant.
//
// "ok" means the move is pseudo-legal: the piece belongs to the side to move, its movement
// pattern fits, sliding pieces have a clear path, it does not land on its own piece, and pawn,
// en passant, promotion and castling rules hold. Whether the move leaves your own king in check
// (and castling out of or through check) is not part of this circuit; the referee checks that.
import { Circuit } from './compiler.mjs';

export const LAYOUT = { board: 0, side: 256, from: 257, to: 263, castle: 269, ep: 273, nIn: 277 };
export const OUTPUTS = ['ok', 'capture', 'promotion', 'castle', 'enPassant'];
const TYPE = { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 };

export function buildMoveCheck() {
  const c = new Circuit(LAYOUT.nIn);
  const sq = (i) => c.inputs(LAYOUT.board + 4 * i, 4);
  const side = c.input(LAYOUT.side);
  const from = c.inputs(LAYOUT.from, 6), to = c.inputs(LAYOUT.to, 6);
  const [cWK, cWQ, cBK, cBQ] = c.inputs(LAYOUT.castle, 4);
  const epOn = c.input(LAYOUT.ep), epFile = c.inputs(LAYOUT.ep + 1, 3);

  // Look up the moving piece and the target square with multiplexer trees.
  const piece = [0, 1, 2, 3].map((b) => c.select(Array.from({ length: 64 }, (_, i) => sq(i)[b]), from));
  const target = [0, 1, 2, 3].map((b) => c.select(Array.from({ length: 64 }, (_, i) => sq(i)[b]), to));
  const pType = piece.slice(0, 3), pColor = piece[3];
  const tType = target.slice(0, 3), tColor = target[3];
  const occ = Array.from({ length: 64 }, (_, i) => c.orAll(sq(i).slice(0, 3)));

  const isT = (t) => c.eqConst(pType, t);
  const isP = isT(1), isN = isT(2), isB = isT(3), isR = isT(4), isQ = isT(5), isK = isT(6);
  const mine = c.and(c.not(c.isZero(pType)), c.xnor(pColor, side));
  const tEmpty = c.isZero(tType);
  const tEnemy = c.and(c.not(tEmpty), c.xor(tColor, side));
  const notOwn = c.or(tEmpty, tEnemy);

  // Coordinates and signed differences (4-bit two's complement).
  const fx = from.slice(0, 3), fy = from.slice(3, 6), tx = to.slice(0, 3), ty = to.slice(3, 6);
  const ext = (b) => [...b, 0];
  const dx = c.add(ext(tx), c.neg(ext(fx))), dy = c.add(ext(ty), c.neg(ext(fy)));
  const abs = (d) => c.muxN(d[3], d, c.neg(d));
  const adx = abs(dx), ady = abs(dy);
  const is = (bits, v) => c.eqConst(bits, v);
  const dxZero = c.isZero(dx), dyZero = c.isZero(dy);

  // Movement patterns.
  const knightOk = c.or(c.and(is(adx, 1), is(ady, 2)), c.and(is(adx, 2), is(ady, 1)));
  const kingStep = c.and(c.and(c.not(c.or(adx[1], adx[2])), c.not(c.or(ady[1], ady[2]))), c.not(c.and(dxZero, dyZero)));
  const straight = c.xor(dxZero, dyZero);
  const diagonal = c.and(c.eq(adx, ady), c.not(dxZero));

  // Path: walk from the start square one step at a time; every square before the target must be empty.
  // Step direction per axis: +1, 0 or −1 (as 3-bit increments).
  // The path length is max(|dx|, |dy|); adx >= ady exactly when adx - ady is not negative.
  const maxD = (() => { const diff = c.add(adx, c.neg(ady)); return c.muxN(diff[3], adx, ady); })();
  const greaterThan = (bits, k) => { const diff = c.add(bits, c.neg(c.const(k, 4))); return c.and(c.not(diff[3]), c.not(c.isZero(diff))); };
  const stepOf = (d, zero) => ({ zero, negative: d[3] });
  const sxv = stepOf(dx, dxZero), syv = stepOf(dy, dyZero);
  const move = (coord, s) => { // coord + s (3 bits): s is 0, +1 or −1
    const inc = c.add(coord, c.const(1, 3)), dec = c.add(coord, c.const(7, 3));
    return c.muxN(s.zero, c.muxN(s.negative, inc, dec), coord);
  };
  let cx = fx, cy = fy;
  const clearParts = [];
  for (let k = 1; k <= 6; k++) {
    cx = move(cx, sxv); cy = move(cy, syv);
    const active = greaterThan(maxD, k); // square k lies strictly between from and to
    const occK = c.select(occ, [...cx, ...cy]);
    clearParts.push(c.not(c.and(active, occK)));
  }
  const pathClear = c.andAll(clearParts);
  const slideOk = c.and(pathClear, c.or(
    c.and(c.or(isR, isQ), straight),
    c.and(c.or(isB, isQ), diagonal),
  ));

  // Pawns. Forward is +1 rank for White and −1 for Black.
  const fwd1 = c.muxN(side, c.const(1, 4), c.const(15, 4));
  const fwd2 = c.muxN(side, c.const(2, 4), c.const(14, 4));
  const startRank = c.muxN(side, c.const(1, 3), c.const(6, 3));
  const lastRank = c.muxN(side, c.const(7, 3), c.const(0, 3));
  const epRank = c.muxN(side, c.const(5, 3), c.const(2, 3));
  const push1 = c.andAll([dxZero, c.eq(dy, fwd1), tEmpty]);
  const push2 = c.andAll([dxZero, c.eq(dy, fwd2), tEmpty, c.eq(fy, startRank), pathClear]);
  const diagStep = c.and(is(adx, 1), c.eq(dy, fwd1));
  const enPassant = c.andAll([isP, diagStep, tEmpty, epOn, c.eq(tx, epFile), c.eq(ty, epRank)]);
  const pawnCap = c.and(diagStep, tEnemy);
  const pawnOk = c.and(isP, c.orAll([push1, push2, pawnCap, enPassant]));
  const promotion = c.and(c.and(isP, c.eq(ty, lastRank)), pawnOk);

  // Castling: king on e1/e8 moving two files along its home rank, rook in the corner,
  // the squares between empty, and the matching right still available.
  const rookCode = (black) => [0, 0, 1, black ? 1 : 0]; // type 4, colour
  const holds = (i, code) => c.andAll(sq(i).map((b, k) => (code[k] ? b : c.not(b))));
  const empty = (...is_) => c.andAll(is_.map((i) => c.not(occ[i])));
  const ks = (black) => { const r = black ? 56 : 0; return c.andAll([black ? cBK : cWK, empty(r + 5, r + 6), holds(r + 7, rookCode(black))]); };
  const qs = (black) => { const r = black ? 56 : 0; return c.andAll([black ? cBQ : cWQ, empty(r + 1, r + 2, r + 3), holds(r + 0, rookCode(black))]); };
  const homeE = c.mux(side, c.eqConst(from, 4), c.eqConst(from, 60));
  const kingSide = c.andAll([c.eqConst(dx, 2), dyZero, c.mux(side, ks(false), ks(true))]);
  const queenSide = c.andAll([c.eqConst(dx, 14), dyZero, c.mux(side, qs(false), qs(true))]);
  const castle = c.andAll([isK, homeE, c.or(kingSide, queenSide)]);

  const pieceOk = c.orAll([
    c.and(isN, knightOk),
    c.and(isK, kingStep),
    slideOk,
  ]);
  const ok = c.andAll([mine, c.or(c.and(pieceOk, notOwn), c.or(pawnOk, castle))]);
  const capture = c.and(ok, c.or(tEnemy, enPassant));
  return c.build([ok, capture, c.and(ok, promotion), c.and(ok, castle), c.and(ok, enPassant)]);
}

// ---------------- helpers to feed positions in ----------------
const sqIndex = (s) => (s.charCodeAt(0) - 97) + 8 * (+s[1] - 1);
export const squareName = (i) => 'abcdefgh'[i & 7] + ((i >> 3) + 1);

/** FEN + from + to (square names) -> input bit array of length 277. */
export function encodeInputs(fen, from, to) {
  const bits = new Array(LAYOUT.nIn).fill(0);
  const [placement, turn, castling, ep] = fen.split(' ');
  placement.split('/').forEach((row, r) => {
    let file = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) { file += +ch; continue; }
      const i = (7 - r) * 8 + file++;
      const t = TYPE[ch.toLowerCase()], black = ch === ch.toLowerCase();
      for (let b = 0; b < 3; b++) bits[4 * i + b] = (t >> b) & 1;
      bits[4 * i + 3] = black ? 1 : 0;
    }
  });
  bits[LAYOUT.side] = turn === 'b' ? 1 : 0;
  const f = typeof from === 'number' ? from : sqIndex(from), t = typeof to === 'number' ? to : sqIndex(to);
  for (let b = 0; b < 6; b++) { bits[LAYOUT.from + b] = (f >> b) & 1; bits[LAYOUT.to + b] = (t >> b) & 1; }
  ['K', 'Q', 'k', 'q'].forEach((ch, k) => (bits[LAYOUT.castle + k] = castling.includes(ch) ? 1 : 0));
  if (ep && ep !== '-') { bits[LAYOUT.ep] = 1; const file = ep.charCodeAt(0) - 97; for (let b = 0; b < 3; b++) bits[LAYOUT.ep + 1 + b] = (file >> b) & 1; }
  return bits;
}
