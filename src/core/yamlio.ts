import { parse, stringify } from 'yaml';
import type { Element, Manifest, Relation } from './types.ts';

const ELEMENT_KEY_ORDER = [
  'id', 'type', 'name', 'description', 'aliases', 'parent', 'level', 'owner', 'lifecycle',
  // type-specific
  'kind', 'kpi', 'horizon', 'assessment', 'catalog_ref', 'stages', 'trigger', 'value', 'headcount',
  'classification', 'personal_data', 'vendor', 'product_name', 'hosting', 'disposition', 'users',
  'annual_cost', 'version', 'state', 'start', 'end',
  'tags', 'links', 'extra', 'provenance', 'relations',
];
const PROV_ORDER = ['status', 'confidence', 'source', 'by', 'updated'];
const REL_ORDER = ['type', 'target', 'mode', 'description', 'provenance'];
const ASSESS_ORDER = ['maturity', 'importance', 'criticality', 'note'];
const MANIFEST_ORDER = ['mme', 'name', 'organisation', 'occasion', 'language', 'description', 'catalogs', 'progress', 'created', 'updated', 'extra'];

function ordered<T extends Record<string, unknown>>(obj: T, order: string[]): T {
  const out: Record<string, unknown> = {};
  for (const k of order) if (obj[k] !== undefined) out[k] = obj[k];
  for (const k of Object.keys(obj).sort()) if (!(k in out) && obj[k] !== undefined) out[k] = obj[k];
  return out as T;
}

export function normalizeElementForWrite(el: Element): Element {
  const e = ordered(el as Record<string, unknown>, ELEMENT_KEY_ORDER) as Element;
  if (e.provenance) e.provenance = ordered(e.provenance as unknown as Record<string, unknown>, PROV_ORDER) as unknown as Element['provenance'];
  if (e.assessment) e.assessment = ordered(e.assessment as Record<string, unknown>, ASSESS_ORDER);
  if (Array.isArray(e.relations)) {
    if (e.relations.length === 0) delete e.relations;
    else
      e.relations = e.relations.map((r: Relation) => {
        const rr = ordered(r as unknown as Record<string, unknown>, REL_ORDER) as unknown as Relation;
        if (rr.provenance) rr.provenance = ordered(rr.provenance as Record<string, unknown>, PROV_ORDER);
        return rr;
      });
  }
  for (const k of ['aliases', 'tags', 'links'] as const) {
    if (Array.isArray(e[k]) && (e[k] as unknown[]).length === 0) delete e[k];
  }
  return e;
}

export function elementToYaml(el: Element): string {
  return stringify(normalizeElementForWrite(el), { lineWidth: 0, minContentWidth: 0 });
}

export function manifestToYaml(m: Manifest): string {
  return stringify(ordered(m as Record<string, unknown>, MANIFEST_ORDER), { lineWidth: 0, minContentWidth: 0 });
}

export function parseYaml(text: string): unknown {
  return parse(text, { prettyErrors: true });
}
