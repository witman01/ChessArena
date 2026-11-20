// A tiny circuit compiler: build logic from NAND gates and emit a TAP-02 netlist.
// Signals are integers (TAP-02 numbering: 0 = constant 0, 1 = constant 1, 2.. = inputs,
// then one signal per gate). Gates are hashed, so identical sub-expressions are built once,
// constants fold away, and gates that do not reach an output are dropped before encoding.
import { NAND, encode } from './netlist.mjs';

export class Circuit {
  constructor(nIn) {
    this.nIn = nIn;
    this.gates = []; // [a, b]
    this.memo = new Map();
  }
  get ZERO() { return 0; }
  get ONE() { return 1; }
  input(i) { if (i < 0 || i >= this.nIn) throw new Error('input out of range'); return 2 + i; }
  inputs(from, n) { return Array.from({ length: n }, (_, k) => this.input(from + k)); }

  nand(a, b) {
    if (a === 0 || b === 0) return 1;
    if (a === 1 && b === 1) return 0;
    if (a > b) [a, b] = [b, a];
    if (a === 1) return this.not(b);
    const key = a * 16777216 + b;
    const hit = this.memo.get(key);
    if (hit !== undefined) return hit;
    // NAND(x, NOT x) = 1
    const na = this.notOf?.get(a);
    if (na === b) return 1;
    const s = 2 + this.nIn + this.gates.length;
    this.gates.push([a, b]);
    this.memo.set(key, s);
    return s;
  }
  not(a) {
    if (a === 0) return 1;
    if (a === 1) return 0;
    this.notOf ||= new Map();
    if (this.notOf.has(a)) return this.notOf.get(a);
    // NOT(NOT x) = x
    if (this.notSrc?.has(a)) return this.notSrc.get(a);
    const key = a * 16777216 + a;
    let s = this.memo.get(key);
    if (s === undefined) { s = 2 + this.nIn + this.gates.length; this.gates.push([a, a]); this.memo.set(key, s); }
    this.notOf.set(a, s);
    (this.notSrc ||= new Map()).set(s, a);
    return s;
  }
  and(a, b) { return this.not(this.nand(a, b)); }
  or(a, b) { return this.nand(this.not(a), this.not(b)); }
  xor(a, b) { const n = this.nand(a, b); return this.nand(this.nand(a, n), this.nand(b, n)); }
  xnor(a, b) { return this.not(this.xor(a, b)); }
  /** s ? b : a */
  mux(s, a, b) {
    if (a === b) return a;
    if (s === 0) return a;
    if (s === 1) return b;
    return this.nand(this.nand(a, this.not(s)), this.nand(b, s));
  }
  andAll(xs) { xs = xs.filter((x) => x !== 1); if (xs.includes(0)) return 0; if (!xs.length) return 1; while (xs.length > 1) { const n = []; for (let i = 0; i < xs.length; i += 2) n.push(i + 1 < xs.length ? this.and(xs[i], xs[i + 1]) : xs[i]); xs = n; } return xs[0]; }
  orAll(xs) { xs = xs.filter((x) => x !== 0); if (xs.includes(1)) return 1; if (!xs.length) return 0; while (xs.length > 1) { const n = []; for (let i = 0; i < xs.length; i += 2) n.push(i + 1 < xs.length ? this.or(xs[i], xs[i + 1]) : xs[i]); xs = n; } return xs[0]; }

  // ---- multi-bit helpers (arrays of signals, least significant bit first) ----
  const(v, n) { return Array.from({ length: n }, (_, i) => ((v >> i) & 1 ? 1 : 0)); }
  eqConst(bits, v) { return this.andAll(bits.map((b, i) => ((v >> i) & 1 ? b : this.not(b)))); }
  eq(a, b) { return this.andAll(a.map((x, i) => this.xnor(x, b[i]))); }
  isZero(bits) { return this.not(this.orAll(bits)); }
  muxN(s, a, b) { return a.map((x, i) => this.mux(s, x, b[i])); }
  /** a + b (+ cin), same width, carry dropped */
  add(a, b, cin = 0) {
    const out = [];
    let c = cin;
    for (let i = 0; i < a.length; i++) {
      const x = this.xor(a[i], b[i]);
      out.push(this.xor(x, c));
      c = this.or(this.and(a[i], b[i]), this.and(x, c));
    }
    return out;
  }
  neg(a) { return this.add(a.map((x) => this.not(x)), this.const(0, a.length), 1); }
  /** table[i] selected by index bits (a binary multiplexer tree). table: array of signals, length 2^k */
  select(table, idx) {
    let layer = table.slice();
    for (const s of idx) {
      const n = [];
      for (let i = 0; i < layer.length; i += 2) n.push(this.mux(s, layer[i], layer[i + 1]));
      layer = n;
    }
    return layer[0];
  }

  /** Emit the netlist with `outs` as the last outputs, dropping gates that do not reach them. */
  build(outs) {
    // 1. Outputs must be the last nOut signals: append one buffer per output (NOT of a NOT).
    const nots = outs.map((o) => this.not(o));
    const base = 2 + this.nIn;
    const all = this.gates.slice();
    const finals = nots.map((n) => { all.push([n, n]); return base + all.length - 1; });
    // 2. Keep only gates reachable from the outputs.
    const live = new Uint8Array(all.length);
    const stack = finals.slice();
    while (stack.length) {
      const s = stack.pop();
      if (s < base) continue;
      const g = s - base;
      if (live[g]) continue;
      live[g] = 1;
      stack.push(all[g][0], all[g][1]);
    }
    // 3. Renumber: kept gates in order, outputs last.
    const finalSet = new Set(finals.map((f) => f - base));
    const map = new Map();
    let next = base;
    const els = [];
    for (let g = 0; g < all.length; g++) {
      if (!live[g] || finalSet.has(g)) continue;
      map.set(base + g, next++);
      els.push(g);
    }
    for (const f of finals) { map.set(f, next++); els.push(f - base); }
    const m = (s) => (s < base ? s : map.get(s));
    const records = els.map((g) => ({ op: NAND, ins: [m(all[g][0]), m(all[g][1])] }));
    return { bytes: encode(records), nIn: this.nIn, nOut: outs.length, gates: records.length };
  }
}
