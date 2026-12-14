import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FIXTURE_CATALOGS, ROOT, buildSampleModel, tempDir } from './helpers.ts';

process.env.MME_CATALOGS_DIR = FIXTURE_CATALOGS;

const { loadModel } = await import('../src/core/model.ts');
const { validateModel } = await import('../src/core/validate.ts');
const { validateElementSchema } = await import('../src/core/schema.ts');
const { computeGaps, computeCoverage, computeImpact, nextQuestions, currentPhase, gapCaveats } = await import('../src/core/analysis.ts');
const ops = await import('../src/core/ops.ts');
const { importTable, parseCsv } = await import('../src/core/importer.ts');
const { resolveCatalog, checkCatalogs } = await import('../src/core/catalogs.ts');
const { resolveModelDir } = await import('../src/core/paths.ts');
const { typeFromId, slugify } = await import('../src/core/types.ts');

test('schema accepts a valid element and rejects unknown fields and bad enums', () => {
  const ok = { id: 'cap-x-y', type: 'capability', name: 'X', level: 1, provenance: { status: 'proposed', confidence: 'low', source: 's' } };
  assert.deepEqual(validateElementSchema(ok), []);
  const bad = { ...ok, colour: 'red', assessment: { maturity: 7 } };
  const errs = validateElementSchema(bad);
  assert.ok(errs.some((e) => e.includes('colour')), errs.join('\n'));
  assert.ok(errs.some((e) => e.includes('maturity')), errs.join('\n'));
  const wrongTypeField = { id: 'app-a-b', type: 'application', name: 'A', level: 2, provenance: ok.provenance };
  assert.ok(validateElementSchema(wrongTypeField).some((e) => e.includes('level')));
  const missingLevel = { id: 'cap-a-b', type: 'capability', name: 'A', provenance: ok.provenance };
  assert.ok(validateElementSchema(missingLevel).length > 0);
});

test('helpers: typeFromId and slugify', () => {
  assert.equal(typeFromId('partner-acme'), 'partner');
  assert.equal(typeFromId('proc-billing'), 'process');
  assert.equal(typeFromId('x-y'), undefined);
  assert.equal(slugify('Müller & Söhne GmbH'), 'muller-and-sohne-gmbh');
});

test('sample model is valid and round-trips through YAML', async () => {
  const dir = await buildSampleModel();
  const model = loadModel(dir);
  const res = validateModel(model);
  assert.equal(res.valid, true, JSON.stringify(res.errors, null, 2));
  assert.equal(model.elements.size, 16);
  const yaml = readFileSync(join(dir, 'elements/capability/cap-order-management.yaml'), 'utf8');
  assert.match(yaml, /^id: cap-order-management\ntype: capability\nname: Order Management\n/);
  assert.match(yaml, /level: 2/);
  assert.match(yaml, /status: confirmed/);
  assert.match(yaml, /maturity: 2/);
});

test('validation finds E003, E004, E005, E006, E007, E008, E009 and W001', () => {
  const dir = tempDir();
  const write = (rel: string, text: string) => {
    mkdirSync(join(dir, rel, '..'), { recursive: true });
    writeFileSync(join(dir, rel), text);
  };
  const prov = 'provenance: { status: proposed, confidence: low, source: test }\n';
  write('elements/capability/cap-a.yaml', `id: cap-a\ntype: capability\nname: A\nlevel: 2\n${prov}`); // E008 (level 2 w/o parent)
  write('elements/capability/app-wrong.yaml', `id: app-wrong\ntype: capability\nname: W\nlevel: 1\n${prov}`); // E003
  write('elements/capability/cap-b.yaml', `id: cap-b\ntype: capability\nname: B\nlevel: 1\nparent: goal-x\n${prov}`); // E006 + E008
  write('elements/goal/goal-x.yaml', `id: goal-x\ntype: goal\nname: X\nparent: goal-y\n${prov}relations:\n  - { type: supports, target: cap-a }\n  - { type: contributes_to, target: goal-missing }\n`); // E005, E004
  write('elements/goal/goal-y.yaml', `id: goal-y\ntype: goal\nname: Y\nparent: goal-x\n${prov}`); // E007
  write('elements/application/app-z.yaml', `id: app-z\ntype: application\nname: Z\n${prov}relations:\n  - { type: supports, target: cap-a }\n  - { type: supports, target: cap-a }\n`); // W001
  const res = validateModel(loadModel(dir));
  const codes = new Set([...res.errors, ...res.warnings].map((p) => p.code));
  for (const c of ['E003', 'E004', 'E005', 'E006', 'E007', 'E008', 'E009', 'W001']) assert.ok(codes.has(c), `missing ${c}: ${JSON.stringify([...codes])}`);
  assert.equal(res.valid, false);
});

