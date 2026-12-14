// Bundle the CLI + MCP server into one self-contained ESM file: dist/mapmyenterprise.mjs
import { build } from 'esbuild';
import { chmodSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const outfile = join(root, 'dist', 'mapmyenterprise.mjs');

await build({
  entryPoints: [join(root, 'src', 'cli', 'index.ts')],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  legalComments: 'none',
  minify: true,
  keepNames: true,
  sourcemap: false,
  logLevel: 'warning',
  banner: {
    js: [
      '#!/usr/bin/env node',
      `// mapmyenterprise ${pkg.version} – bundled build. Source: https://github.com/mapmyenterprise/mapmyenterprise (Apache-2.0)`,
      "import { createRequire as __mmeCreateRequire } from 'node:module';",
      'const require = __mmeCreateRequire(import.meta.url);',
    ].join('\n'),
  },
});
// esbuild keeps the source shebang; make sure there is only one
const text = readFileSync(outfile, 'utf8');
const fixed = text.replace(/^(#!.*\n)((?:.*\n){0,6}?)#!.*\n/, '$1$2');
if (fixed !== text) (await import('node:fs')).writeFileSync(outfile, fixed);
chmodSync(outfile, 0o755);
console.log(`built ${outfile} (${(statSync(outfile).size / 1024).toFixed(0)} KiB)`);
