import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const FIXTURE_CATALOGS = join(ROOT, 'test', 'fixtures', 'catalogs');

export function tempDir(prefix = 'mme-test-'): string {
  return mkdtempSync(join(process.env.MME_TEST_TMP ?? tmpdir(), prefix));
}

/** Build a small but complete model with the core ops. */
export async function buildSampleModel(): Promise<string> {
  process.env.MME_CATALOGS_DIR = FIXTURE_CATALOGS;
  const { initModel, upsertElements, linkElements, assessCapabilities, confirmElements } = await import('../src/core/ops.ts');
  const dir = join(tempDir(), 'map');
  initModel(dir, { organisation: { name: 'Test Wholesale AG', industry: 'base', country: 'AT' }, occasion: 'baseline', catalogs: ['base'] });
  const src = { source: 'test fixture', confidence: 'high' as const };
  const r = upsertElements(dir, [
    { id: 'goal-purpose', type: 'goal', name: 'Feed the city', kind: 'purpose', provenance: { ...src, status: 'confirmed' } },
    { id: 'goal-on-time', name: 'On-time delivery 98 %', kind: 'goal', kpi: 'OTD >= 98 %', provenance: src },
    { id: 'seg-restaurants', name: 'Restaurants', kind: 'b2b', provenance: src },
    { id: 'prod-fresh-food', name: 'Fresh food delivery', kind: 'service', provenance: src },
    { id: 'chan-webshop', name: 'Webshop', kind: 'digital', provenance: src },
    { id: 'cap-sales', name: 'Sales', level: 1, provenance: src },
    { id: 'cap-order-management', name: 'Order Management', parent: 'cap-sales', provenance: src },
    { id: 'cap-pricing', name: 'Pricing', parent: 'cap-sales', provenance: { ...src, confidence: 'low' } },
    { id: 'org-sales', name: 'Sales department', kind: 'department', provenance: src },
    { id: 'role-head-of-sales', name: 'Head of Sales', provenance: src },
    { id: 'app-webshop', name: 'Webshop Platform', vendor: 'Shopware', hosting: 'saas', lifecycle: 'active', disposition: 'invest', owner: 'role-head-of-sales', provenance: src },
    { id: 'app-erp', name: 'ERP', vendor: 'SAP', aliases: ['SAP ECC'], provenance: src },
    { id: 'tech-aws', name: 'AWS', kind: 'platform', provenance: src },
    { id: 'info-order', name: 'Customer order', classification: 'confidential', provenance: src },
    { id: 'vs-order-to-cash', name: 'Order to cash', stages: [{ name: 'Order' }, { name: 'Deliver' }, { name: 'Invoice' }], provenance: src },
    { id: 'init-new-erp', name: 'ERP replacement', kind: 'project', state: 'planned', provenance: src },
  ]);
  if (r.rejected.length) throw new Error('fixture rejected: ' + JSON.stringify(r.rejected));
  const l = linkElements(dir, [
    { source: 'cap-order-management', type: 'contributes_to', target: 'goal-on-time' },
    { source: 'cap-sales', type: 'enables', target: 'prod-fresh-food' },
    { source: 'seg-restaurants', type: 'uses', target: 'chan-webshop' },
    { source: 'app-webshop', type: 'supports', target: 'cap-order-management' },
    { source: 'app-webshop', type: 'runs_on', target: 'tech-aws' },
    { source: 'app-erp', type: 'accesses', target: 'info-order', mode: 'master' },
    { source: 'org-sales', type: 'responsible_for', target: 'cap-sales' },
    { source: 'role-head-of-sales', type: 'part_of', target: 'org-sales' },
    { source: 'vs-order-to-cash', type: 'uses', target: 'cap-order-management' },
    { source: 'init-new-erp', type: 'changes', target: 'app-erp' },
  ]);
  if (l.rejected.length) throw new Error('fixture links rejected: ' + JSON.stringify(l.rejected));
  assessCapabilities(dir, [{ id: 'cap-order-management', maturity: 2, importance: 5, criticality: 'high', note: 'phone orders manual' }]);
  confirmElements(dir, ['cap-sales', 'cap-order-management'], 'confirmed', 'Workshop 2026-12-14');
  return dir;
}