test('gaps and coverage', async () => {
  const dir = await buildSampleModel();
  const model = loadModel(dir);
  const gaps = computeGaps(model);
  const has = (code: string, el: string) => gaps.some((g) => g.code === code && g.element === el);
  assert.ok(has('G01', 'cap-pricing'), 'pricing has no app');
  assert.ok(!has('G01', 'cap-order-management'));
  assert.ok(has('G02', 'app-erp'));
  assert.ok(!has('G02', 'app-webshop'));
  assert.ok(!has('G03', 'info-order'));
  assert.ok(!has('G04', 'cap-sales'));
  assert.ok(has('G05', 'cap-pricing'));
  assert.ok(!has('G06', 'goal-on-time'));
  assert.ok(!has('G07', 'vs-order-to-cash'));
  assert.ok(has('G09', 'app-erp'));
  assert.ok(!has('G10', 'prod-fresh-food'));
  assert.ok(has('G12', 'cap-pricing'));
  assert.ok(has('G13', 'cap-order-management'));
  assert.ok(!has('G11', 'goal-purpose'), 'purpose is exempt from orphan check');
  const cov = computeCoverage(model, gaps);
  assert.ok(cov.overall > 0 && cov.overall <= 100);
  assert.equal(cov.facets.change, undefined, 'change has depth none in the fixture baseline occasion');
  assert.equal(cov.facets.capabilities!.elements, 3);
  assert.equal(cov.facets.capabilities!.presence, 100);
});

test('impact analysis follows dependencies', async () => {
  const dir = await buildSampleModel();
  const imp = computeImpact(loadModel(dir), 'tech-aws', 4);
  const ids = Object.values(imp.affected_if_changed_or_failing).flat().map((e) => e.id);
  for (const id of ['app-webshop', 'cap-order-management', 'goal-on-time', 'vs-order-to-cash', 'cap-sales']) assert.ok(ids.includes(id), `${id} not in ${ids}`);
  const dep = computeImpact(loadModel(dir), 'vs-order-to-cash', 2);
  assert.ok(Object.values(dep.depends_on).flat().some((e) => e.id === 'cap-order-management'));
});

test('ops: upsert merge, link rules, confirm, assess, delete', async () => {
  const dir = await buildSampleModel();
  // merge keeps fields and adds relations
  const u = ops.upsertElements(dir, [{ id: 'app-erp', description: 'Core ERP', relations: [{ type: 'supports', target: 'cap-pricing' }] }]);
  assert.deepEqual(u.updated, ['app-erp']);
  let el = loadModel(dir).elements.get('app-erp')!;
  assert.equal(el.vendor, 'SAP');
  assert.equal(el.relations!.length, 2);
  // reject bad prefix and missing name
  const r = ops.upsertElements(dir, [{ id: 'foo-bar', name: 'x' }, { id: 'cap-new' }]);
  assert.equal(r.rejected.length, 2);
  // link rule check
  const l = ops.linkElements(dir, [
    { source: 'goal-on-time', type: 'supports', target: 'cap-sales' },
    { source: 'app-erp', type: 'supports', target: 'cap-pricing' },
    { source: 'app-erp', type: 'accesses', target: 'info-order', mode: 'update' },
  ]);
  assert.equal(l.rejected.length, 1);
  assert.equal(l.already_present.length, 1);
  // one accesses relation per target: a new mode changes the existing relation
  assert.equal(l.added.length, 0);
  assert.deepEqual(l.mode_changed, ['app-erp accesses(update) info-order (was master)']);
  ops.linkElements(dir, [{ source: 'app-erp', type: 'accesses', target: 'info-order', mode: 'master' }]);
  assert.deepEqual(loadModel(dir).elements.get('app-erp')!.relations!.filter((x) => x.target === 'info-order').map((x) => x.mode), ['master']);
  // confirm
  const c = ops.confirmElements(dir, ['app-erp'], 'approved', 'CIO 2026-12-14');
  assert.deepEqual(c.updated, ['app-erp']);
  el = loadModel(dir).elements.get('app-erp')!;
  assert.equal(el.provenance.status, 'approved');
  assert.equal(el.provenance.by, 'human');
  assert.match(el.provenance.source, /CIO/);
  // assess
  const a = ops.assessCapabilities(dir, [{ id: 'cap-pricing', maturity: 9 }, { id: 'app-erp', maturity: 1 }, { id: 'cap-pricing', maturity: 3, importance: 4 }]);
  assert.equal(a.rejected.length, 2);
  assert.deepEqual(a.updated, ['cap-pricing']);
  // delete refuses with referrers, cascade removes subtree and references
  const d1 = ops.deleteElements(dir, ['cap-sales']);
  assert.equal((d1 as { refused?: boolean }).refused, true);
  const d2 = ops.deleteElements(dir, ['cap-sales'], true);
  assert.deepEqual(new Set(d2.deleted), new Set(['cap-sales', 'cap-order-management', 'cap-pricing']));
  const m = loadModel(dir);
  assert.equal(validateModel(m).valid, true, JSON.stringify(validateModel(m).errors));
  assert.equal(existsSync(join(dir, 'elements/capability/cap-sales.yaml')), false);
});

