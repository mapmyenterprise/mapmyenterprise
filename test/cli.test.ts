import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FIXTURE_CATALOGS, ROOT, tempDir } from './helpers.ts';
import { mcpLaunch } from '../src/core/paths.ts';

const CLI = join(ROOT, 'src', 'cli', 'index.ts');
const run = (...args: string[]) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', env: { ...process.env, MME_CATALOGS_DIR: FIXTURE_CATALOGS, MME_MODEL_DIR: '' } });

test('CLI: help, version, init, catalog, import, validate, export', () => {
  assert.match(run('--help').stdout, /Commands:/);
  assert.match(run('--version').stdout, /^\d+\.\d+\.\d+/);
  assert.match(run('export', '--help').stdout, /--format/);
  assert.equal(run('nope').status, 2);

  const dir = join(tempDir(), 'map');
  const init = run('init', dir, '--org', 'CLI Test AG', '--occasion', 'baseline', '--catalog', 'base');
  assert.equal(init.status, 0, init.stderr);
  assert.ok(existsSync(join(dir, 'mme.yaml')));
  assert.equal(run('init', dir, '--org', 'Again').status, 1, 'refuses to overwrite');

  const apply = run('catalog', 'apply', 'base', '--model', dir);
  assert.equal(apply.status, 0, apply.stderr);
  assert.match(apply.stdout, /5 capabilities created/);

  const csv = join(dir, '..', 'apps.csv');
  writeFileSync(csv, 'Name,Vendor,Owner\nCRM,Acme,Head of Sales\nERP,SAP,CFO\n');
  const dry = run('import', csv, '--model', dir);
  assert.match(dry.stdout, /2 create/);
  assert.match(dry.stdout, /Dry run/);
  assert.equal(run('import', csv, '--model', dir, '--apply').status, 0);

  const val = run('validate', '--model', dir, '--json');
  assert.equal(val.status, 0, val.stdout);
  assert.equal(JSON.parse(val.stdout).valid, true);

  writeFileSync(join(dir, 'elements', 'application', 'app-crm.yaml'), 'id: app-crm\ntype: application\nname: CRM\nprovenance: { status: proposed, confidence: low, source: x }\nrelations:\n  - { type: supports, target: cap-unknown }\n');
  assert.equal(run('validate', '--model', dir).status, 1, 'exit 1 on errors');

  const exp = run('export', '--model', dir, '--format', 'markdown,csv');
  assert.equal(exp.status, 0, exp.stderr);
  assert.ok(existsSync(join(dir, 'exports', 'report.md')));
  assert.ok(existsSync(join(dir, 'exports', 'csv', 'elements.csv')));

  const st = run('status', '--model', dir, '--json');
  assert.equal(JSON.parse(st.stdout).elements, 7);
});

test('CLI: a relative --out is resolved against the working directory', () => {
  const base = tempDir();
  const dir = join(base, 'map');
  assert.equal(run('init', dir, '--org', 'Out Test GmbH', '--occasion', 'baseline').status, 0);
  const res = spawnSync(process.execPath, [CLI, 'export', '--model', dir, '--format', 'csv', '--out', 'rel-out'], {
    encoding: 'utf8', cwd: base, env: { ...process.env, MME_CATALOGS_DIR: FIXTURE_CATALOGS, MME_MODEL_DIR: '' },
  });
  assert.equal(res.status, 0, res.stderr);
  assert.ok(existsSync(join(base, 'rel-out', 'csv', 'elements.csv')), 'export lands next to the working directory');
  assert.ok(!existsSync(join(dir, 'rel-out')), 'not inside the model folder');
});

test('setup: a local copy configures node with its bundle, an installed package npx', () => {
  const res = spawnSync(process.execPath, [CLI, 'setup', '--agent', 'all', '--dry-run'], { encoding: 'utf8', cwd: tempDir() });
  assert.equal(res.status, 0, res.stderr);
  const bundle = join(ROOT, 'dist', 'mapmyenterprise.mjs');
  assert.match(res.stdout, /Running from a local copy/);
  assert.ok(res.stdout.includes(`mapmyenterprise -- node ${bundle} mcp`), 'claude mcp add line uses node and the bundle');
  assert.ok(res.stdout.includes(`command = "node"`), 'codex uses node');
  assert.ok(!/npx -y mapmyenterprise mcp|"npx"/.test(res.stdout), 'no npx in the MCP configuration');

  assert.deepEqual(mcpLaunch('/usr/lib/node_modules/mapmyenterprise'), { command: 'npx', args: ['-y', 'mapmyenterprise', 'mcp'], local: false });
  assert.deepEqual(mcpLaunch('C:\\Users\\x\\AppData\\npm-cache\\_npx\\abc\\node_modules\\mapmyenterprise').command, 'npx');
  assert.deepEqual(mcpLaunch('/opt/mme'), { command: 'node', args: [join('/opt/mme', 'dist', 'mapmyenterprise.mjs'), 'mcp'], local: true });
});
