// Tests the MoveCheck circuit against an independent reference, which is itself checked
// against chess.js. For each test position, every one of the 4,096 (from, to) pairs is run
// through the circuit, and all five outputs must match the reference exactly.
import { Chess } from 'chess.js';
import { buildMoveCheck, encodeInputs, squareName, OUTPUTS } from './movecheck.mjs';
import { load, evalNand } from './netlist.mjs';

const games = +(process.argv[2] || 60);
const t0 = Date.now();
const built = buildMoveCheck();
const circ = load(built.bytes, built.nIn, built.nOut);
console.log(`MoveCheck: ${built.gates} NAND gates, ${built.bytes.length} bytes, ${built.nIn} inputs, ${built.nOut} outputs (well-formed per TAP-02)`);

// ---------- reference: pseudo-legal moves straight from the rules ----------
const sqi = (s) => (s.charCodeAt(0) - 97) + 8 * (+s[1] - 1);
function parse(fen) {
  const [pl, turn, castling, ep] = fen.split(' ');
  const b = new Array(64).fill(null);
  pl.split('/').forEach((row, r) => { let f = 0; for (const ch of row) { if (/\d/.test(ch)) f += +ch; else b[(7 - r) * 8 + f++] = { t: ch.toLowerCase(), c: ch === ch.toLowerCase() ? 'b' : 'w' }; } });
  return { b, turn, castling, ep: ep === '-' ? null : sqi(ep) };
}
function refPseudo(fen) {
  const { b, turn, castling, ep } = parse(fen);
  const out = new Map(); // "from-to" -> {capture, promotion, castle, enPassant}
  const add = (f, t, flags = {}) => out.set(f + '-' + t, { capture: !!flags.capture, promotion: !!flags.promotion, castle: !!flags.castle, enPassant: !!flags.enPassant });
  const on = (x, y) => x >= 0 && x < 8 && y >= 0 && y < 8;
  for (let f = 0; f < 64; f++) {
    const p = b[f]; if (!p || p.c !== turn) continue;
    const x = f & 7, y = f >> 3;
    const tryTo = (tx, ty) => { const t = ty * 8 + tx; const q = b[t]; if (q && q.c === turn) return false; add(f, t, { capture: !!q }); return !q; };
    if (p.t === 'n') for (const [ax, ay] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) { if (on(x + ax, y + ay)) tryTo(x + ax, y + ay); }
    if (p.t === 'k') for (let ax = -1; ax <= 1; ax++) for (let ay = -1; ay <= 1; ay++) if ((ax || ay) && on(x + ax, y + ay)) tryTo(x + ax, y + ay);
    const dirs = [];
    if (p.t === 'r' || p.t === 'q') dirs.push([1, 0], [-1, 0], [0, 1], [0, -1]);
    if (p.t === 'b' || p.t === 'q') dirs.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
    for (const [ax, ay] of dirs) { let tx = x + ax, ty = y + ay; while (on(tx, ty) && tryTo(tx, ty)) { tx += ax; ty += ay; } }
    if (p.t === 'p') {
      const d = turn === 'w' ? 1 : -1, last = turn === 'w' ? 7 : 0, start = turn === 'w' ? 1 : 6;
      const one = (y + d) * 8 + x;
      if (on(x, y + d) && !b[one]) {
        add(f, one, { promotion: y + d === last });
        const two = (y + 2 * d) * 8 + x;
        if (y === start && !b[two]) add(f, two);
      }
      for (const ax of [-1, 1]) {
        if (!on(x + ax, y + d)) continue;
        const t = (y + d) * 8 + x + ax, q = b[t];
        if (q && q.c !== turn) add(f, t, { capture: true, promotion: y + d === last });
        else if (!q && ep === t) add(f, t, { capture: true, enPassant: true });
      }
    }
    if (p.t === 'k') {
      const r = turn === 'w' ? 0 : 56, R = turn === 'w' ? 'K' : 'k', Q = turn === 'w' ? 'Q' : 'q';
      const rook = (i) => b[i] && b[i].t === 'r' && b[i].c === turn;
      if (f === r + 4 && castling.includes(R) && !b[r + 5] && !b[r + 6] && rook(r + 7)) add(f, r + 6, { castle: true });
      if (f === r + 4 && castling.includes(Q) && !b[r + 1] && !b[r + 2] && !b[r + 3] && rook(r + 0)) add(f, r + 2, { castle: true });
    }
  }
  return out;
}