test('catalogs: extends, parent attachment, levels, apply', async () => {
  const flat = resolveCatalog('ext');
  const byId = new Map(flat.map((f) => [f.id, f]));
  assert.equal(byId.get('cap-cold-chain')!.level, 2);
  assert.equal(byId.get('cap-cold-chain')!.parent, 'cap-sales');
  assert.equal(byId.get('cap-temperature-monitoring')!.level, 3);
  assert.equal(byId.get('cap-logistics')!.level, 1);
  assert.equal(byId.get('cap-order-entry')!.level, 3);
  assert.deepEqual(checkCatalogs(), []);
  const dir = join(tempDir(), 'map');
  ops.initModel(dir, { organisation: { name: 'X' } });
  const res = ops.catalogAction(dir, { action: 'apply', catalog: 'ext', max_level: 2 }) as { created: number };
  assert.equal(res.created, 8); // sales, order mgmt, pricing, finance, accounting, cold chain, logistics, route planning
  const model = loadModel(dir);
  assert.equal(validateModel(model).valid, true);
  assert.equal(model.elements.get('cap-cold-chain')!.catalog_ref, 'ext@0.2.0#cap-cold-chain');
  assert.ok(model.manifest!.catalogs!.includes('ext'));
  const again = ops.catalogAction(dir, { action: 'apply', catalog: 'base', max_level: 3 }) as { created: number; skipped_existing: number };
  assert.equal(again.created, 1); // only cap-order-entry (L3) is new
  const show = ops.catalogAction(dir, { action: 'show', catalog: 'ext', include: ['cap-logistics'] }) as { count: number };
  assert.equal(show.count, 2);
});

test('questions: occasion, depth, skip_if_exists and answered', async () => {
  const dir = await buildSampleModel();
  let q = nextQuestions(loadModel(dir), 'identity', 10);
  const ids = q.questions.map((x) => x.id);
  assert.deepEqual(ids, ['q-identity-goals'], JSON.stringify(q)); // purpose exists, deep and nis2 filtered
  assert.equal(currentPhase(loadModel(dir)), 'init', 'init stays in progress after mme_init');
  ops.updateProgress(dir, { phase: 'init', phase_status: 'done', engagement: { sponsor: 'CEO', decisions: ['Where to apply AI first'], scope: { included: ['Austrian entity'] } } });
  ops.updateProgress(dir, { answered: ['q-identity-goals'], phase: 'research', phase_status: 'done' });
  assert.equal(loadModel(dir).manifest?.engagement?.sponsor, 'CEO');
  q = nextQuestions(loadModel(dir), 'identity', 10);
  assert.equal(q.questions.length, 0);
  assert.equal(currentPhase(loadModel(dir)), 'identity');
});

test('CSV import: parse, map, de-duplicate, apply', async () => {
  assert.deepEqual(parseCsv('a;b\n"x;1";"he said ""hi"""\n'), [['a', 'b'], ['x;1', 'he said "hi"']]);
  const dir = await buildSampleModel();
  const csv = 'Application;Hersteller;Betrieb;Status;Kosten;Notes\nSAP ECC;SAP;on-prem;active;"120.000";core\nWebshop Platform;Shopware;SaaS;active;;\nDATEV;DATEV;Cloud;sunset;5000;payroll\nDatev;DATEV;;;;dup\n';
  const plan = importTable(dir, { csv, dry_run: true });
  assert.equal(plan.summary.create, 1, JSON.stringify(plan.plan));
  assert.equal(plan.plan.find((p) => p.name === 'ERP' || p.id === 'app-erp')!.action, 'update');
  const res = importTable(dir, { csv, dry_run: false });
  assert.equal((res as { written: string[] }).written.length >= 2, true);
  const m = loadModel(dir);
  const datev = m.elements.get('app-datev')!;
  assert.equal(datev.hosting, 'public_cloud');
  assert.equal(datev.lifecycle, 'phasing_out');
  assert.equal(datev.annual_cost, 5000);
  assert.equal(m.elements.get('app-erp')!.annual_cost, 120000);
  assert.equal(m.elements.get('app-erp')!.hosting, 'on_premise');
  assert.equal(validateModel(m).valid, true, JSON.stringify(validateModel(m).errors));
});

