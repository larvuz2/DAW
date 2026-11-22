// GGS Keys as one file: the page, its styles and its script (with the harmony engine it uses) in a single HTML file
// that can be opened from disk, hosted anywhere, or published as an artifact. The studio serves the same page at
// /keys.html; this is for using it without the studio.
//   node scripts/keys-standalone.mjs [--out client/dist/ggs-keys.html] [--fragment]
//   (--fragment: only what is between the page marks, for a host that wraps a page in its own <html>)
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const i = process.argv.indexOf('--out');
const out = path.resolve(ROOT, i > 0 ? process.argv[i + 1] : 'client/dist/ggs-keys.html');
const result = await build({
  entryPoints: [path.join(ROOT, 'client/src/keys/main.js')], bundle: true, format: 'iife', minify: true, write: false,
  target: ['chrome100', 'safari15', 'firefox100'], legalComments: 'none'
});
const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
let html = readFileSync(path.join(ROOT, 'client/keys.html'), 'utf8')
  .replace('<script type="module" src="/src/keys/main.js"></script>', () => `<script>${js}</script>`);
if (process.argv.includes('--fragment')) html = [...html.matchAll(/<!--page-->\n?([\s\S]*?)<!--\/page-->/g)].map((m) => m[1]).join('');
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`wrote ${path.relative(ROOT, out)} (${(html.length / 1024).toFixed(0)} KB)`);
