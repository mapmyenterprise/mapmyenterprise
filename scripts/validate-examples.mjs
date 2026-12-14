// Validate every folder in examples/ that contains an mme.yaml. Exit 1 on errors.
import { readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const examples = join(root, 'examples');
const cli = existsSync(join(root, 'dist', 'mapmyenterprise.mjs')) ? join(root, 'dist', 'mapmyenterprise.mjs') : join(root, 'src', 'cli', 'index.ts');
let failed = 0;
let count = 0;
if (existsSync(examples)) {
  for (const d of readdirSync(examples, { withFileTypes: true })) {
    if (!d.isDirectory() || !existsSync(join(examples, d.name, 'mme.yaml'))) continue;
    count++;
    const r = spawnSync(process.execPath, [cli, 'validate', '--model', join(examples, d.name)], { encoding: 'utf8' });
    const summary = (r.stdout.trim().split('\n').pop() ?? '').trim();
    console.log(`${r.status === 0 ? 'ok  ' : 'FAIL'} examples/${d.name}: ${summary}`);
    if (r.status !== 0) {
      failed++;
      console.log(r.stdout);
      console.error(r.stderr);
    }
  }
}
console.log(`${count} example model(s) checked, ${failed} failed`);
process.exit(failed ? 1 : 0);