test('model dir resolution', () => {
  const dir = tempDir();
  mkdirSync(join(dir, 'a', 'b'), { recursive: true });
  writeFileSync(join(dir, 'a', 'mme.yaml'), 'mme: "0.1"\n');
  const saved = process.env.MME_MODEL_DIR;
  delete process.env.MME_MODEL_DIR;
  assert.equal(resolveModelDir(undefined, join(dir, 'a', 'b')), join(dir, 'a'));
  assert.equal(resolveModelDir('x', dir), join(dir, 'x'));
  if (saved) process.env.MME_MODEL_DIR = saved;
});

test('status in an empty folder is not an error; playbooks are readable through the catalog tool', () => {
  const empty = tempDir();
  const s = ops.modelStatus(empty);
  assert.equal(s.initialised, false);
  assert.equal(s.suggested_next_phase, 'init');

  const prev = process.env.MME_CATALOGS_DIR;
  process.env.MME_CATALOGS_DIR = join(ROOT, 'catalogs');
  try {
    const pb = ops.catalogAction(empty, { action: 'playbook', catalog: 'ai-adoption' }) as { id: string; content: string };
    assert.equal(pb.id, 'ai-adoption');
    assert.ok(pb.content.length > 200, 'returns the playbook body');
    const list = ops.catalogAction(empty, { action: 'playbook' }) as { playbooks: { id: string }[] };
    assert.ok(list.playbooks.length >= 5);
    assert.throws(() => ops.catalogAction(empty, { action: 'playbook', catalog: 'nope' }), /Unknown playbook/);
  } finally {
    if (prev === undefined) delete process.env.MME_CATALOGS_DIR;
    else process.env.MME_CATALOGS_DIR = prev;
  }
});

test('schema errors name only the invalid field; initiatives accept partial dates', () => {
  const errs = validateElementSchema({ id: 'tech-gcp', type: 'technology', name: 'Google Cloud', kind: 'cloud', vendor: 'Google', provenance: { status: 'proposed', confidence: 'low', source: 'test' } });
  assert.equal(errs.length, 1, JSON.stringify(errs));
  assert.match(errs[0], /\/kind: must be one of/);
  const ok = validateElementSchema({ id: 'init-x', type: 'initiative', name: 'X', kind: 'project', state: 'running', start: '2023', end: '2026-05', provenance: { status: 'proposed', confidence: 'low', source: 'test' } });
  assert.deepEqual(ok, []);
  const unknown = validateElementSchema({ id: 'app-x', type: 'application', name: 'X', colour: 'red', provenance: { status: 'proposed', confidence: 'low', source: 'test' } });
  assert.ok(unknown.some((e) => /unknown field "colour"/.test(e)), 'real unknown fields are still reported');
});

