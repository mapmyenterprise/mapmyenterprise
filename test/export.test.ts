import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FIXTURE_CATALOGS, buildSampleModel } from './helpers.ts';

process.env.MME_CATALOGS_DIR = FIXTURE_CATALOGS;
const { loadModel } = await import('../src/core/model.ts');
const { exportModel, buildContextPack } = await import('../src/export/index.ts');

function hasXmllint(): boolean {
  try {
    execFileSync('xmllint', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

test('context pack follows spec §11.1', async () => {
  const dir = await buildSampleModel();
  const pack = buildContextPack(loadModel(dir));
  assert.equal(pack.mme, '0.1');
  assert.match(pack.generator, /^mapmyenterprise /);
  assert.equal(pack.model.organisation.name, 'Test Wholesale AG');
  const cap = pack.elements.find((e) => e.id === 'cap-order-management')!;
  assert.equal(cap.level, 2);
  assert.equal(cap.parent, 'cap-sales');
  assert.equal(cap.assessment!.importance, 5);
  assert.equal(cap.status, 'confirmed');
  const app = pack.elements.find((e) => e.id === 'app-webshop')!;
  assert.equal(app.fields.vendor, 'Shopware');
  const rel = pack.relations.find((r) => r.source === 'app-erp' && r.type === 'accesses')!;
  assert.equal(rel.mode, 'master');
  assert.equal(pack.relations.find((r) => r.type === 'supports')!.mode, null);
  assert.ok(typeof pack.coverage.overall === 'number');
  assert.ok(Array.isArray(pack.gaps));
});

test('export all formats', async () => {
  const dir = await buildSampleModel();
  const res = exportModel(loadModel(dir), ['all']);
  const expected = ['report.md', 'context/enterprise-context.md', 'context/enterprise-context.json', 'archimate/model.xml', 'csv/elements.csv', 'csv/relations.csv', 'mermaid/capability-map.mmd', 'mermaid/overview.mmd', 'viewer/index.html'];
  for (const f of expected) assert.ok(existsSync(join(dir, 'exports', f)), `missing ${f}`);
  assert.equal(res.files.length, expected.length);

  const md = readFileSync(join(dir, 'exports/report.md'), 'utf8');
  assert.match(md, /## Capability map/);
  assert.match(md, /## Gaps/);

  const ctx = readFileSync(join(dir, 'exports/context/enterprise-context.md'), 'utf8');
  assert.match(ctx, /# Enterprise context: Test Wholesale AG/);
  assert.match(ctx, /master system: ERP/);

  const xml = readFileSync(join(dir, 'exports/archimate/model.xml'), 'utf8');
  assert.match(xml, /xsi:type="Capability"/);
  assert.match(xml, /xsi:type="Composition"/);
  assert.match(xml, /xsi:type="Association"/);
  assert.match(xml, /<view identifier="id-view-capability-map"/);
  if (hasXmllint()) execFileSync('xmllint', ['--noout', join(dir, 'exports/archimate/model.xml')]);

  const csv = readFileSync(join(dir, 'exports/csv/elements.csv'), 'utf8');
  assert.ok(csv.startsWith('﻿id,type,name'));
  assert.equal(csv.trim().split('\r\n').length, 17);

  const mmd = readFileSync(join(dir, 'exports/mermaid/capability-map.mmd'), 'utf8');
  assert.match(mmd, /subgraph cap_sales\["Sales"\]/);

  const html = readFileSync(join(dir, 'exports/viewer/index.html'), 'utf8');
  assert.match(html, /<!doctype html>/i);
  assert.ok(html.includes('Test Wholesale AG'));
  assert.ok(!/<script[^>]+src=["']https?:/i.test(html), 'viewer must not load external scripts');
});

test('export rejects unknown formats', async () => {
  const dir = await buildSampleModel();
  assert.throws(() => exportModel(loadModel(dir), ['pdf']), /Unknown export format/);
});
