// TapeOut circuit netlists (TAP-02): decode, encode, well-formedness, one-beat evaluation,
// and LSB-first bit packing. A line-for-line port of the TAP-02 reference implementation
// (assets/tap-02/reference.py, MIT), so results agree with the on-chain evaluator bit for bit.
export const NAND = 0x00, LATCH = 0x01, REF = 0x02;
const MAX_SIGNALS = 1 << 24, MAX_PINS = 1 << 16, MAX_GATES = 2 ** 32 - 1;

export class IllFormed extends Error {}

const hexToBytes = (h) => { h = h.replace(/^0x/, ''); const b = new Uint8Array(h.length / 2); for (let i = 0; i < b.length; i++) b[i] = parseInt(h.substr(i * 2, 2), 16); return b; };
export const bytesToHex = (b) => '0x' + Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
export { hexToBytes };

export function decode(data, nIn) {
  let p = 0, next = 2 + nIn;
  const els = [];
  const take = (k) => { if (p + k > data.length) throw new IllFormed(`truncated record at byte ${p}`); const b = data.subarray(p, p + k); p += k; return b; };
  const u24 = () => { const b = take(3); return (b[0] << 16) | (b[1] << 8) | b[2]; };
  while (p < data.length) {
    const op = take(1)[0];
    let e;
    if (op === NAND) e = { op, ins: [u24(), u24()], nOut: 1 };
    else if (op === LATCH) e = { op, ins: [u24()], nOut: 1 };
    else if (op === REF) {
      const cpu = bytesToHex(take(20));
      const idb = take(8); let cid = 0n; for (const x of idb) cid = (cid << 8n) | BigInt(x);
      const ni = take(1)[0], no = take(1)[0];
      const ins = []; for (let i = 0; i < ni; i++) ins.push(u24());
      e = { op, ins, cpu, cid, nOut: no };
    } else throw new IllFormed(`unknown opcode 0x${op.toString(16).padStart(2, '0')} at byte ${p - 1}`);
    e.firstOut = next;
    next += e.nOut;
    els.push(e);
  }
  return els;
}

export function encode(els) {
  const out = [];
  const u24 = (s) => out.push((s >> 16) & 255, (s >> 8) & 255, s & 255);
  for (const e of els) {
    out.push(e.op);
    if (e.op === REF) {
      out.push(...hexToBytes(e.cpu));
      let cid = BigInt(e.cid); const idb = []; for (let i = 0; i < 8; i++) { idb.unshift(Number(cid & 255n)); cid >>= 8n; }
      out.push(...idb, e.ins.length, e.nOut);
    }
    e.ins.forEach(u24);
  }
  return Uint8Array.from(out);
}

/** Decode and check well-formedness (TAP-02 §3). resolve(cpu, cid) returns a loaded circuit or null. */
export function load(data, nIn, nOut, resolve = null) {
  if (typeof data === 'string') data = hexToBytes(data);
  const els = decode(data, nIn);
  const nSig = 2 + nIn + els.reduce((a, e) => a + e.nOut, 0);
  if (nSig > MAX_SIGNALS) throw new IllFormed('more than 2^24 signals');
  if (!(nIn >= 0 && nIn <= MAX_PINS && nOut >= 1 && nOut <= MAX_PINS)) throw new IllFormed('nIn/nOut out of range');
  if (nSig - 2 - nIn < nOut) throw new IllFormed('too few signals for outputs');
  const c = { nIn, nOut, elements: els, nSignals: nSig, subs: new Map(), nState: 0, nGates: 0, stateBase: [] };
  for (const e of els) {
    for (const s of e.ins) {
      const limit = e.op === LATCH ? nSig : e.firstOut;
      if (s >= limit) throw new IllFormed(`signal ${s} referenced by element at ${e.firstOut} is not available`);
    }
    c.stateBase.push(c.nState);
    if (e.op === LATCH) c.nState += 1;
    else if (e.op === REF) {
      if (!resolve) throw new IllFormed('REF without a resolver');
      const sub = resolve(e.cpu, e.cid);
      if (!sub) throw new IllFormed('REF target is not a circuit of a registered processor');
      if (sub.nIn !== e.ins.length || sub.nOut !== e.nOut) throw new IllFormed('REF arity does not match the target circuit');
      if (sub.nState > MAX_SIGNALS) throw new IllFormed('REF size');
      c.subs.set(e.cpu.toLowerCase() + ':' + e.cid, sub);
      c.nState += sub.nState;
      c.nGates += sub.nGates;
    }
  }
  c.nGates += els.filter((e) => e.op !== REF).length;
  if (c.nState > MAX_SIGNALS || c.nGates > MAX_GATES) throw new IllFormed('size overflow');
  return c;
}

/** One beat (TAP-02 §4). state and inputs are arrays of 0/1. Returns [newState, outputs]. */
export function beat(c, state, inputs) {
  if (state.length !== c.nState || inputs.length !== c.nIn) throw new Error('state or input length mismatch');
  const a = new Uint8Array(c.nSignals);
  a[1] = 1;
  for (let i = 0; i < inputs.length; i++) a[2 + i] = inputs[i];
  let k = 2 + c.nIn;
  const newState = state.slice();
  const els = c.elements;
  for (let i = 0; i < els.length; i++) {
    const e = els[i];
    if (e.op === NAND) a[k++] = 1 - (a[e.ins[0]] & a[e.ins[1]]);
    else if (e.op === LATCH) a[k++] = state[c.stateBase[i]];
    else {
      const sub = c.subs.get(e.cpu.toLowerCase() + ':' + e.cid), base = c.stateBase[i];
      const [ns, outs] = beat(sub, state.slice(base, base + sub.nState), e.ins.map((s) => a[s]));
      for (let j = 0; j < ns.length; j++) newState[base + j] = ns[j];
      for (const o of outs) a[k++] = o;
    }
  }
  for (let i = 0; i < els.length; i++) if (els[i].op === LATCH) newState[c.stateBase[i]] = a[els[i].ins[0]];
  return [newState, Array.from(a.subarray(c.nSignals - c.nOut))];
}

/** Fast path for combinational circuits with only NAND records (no REF, no LATCH). */
export function evalNand(c, inputs) {
  const a = new Uint8Array(c.nSignals);
  a[1] = 1;
  for (let i = 0; i < inputs.length; i++) a[2 + i] = inputs[i];
  let k = 2 + c.nIn;
  for (const e of c.elements) a[k++] = 1 - (a[e.ins[0]] & a[e.ins[1]]);
  return a.subarray(c.nSignals - c.nOut);
}

export function pack(bits) {
  const out = new Uint8Array((bits.length + 7) >> 3);
  bits.forEach((v, i) => { if (v) out[i >> 3] |= 1 << (i & 7); });
  return out;
}
export function unpack(data, n) {
  if (typeof data === 'string') data = hexToBytes(data);
  const r = [];
  for (let i = 0; i < n; i++) r.push((i >> 3) < data.length ? (data[i >> 3] >> (i & 7)) & 1 : 0);
  return r;
}