test('ready_for_review counts as finished for the next phase; content updates without a source are flagged', async () => {
  const dir = await buildSampleModel();
  ops.updateProgress(dir, { phase: 'init', phase_status: 'ready_for_review' });
  ops.updateProgress(dir, { phase: 'research', phase_status: 'ready_for_review' });
  assert.equal(currentPhase(loadModel(dir)), 'identity');
  const someId = [...loadModel(dir).elements.keys()][0];
  const r = ops.upsertElements(dir, [{ id: someId, description: 'New fact without a source' }]);
  assert.ok(r.notes?.some((n) => n.includes('old source was kept for: app-erp')), JSON.stringify(r));
  const r2 = ops.upsertElements(dir, [{ id: someId, description: 'New fact', provenance: { source: 'Annual report 2026, p. 4' } }]);
  assert.equal(r2.notes, undefined);
  const log = loadModel(dir).manifest?.progress?.log ?? [];
  ops.updateProgress(dir, { note: 'timestamped' });
  const last = (loadModel(dir).manifest?.progress?.log ?? []).at(-1);
  assert.match(String(last?.at), /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  assert.ok(log.length >= 0);
});

test('assessment: importance first, own confidence; coverage does not penalise later phases', () => {
  const dir = tempDir();
  ops.initModel(dir, { organisation: { name: 'Phase test' }, occasion: 'baseline' });
  ops.upsertElements(dir, [
    { id: 'cap-sales', type: 'capability', name: 'Sales', provenance: { source: 'test' } },
    { id: 'cap-sales-quoting', type: 'capability', name: 'Quoting', parent: 'cap-sales', provenance: { source: 'test' } },
    { id: 'cap-sales-pricing', type: 'capability', name: 'Pricing', parent: 'cap-sales', provenance: { source: 'test' } },
  ]);
  ops.assessCapabilities(dir, [
    { id: 'cap-sales-quoting', importance: 2, confidence: 'low', source: 'annual report' },
    { id: 'cap-sales-pricing', importance: 5 },
  ]);
  const model = loadModel(dir);
  assert.equal(model.elements.get('cap-sales-quoting')?.assessment?.confidence, 'low');
  const g05 = computeGaps(model).filter((g) => g.code === 'G05').map((g) => g.element).sort();
  assert.deepEqual(g05, ['cap-sales', 'cap-sales-pricing'], 'importance 2 needs no maturity; importance 5 does');
  // No applications or org units yet: G01 and G04 are reported but do not lower capability coverage.
  const gaps = computeGaps(model);
  assert.ok(gaps.some((g) => g.code === 'G01'));
  const cov = computeCoverage(model, gaps).facets.capabilities;
  assert.ok(cov && cov.connection > 0, JSON.stringify(cov));
  assert.equal(cov?.connection_gaps.G01, undefined);
});

test('organisation: board kind, G14 for several owners, partly answered questions', async () => {
  const dir = tempDir();
  ops.initModel(dir, { organisation: { name: 'Owner test' }, occasion: 'baseline' });
  const r = ops.upsertElements(dir, [
    { id: 'org-supervisory-board', type: 'org_unit', name: 'Supervisory Board', kind: 'board', provenance: { source: 'test' } },
    { id: 'org-a', type: 'org_unit', name: 'A', relations: [{ type: 'responsible_for', target: 'cap-x' }], provenance: { source: 'test' } },
    { id: 'org-b', type: 'org_unit', name: 'B', relations: [{ type: 'responsible_for', target: 'cap-x' }], provenance: { source: 'test' } },
    { id: 'cap-x', type: 'capability', name: 'X', provenance: { source: 'test' } },
  ]);
  assert.equal(r.rejected.length, 0, JSON.stringify(r.rejected));
  assert.ok(computeGaps(loadModel(dir)).some((g) => g.code === 'G14' && g.element === 'cap-x'));
  ops.upsertElements(dir, [{ id: 'org-a', relations: [{ type: 'responsible_for', target: 'org-supervisory-board', provenance: { confidence: 'low', source: 'guess' } } as never] }]);
  const g15 = computeGaps(loadModel(dir)).filter((g) => g.code === 'G15');
  assert.equal(g15.length, 1, JSON.stringify(g15));
  ops.updateProgress(dir, { partly_answered: { 'q-identity-goals': 'Ranking of the goals' } });
  const q = nextQuestions(loadModel(dir), 'identity', 20);
  assert.equal(q.questions.find((x) => x.id === 'q-identity-goals')?.still_missing, 'Ranking of the goals');
  ops.updateProgress(dir, { answered: ['q-identity-goals'] });
  assert.equal(loadModel(dir).manifest?.progress?.partly_answered, undefined);
});

test('applications: a vendor is not a business owner; link results are compact', () => {
  const dir = tempDir();
  ops.initModel(dir, { organisation: { name: 'Vendor test' }, occasion: 'baseline' });
  ops.upsertElements(dir, [
    { id: 'partner-sap', type: 'partner', name: 'SAP', kind: 'supplier', provenance: { source: 'test' } },
    { id: 'app-ariba', type: 'application', name: 'SAP Ariba', provenance: { source: 'test' } },
    { id: 'org-procurement', type: 'org_unit', name: 'Procurement', provenance: { source: 'test' } },
  ]);
  const l = ops.linkElements(dir, [{ source: 'partner-sap', type: 'responsible_for', target: 'app-ariba' }]);
  assert.deepEqual(l.added, ['partner-sap responsible_for app-ariba']);
  assert.ok(computeGaps(loadModel(dir)).some((g) => g.code === 'G02' && g.element === 'app-ariba'), 'vendor alone does not close G02');
  ops.linkElements(dir, [{ source: 'org-procurement', type: 'responsible_for', target: 'app-ariba' }]);
  assert.ok(!computeGaps(loadModel(dir)).some((g) => g.code === 'G02' && g.element === 'app-ariba'));
});

test('information: G16 for several masters, G17 without data owner, unlink by mode', () => {
  const dir = tempDir();
  ops.initModel(dir, { organisation: { name: 'Data test' }, occasion: 'baseline' });
  ops.upsertElements(dir, [
    { id: 'info-stock', type: 'information_object', name: 'Stock', provenance: { source: 'test' } },
    { id: 'app-wms', type: 'application', name: 'WMS', relations: [{ type: 'accesses', target: 'info-stock', mode: 'master' }], provenance: { source: 'test' } },
    { id: 'app-oms', type: 'application', name: 'OMS', relations: [{ type: 'accesses', target: 'info-stock', mode: 'master' }], provenance: { source: 'test' } },
  ]);
  const codes = computeGaps(loadModel(dir)).filter((g) => g.element === 'info-stock').map((g) => g.code);
  assert.ok(codes.includes('G16') && codes.includes('G17') && !codes.includes('G03'), codes.join(','));
  const u = ops.unlinkElements(dir, [{ source: 'app-oms', type: 'accesses', target: 'info-stock', mode: 'read' }]);
  assert.equal(u.removed.length, 0, 'mode filter: master is not read');
  ops.unlinkElements(dir, [{ source: 'app-oms', type: 'accesses', target: 'info-stock', mode: 'master' }]);
  assert.ok(!computeGaps(loadModel(dir)).some((g) => g.code === 'G16'));
});

test('relations: mme_link writes proposed provenance; confirm can include relations; mme_get shows capability assessments', () => {
  const dir = tempDir();
  ops.initModel(dir, { organisation: { name: 'Relation test' }, occasion: 'baseline' });
  ops.upsertElements(dir, [
    { id: 'cap-pricing', type: 'capability', name: 'Pricing', provenance: { source: 'test' } },
    { id: 'vs-order-to-cash', type: 'value_stream', name: 'Order to cash', provenance: { source: 'test' } },
  ]);
  ops.assessCapabilities(dir, [{ id: 'cap-pricing', importance: 5 }]);
  ops.confirmElements(dir, ['vs-order-to-cash'], 'confirmed', 'Workshop');
  ops.linkElements(dir, [{ source: 'vs-order-to-cash', type: 'uses', target: 'cap-pricing', provenance: { source: 'guess', confidence: 'low' } }]);
  let rel = loadModel(dir).elements.get('vs-order-to-cash')!.relations![0];
  assert.equal(rel.provenance?.status, 'proposed', 'a new relation does not inherit confirmed');
  const got = ops.getElement(dir, 'vs-order-to-cash');
  assert.deepEqual(got.outgoing[0].target_assessment, { importance: 5, maturity: 0 });
  ops.confirmElements(dir, ['vs-order-to-cash'], 'confirmed', 'Process owner 2026-12-15', undefined, true);
  rel = loadModel(dir).elements.get('vs-order-to-cash')!.relations![0];
  assert.equal(rel.provenance?.status, 'confirmed');
  assert.equal(rel.provenance?.confidence, 'medium');
});

test('review: caveat when G13 cannot fire; capabilities report assessed apart from connection', () => {
  const dir = tempDir();
  ops.initModel(dir, { organisation: { name: 'Caveat test' }, occasion: 'baseline' });
  ops.upsertElements(dir, [{ id: 'cap-pricing', type: 'capability', name: 'Pricing', provenance: { source: 'test' } }]);
  ops.assessCapabilities(dir, [{ id: 'cap-pricing', importance: 5 }]);
  const model = loadModel(dir);
  assert.match(gapCaveats(model)[0] ?? '', /G13 \(high gap\) cannot be evaluated for 1 of 1/);
  const cov = computeCoverage(model).facets.capabilities!;
  assert.equal(cov.assessed, 100, 'importance counts as assessed');
  assert.equal(cov.maturity_missing, 1);
  assert.equal(cov.connection_gaps.G05, undefined, 'G05 is not a connection gap');
});

test('init rejects an engagement deadline that is not a date; log uses local time', () => {
  const dir = tempDir();
  assert.throws(
    () => ops.initModel(dir, { organisation: { name: 'Deadline test' }, occasion: 'ai-adoption', engagement: { deadline: 'unknown' } }),
    /mme\.yaml was not changed: .*deadline/,
  );
  assert.equal(existsSync(join(dir, 'mme.yaml')), false);
  ops.initModel(dir, { organisation: { name: 'Deadline test' }, occasion: 'ai-adoption', engagement: { deadline: '2027-03-31' } });
  ops.updateProgress(dir, { note: 'local time' });
  const d = new Date();
  const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  assert.ok(String(loadModel(dir).manifest?.progress?.log?.at(-1)?.at).startsWith(local));
});

test('an application can support a channel', () => {
  const dir = tempDir();
  ops.initModel(dir, { organisation: { name: 'Channel test' }, occasion: 'baseline' });
  ops.upsertElements(dir, [
    { id: 'chan-webshop', type: 'channel', name: 'Online shop', kind: 'digital', provenance: { source: 'test' } },
    { id: 'app-shop', type: 'application', name: 'Shop system', provenance: { source: 'test' } },
  ]);
  const l = ops.linkElements(dir, [{ source: 'app-shop', type: 'supports', target: 'chan-webshop' }]);
  assert.equal(l.rejected.length, 0, JSON.stringify(l.rejected));
});

test('questions stay open while answers are only proposed; G18; draft coverage', () => {
  const dir = tempDir();
  ops.initModel(dir, { organisation: { name: 'Proposal test' }, occasion: 'baseline' });
  ops.upsertElements(dir, [
    { id: 'goal-purpose', type: 'goal', name: 'Purpose', kind: 'purpose', provenance: { source: 'website' } },
    { id: 'seg-smb', type: 'customer_segment', name: 'Small businesses', kind: 'b2b', provenance: { source: 'website' } },
  ]);
  let q = nextQuestions(loadModel(dir), 'identity', 20);
  const purposeQ = q.questions.find((x) => x.proposals?.includes('goal-purpose'));
  assert.ok(purposeQ, 'purpose question stays open with the proposal: ' + JSON.stringify(q.questions.map((x) => x.id)));
  const cov = computeCoverage(loadModel(dir));
  assert.ok(cov.draft > cov.overall, 'nothing confirmed yet: draft is above the score');
  ops.confirmElements(dir, ['goal-purpose'], 'confirmed', 'Owner');
  q = nextQuestions(loadModel(dir), 'identity', 20);
  assert.ok(q.skipped_ids.includes(purposeQ!.id));
  assert.ok(computeGaps(loadModel(dir)).some((g) => g.code === 'G18' && g.element === 'seg-smb'));
});

test('open questions are appended per phase with numbered ids', () => {
  const dir = tempDir();
  ops.initModel(dir, { organisation: { name: 'Question test' }, occasion: 'baseline' });
  writeFileSync(join(dir, 'open-questions.md'), '# Open questions\n\n## Phase 1 – init\n\n- **INIT-1** Who sponsors the map?\n\n## Catalog gaps\n\n- retail\n');
  const r = ops.updateProgress(dir, {
    open_questions: [
      { phase: 'init', text: 'What is the deadline?', to: 'Owner' },
      { phase: 'value-streams', text: 'Where do orders get stuck?', to: 'Head of Operations', why: 'Bottlenecks' },
      { phase: 'value-streams', text: 'Who owns the flow end to end?' },
    ],
  });
  assert.deepEqual(r.open_questions_added, ['INIT-2', 'VS-1', 'VS-2']);
  const text = readFileSync(join(dir, 'open-questions.md'), 'utf8');
  assert.ok(text.indexOf('INIT-2') < text.indexOf('## Catalog gaps'), 'appended inside the init section');
  assert.match(text, /## Phase 8: value-streams\n\n- \*\*VS-1\*\* \(Head of Operations\) Where do orders get stuck\? \*Why:\* Bottlenecks\n- \*\*VS-2\*\*/);
});

test('principles are goals that need no contributors', () => {
  const dir = tempDir();
  ops.initModel(dir, { organisation: { name: 'Principle test' }, occasion: 'baseline' });
  const r = ops.upsertElements(dir, [{ id: 'goal-open-standards', type: 'goal', name: 'Open standards, no lock-in', kind: 'principle', provenance: { source: 'owner' } }]);
  assert.equal(r.rejected.length, 0, JSON.stringify(r.rejected));
  const codes = computeGaps(loadModel(dir)).filter((g) => g.element === 'goal-open-standards').map((g) => g.code);
  assert.ok(!codes.includes('G06') && !codes.includes('G11'), codes.join(','));
});

test('linking an existing relation with provenance updates it in place', () => {
  const dir = tempDir();
  ops.initModel(dir, { organisation: { name: 'Relink test' }, occasion: 'baseline' });
  ops.upsertElements(dir, [
    { id: 'cap-sales', type: 'capability', name: 'Sales', provenance: { source: 'test' } },
    { id: 'goal-growth', type: 'goal', name: 'Growth', provenance: { source: 'test' } },
  ]);
  ops.linkElements(dir, [{ source: 'cap-sales', type: 'contributes_to', target: 'goal-growth', provenance: { confidence: 'low', source: 'guess' } }]);
  const r = ops.linkElements(dir, [{ source: 'cap-sales', type: 'contributes_to', target: 'goal-growth', provenance: { confidence: 'high', source: 'Owner input' } }]);
  assert.deepEqual(r.updated, ['cap-sales contributes_to goal-growth']);
  const rels = loadModel(dir).elements.get('cap-sales')!.relations!;
  assert.equal(rels.length, 1);
  assert.equal(rels[0].provenance?.confidence, 'high');
  assert.equal(rels[0].provenance?.status, 'proposed');
});

test('catalog apply places single entries under model capabilities', () => {
  const dir = tempDir();
  ops.initModel(dir, { organisation: { name: 'Catalog test' }, occasion: 'baseline' });
  ops.upsertElements(dir, [{ id: 'cap-delivery', type: 'capability', name: 'Delivery', level: 1, provenance: { source: 'owner' } }]);
  const l2 = resolveCatalog('base').find((f) => f.level === 2)!.id;
  const r = ops.catalogAction(dir, { action: 'apply', catalog: 'base', include: [l2], parents: { [l2]: 'cap-delivery' } }) as { created_ids: string[] };
  assert.ok(r.created_ids.includes(l2), JSON.stringify(r));
  const el = loadModel(dir).elements.get(l2)!;
  assert.equal(el.parent, 'cap-delivery');
  assert.equal(el.level, 2);
});

test('value-stream stages name capabilities and bottlenecks; W005 for unknown ids; mme_get lists relations once', () => {
  const dir = tempDir();
  ops.initModel(dir, { organisation: { name: 'Stage test' }, occasion: 'baseline' });
  const r = ops.upsertElements(dir, [
    { id: 'cap-orders', type: 'capability', name: 'Orders', provenance: { source: 't' } },
    { id: 'vs-o2c', type: 'value_stream', name: 'Order to cash', provenance: { source: 't' },
      stages: [{ name: 'Order', capabilities: ['cap-orders', 'cap-missing'], bottleneck: 'Manual entry' }],
      relations: [{ type: 'uses', target: 'cap-orders' }] },
  ]);
  assert.equal(r.rejected.length, 0, JSON.stringify(r.rejected));
  const w = validateModel(loadModel(dir)).warnings.filter((p) => p.code === 'W005');
  assert.equal(w.length, 1);
  assert.match(w[0].message, /cap-missing/);
  const g = ops.getElement(dir, 'vs-o2c') as { element: Record<string, unknown>; outgoing: unknown[] };
  assert.equal(g.element.relations, undefined);
  assert.equal(g.outgoing.length, 1);
});

test('use-case ideas: no G12, data needs as accesses', () => {
  const dir = tempDir();
  ops.initModel(dir, { organisation: { name: 'Idea test' }, occasion: 'baseline' });
  ops.upsertElements(dir, [{ id: 'info-customer', type: 'information_object', name: 'Customer', provenance: { source: 't' } }]);
  const r = ops.upsertElements(dir, [{ id: 'init-uc-bot', type: 'initiative', name: 'Service bot', state: 'idea', provenance: { source: 'agent', confidence: 'low' } }]);
  assert.equal(r.rejected.length, 0, JSON.stringify(r.rejected));
  const l = ops.linkElements(dir, [{ source: 'init-uc-bot', type: 'accesses', target: 'info-customer', mode: 'read' }]);
  assert.equal(l.rejected.length, 0, JSON.stringify(l.rejected));
  const codes = computeGaps(loadModel(dir)).filter((g) => g.element === 'init-uc-bot').map((g) => g.code);
  assert.ok(!codes.includes('G12'), codes.join(','));
});
