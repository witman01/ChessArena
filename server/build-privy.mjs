// Bundles the Privy SDK into mockup/privy/ so sign-in never depends on a CDN resolving package versions.
// Run with:  npm run build:privy   (commit the result; the host does not build it)
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'mockup');
const out = path.join(app, 'privy');
fs.rmSync(out, { recursive: true, force: true });
const r = await build({
  entryPoints: { privy: path.join(app, 'privy-src.mjs') }, outdir: out, chunkNames: 'c-[hash]',
  bundle: true, splitting: true, format: 'esm', minify: true, target: 'es2022', legalComments: 'none', metafile: true,
  external: ['@solana-program/*', '@solana/*'], // optional, for Solana funding screens this app never opens
  define: { 'process.env.NODE_ENV': '"production"', global: 'globalThis' },
});
const files = Object.values(r.metafile.outputs);
console.log(`mockup/privy: ${files.length} files, ${Math.round(files.reduce((a, f) => a + f.bytes, 0) / 1024)} KB`);
