// Compares our TAP-02 evaluator with TapeOut's evaluator on X Layer mainnet.
// Reads real circuits, runs random inputs through both, and checks bit-for-bit agreement.
import { cpuCount, cpuAt, nextId, circuitInfo, netlistOf, evalOnChain } from './chain.mjs';
import { load, beat, pack, unpack, bytesToHex } from './netlist.mjs';

const want = +(process.argv[2] || 8), tries = 6;
const cache = new Map();
async function resolveChain(cpu, id) {
  const k = cpu.toLowerCase() + ':' + id;
  if (cache.has(k)) return cache.get(k);
  const info = await circuitInfo(cpu, id);
  const nl = await netlistOf(cpu, id);
  const c = await loadAsync(nl, info.nIn, info.nOut);
  cache.set(k, c);
  return c;
}
/** load() needs synchronous REF resolution, so prefetch every REF target first. */
async function loadAsync(bytes, nIn, nOut) {
  const { decode, REF } = await import('./netlist.mjs');
  for (const e of decode(bytes, nIn)) if (e.op === REF) await resolveChain(e.cpu, e.cid);
  return load(bytes, nIn, nOut, (cpu, cid) => cache.get(cpu.toLowerCase() + ':' + cid) || null);
}

const n = Number(await cpuCount());
let checked = 0, agree = 0, circuits = 0;
for (let i = 0; i < n && circuits < want; i += Math.max(1, Math.floor(n / 40))) {
  const cpu = await cpuAt(i);
  const last = Number(await nextId(cpu)) - 1;
  for (let id = last; id >= 1 && id > last - 3 && circuits < want; id--) {
    let info;
    try { info = await circuitInfo(cpu, id); } catch { continue; }
    if (info.nState !== 0 || info.nIn > 64 || info.gateCount > 20000) continue;
    const c = await loadAsync(await netlistOf(cpu, id), info.nIn, info.nOut);
    circuits++;
    let ok = 0;
    for (let t = 0; t < tries; t++) {
      const bits = Array.from({ length: info.nIn }, () => (Math.random() < 0.5 ? 1 : 0));
      const mine = pack(beat(c, [], bits)[1]);
      const chain = await evalOnChain(cpu, id, pack(bits));
      checked++;
      if (bytesToHex(mine) === bytesToHex(chain)) { ok++; agree++; }
    }
    console.log(`  ${cpu} #${id}: ${info.nIn} in, ${info.nOut} out, ${info.gateCount} gates — ${ok}/${tries} identical`);
  }
}
console.log(`X Layer mainnet: ${agree}/${checked} evaluations identical across ${circuits} circuits`);
process.exit(agree === checked && checked > 0 ? 0 : 1);
