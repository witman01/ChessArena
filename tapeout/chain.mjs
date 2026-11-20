// Read-only access to TapeOut on X Layer mainnet (chain 196) over JSON-RPC.
// Contract addresses from TAP-02 "Deployments" (Base and X Layer section, as listed by TAP-10).
import { keccak_256 } from './keccak.mjs';
import { hexToBytes, bytesToHex } from './netlist.mjs';

export const XLAYER = {
  chainId: 196,
  rpc: process.env.XLAYER_RPC || 'https://xlayer.drpc.org',
  factory: '0x1f09DAeFA827f02CBb40967cc91b259763760761',
  beacon: '0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C',
  implementation: '0x977f217887E085D298Cb3819cDAD5A0ee35F29B2',
};

export const selector = (sig) => bytesToHex(keccak_256(new TextEncoder().encode(sig)).slice(0, 4));
const word = (n) => BigInt(n).toString(16).padStart(64, '0');
const strip = (h) => h.replace(/^0x/, '');

/** ABI-encode (uint256..., bytes...) in the order given: [{t:'uint',v}, {t:'bytes',v:Uint8Array}] */
export function abiEncode(args) {
  let head = '', tail = '';
  const headSize = args.length * 32;
  for (const a of args) {
    if (a.t === 'uint') head += word(a.v);
    else if (a.t === 'address') head += strip(a.v).toLowerCase().padStart(64, '0');
    else {
      head += word(headSize + tail.length / 2);
      const b = strip(bytesToHex(a.v));
      tail += word(b.length / 2) + b.padEnd(Math.ceil(b.length / 64) * 64, '0');
    }
  }
  return head + tail;
}
export function abiDecodeBytes(hex, index = 0) {
  const h = strip(hex);
  const off = parseInt(h.substr(index * 64, 64), 16) * 2;
  const len = parseInt(h.substr(off, 64), 16);
  return hexToBytes(h.substr(off + 64, len * 2));
}
export const abiWord = (hex, i) => BigInt('0x' + strip(hex).substr(i * 64, 64));

let rpcId = 0;
export async function rpc(method, params, url = XLAYER.rpc) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method, params }) });
  const j = await r.json();
  if (j.error) { const e = new Error(j.error.message || 'RPC error'); e.data = j.error.data; throw e; }
  return j.result;
}
export const call = (to, data, extra = {}, block = 'latest', overrides) => rpc('eth_call', overrides ? [{ to, data, ...extra }, block, overrides] : [{ to, data, ...extra }, block]);

export async function cpuCount() { return abiWord(await call(XLAYER.factory, selector('cpuCount()')), 0); }
export async function cpuAt(i) { return '0x' + strip(await call(XLAYER.factory, selector('cpuAt(uint256)') + word(i))).slice(24); }
export async function circuitInfo(cpu, id) {
  const r = await call(cpu, selector('circuitInfo(uint256)') + word(id));
  return { nIn: Number(abiWord(r, 0)), nOut: Number(abiWord(r, 1)), nState: Number(abiWord(r, 2)), gateCount: Number(abiWord(r, 3)) };
}
export async function nextId(cpu) { return abiWord(await call(cpu, selector('nextId()')), 0); }
export async function netlistOf(cpu, id) { return abiDecodeBytes(await call(cpu, selector('netlist(uint256)') + word(id))); }
/** Run a combinational circuit on chain (read-only). inputs: packed bytes. */
export async function evalOnChain(cpu, id, inputs) {
  return abiDecodeBytes(await call(cpu, selector('eval(uint256,bytes)') + abiEncode([{ t: 'uint', v: id }, { t: 'bytes', v: inputs }])));
}