// ---------- check the reference against chess.js (king safety applied on top) ----------
function kingSafe(fen, key, flags) {
  const g = new Chess(fen), turn = g.turn(), opp = turn === 'w' ? 'b' : 'w';
  const [f, t] = key.split('-').map(Number);
  const F = squareName(f), T = squareName(t);
  if (flags.castle) {
    const pass = squareName((f + t) / 2);
    if (g.isAttacked(F, opp) || g.isAttacked(pass, opp)) return false;
  }
  const p = g.remove(F);
  if (flags.enPassant) g.remove(squareName(t + (turn === 'w' ? -8 : 8)));
  g.remove(T);
  g.put(flags.promotion ? { type: 'q', color: turn } : p, T);
  if (flags.castle) { const r = turn === 'w' ? 0 : 56; const [rf, rt] = t > f ? [r + 7, r + 5] : [r, r + 3]; const rk = g.remove(squareName(rf)); g.put(rk, squareName(rt)); }
  const king = g.board().flat().find((s) => s && s.type === 'k' && s.color === turn);
  return !g.isAttacked(king.square, opp);
}

const rng = (() => { let s = 1234567; return () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff); })();
const positions = [
  'r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R w KQkq - 4 9',        // all four castles open
  'r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1',
  'r3k2r/8/8/8/8/8/8/R3K2R w - - 0 1',                                              // no rights left
  'rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3',                  // en passant on f6
  'rnbqkbnr/pppp1ppp/8/8/3PpP2/8/PPP1P1PP/RNBQKBNR b KQkq d3 0 3',
  '8/P1P5/8/8/8/8/1p1p4/4K2k w - - 0 1',                                            // promotions
  '8/P1P5/8/8/8/8/1p1p4/4K2k b - - 0 1',
  '4k3/8/8/3q4/8/8/8/3QK3 w - - 0 1',
  'r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4',             // checkmated side to move
];
for (let g = 0; g < games; g++) {
  const ch = new Chess();
  const plies = 20 + Math.floor(rng() * 100);
  for (let k = 0; k < plies && !ch.isGameOver(); k++) {
    const ms = ch.moves({ verbose: true });
    ch.move(ms[Math.floor(rng() * ms.length)]);
    if (k % 7 === 3) positions.push(ch.fen());
  }
  positions.push(ch.fen());
}

let refBad = 0, circBad = 0, pairs = 0, legalMoves = 0;
const firstFail = [];
for (const fen of positions) {
  const ref = refPseudo(fen);
  // 1. reference + king safety == chess.js legal moves
  const legal = new Set(new Chess(fen).moves({ verbose: true }).map((m) => sqi(m.from) + '-' + sqi(m.to)));
  const mine = new Set([...ref].filter(([k, fl]) => kingSafe(fen, k, fl)).map(([k]) => k));
  legalMoves += legal.size;
  if (legal.size !== mine.size || [...legal].some((k) => !mine.has(k))) { refBad++; if (firstFail.length < 3) firstFail.push('reference vs chess.js: ' + fen); }
  // 2. circuit == reference on every (from, to)
  for (let f = 0; f < 64; f++) {
    for (let t = 0; t < 64; t++) {
      pairs++;
      const out = evalNand(circ, encodeInputs(fen, f, t));
      const r = ref.get(f + '-' + t);
      const want = r ? [1, +r.capture, +r.promotion, +r.castle, +r.enPassant] : [0, 0, 0, 0, 0];
      for (let o = 0; o < 5; o++) if (out[o] !== want[o]) {
        circBad++;
        if (firstFail.length < 8) firstFail.push(`circuit ${OUTPUTS[o]} wrong for ${squareName(f)}${squareName(t)} (got ${out[o]}, want ${want[o]}) in ${fen}`);
        break;
      }
    }
  }
}
console.log(`positions: ${positions.length}, legal moves cross-checked with chess.js: ${legalMoves}`);
console.log(`reference vs chess.js: ${positions.length - refBad}/${positions.length} positions identical`);
console.log(`circuit vs reference: ${pairs - circBad}/${pairs} (from, to) pairs identical on all 5 outputs`);
firstFail.forEach((x) => console.log('  ✗ ' + x));
console.log(`done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
process.exit(refBad || circBad ? 1 : 0);
