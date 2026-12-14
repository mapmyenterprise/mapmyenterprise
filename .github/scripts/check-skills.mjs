// Checks the Agent Skills and Claude Code plugin manifests without dependencies.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const errors = [];
const expected = ['mapmyenterprise', 'mme-init', 'mme-research', 'mme-identity', 'mme-capabilities',
  'mme-organisation', 'mme-apps', 'mme-information', 'mme-value-streams', 'mme-review'];

function frontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return null;
  const fields = {};
  let key = null;
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (kv) { key = kv[1]; fields[key] = kv[2].replace(/^["']|["']$/g, ''); }
    else if (key && /^\s+\S/.test(line)) fields[key] += ' ' + line.trim();
  }
  return fields;
}

const skillsDir = join(root, 'skills');
const found = readdirSync(skillsDir).filter((d) => statSync(join(skillsDir, d)).isDirectory());
for (const name of expected) if (!found.includes(name)) errors.push(`missing skill folder skills/${name}`);
for (const dir of found) {
  const file = join(skillsDir, dir, 'SKILL.md');
  if (!existsSync(file)) { errors.push(`skills/${dir}: SKILL.md missing`); continue; }
  const text = readFileSync(file, 'utf8');
  const fm = frontmatter(text);
  if (!fm) { errors.push(`skills/${dir}/SKILL.md: no YAML front matter`); continue; }
  if (fm.name !== dir) errors.push(`skills/${dir}/SKILL.md: name "${fm.name}" must equal folder name`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(fm.name ?? '') || (fm.name ?? '').length > 64) errors.push(`skills/${dir}: invalid name`);
  const desc = (fm.description ?? '').replace(/^[>|]-?\s*/, '');
  if (!desc || desc.length > 1024) errors.push(`skills/${dir}: description missing or longer than 1024 characters (${desc.length})`);
  const lines = text.split('\n').length;
  if (lines > 500) errors.push(`skills/${dir}/SKILL.md: ${lines} lines, keep it under 500`);
  console.log(`ok  skills/${dir} (${lines} lines, description ${desc.length} chars)`);
}

const market = JSON.parse(readFileSync(join(root, '.claude-plugin/marketplace.json'), 'utf8'));
const plugin = JSON.parse(readFileSync(join(root, '.claude-plugin/plugin.json'), 'utf8'));
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
if (!market.plugins?.some((p) => p.name === plugin.name)) errors.push('marketplace.json does not list the plugin');
if (plugin.version !== pkg.version) errors.push(`plugin.json version ${plugin.version} != package.json version ${pkg.version}`);
if (!existsSync(join(root, 'dist/mapmyenterprise.mjs'))) errors.push('dist/mapmyenterprise.mjs missing (the plugin starts the MCP server from it)');

if (errors.length) { for (const e of errors) console.error(`::error::${e}`); process.exit(1); }
console.log('skills and plugin manifests OK');
