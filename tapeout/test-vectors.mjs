// Checks netlist.mjs against TapeOut's official TAP-02 test vectors (vendor/vectors.json).
import fs from 'node:fs';
import { load, beat, pack, unpack, bytesToHex, decode, encode, hexToBytes } from './netlist.mjs';

const v = JSON.parse(fs.readFileSync(new URL('./vendor/vectors.json', import.meta.url)));
let pass = 0, fail = 0;
const ok = (c, n) => { c ? pass++ : (fail++, console.log('  ✗ ' + n)); };
const hex = (b) => bytesToHex(b).slice(2);

function resolver(refs) {
  const m = new Map();
  for (const r of refs || []) m.set(r.cpu.toLowerCase() + ':' + r.id, load(r.netlist, r.nIn, r.nOut, null));
  return (cpu, cid) => m.get(cpu.toLowerCase() + ':' + cid) || null;
}

for (const t of v.valid) {
  const c = load(t.netlist, t.nIn, t.nOut, resolver(t.refs));
  ok(c.nState === t.nState, `${t.name}: nState`);
  ok(hex(encode(decode(hexToBytes(t.netlist), t.nIn))) === t.netlist.slice(2), `${t.name}: re-encodes to the same bytes`);
  for (const row of t.truthTable || []) {
    const [, out] = beat(c, [], unpack(row.inputs, t.nIn));
    ok(hex(pack(out)) === row.outputs, `${t.name}: inputs ${row.inputs}`);
  }
  for (const row of t.beats || []) {
    const [ns, out] = beat(c, unpack(row.state, c.nState), unpack(row.inputs, t.nIn));
    ok(hex(pack(out)) === row.outputs && hex(pack(ns)) === row.newState, `${t.name}: beat ${row.state}/${row.inputs}`);
  }
}
for (const t of v.illFormed) {
  let reason = null;
  try { load(t.netlist, t.nIn, t.nOut, resolver(t.refs)); } catch (e) { reason = e.message; }
  ok(reason === t.reason, `${t.name}: rejected with "${t.reason}" (got "${reason}")`);
}
const nand = load('0x00000002000003', 2, 1);
for (const cse of v.packingEdgeCases.cases) {
  const [, out] = beat(nand, [], unpack(cse.inputs, 2));
  ok(hex(pack(out)) === cse.outputs, `packing: ${cse.case}`);
}
console.log(`TAP-02 vectors: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
