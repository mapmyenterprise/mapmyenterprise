// Development helper: render a context pack to an HTML file.
// Usage: node src/viewer/preview.ts [pack.json] [out.html]
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderViewerHtml, type ViewerPack } from './render.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const packPath = process.argv[2] ?? here + 'fixtures/pack.json';
const outPath = process.argv[3] ?? '/tmp/claude-1000/s/495000617663/scratchpad/viewer-preview.html';

const pack = JSON.parse(readFileSync(packPath, 'utf8')) as ViewerPack;
const html = renderViewerHtml(pack);
writeFileSync(outPath, html, 'utf8');
console.log('Wrote ' + outPath + ' (' + Math.round(Buffer.byteLength(html) / 1024) + ' KiB)');
