import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Ajv2020 } from 'ajv/dist/2020.js';
import type { ErrorObject, ValidateFunction } from 'ajv';
import { schemaDir } from './paths.ts';
import type { ElementType, RelationType } from './types.ts';

interface RelationRules {
  relations: Record<string, { label: string; modes?: string[]; rules: { source: string[]; target: string[] }[] }>;
}

let elementValidator: ValidateFunction | undefined;
let manifestValidator: ValidateFunction | undefined;
let rules: RelationRules | undefined;

function readJson(name: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(schemaDir(), name), 'utf8'));
}

export function elementSchema(): Record<string, unknown> {
  return readJson('mme-core.element.schema.json');
}

function ajv(): Ajv2020 {
  return new Ajv2020({ allErrors: true, strict: false });
}

export function validateElementSchema(obj: unknown): string[] {
  if (!elementValidator) elementValidator = ajv().compile(elementSchema());
  if (elementValidator(obj)) return [];
  // With unevaluatedProperties, one invalid type-specific value makes every field of that type look
  // "unknown". Drop those follow-up errors for fields the type actually defines.
  const known = knownFields((obj as { type?: unknown } | null)?.type);
  const errors = (elementValidator.errors ?? []).filter((e) => {
    if (e.keyword !== 'unevaluatedProperties' || (e.instancePath && e.instancePath !== '')) return true;
    const prop = (e.params as { unevaluatedProperty?: string }).unevaluatedProperty;
    return !(prop && known.has(prop));
  });
  return formatErrors(errors);
}

function knownFields(type: unknown): Set<string> {
  const schema = elementSchema() as { properties?: Record<string, unknown>; $defs?: Record<string, { properties?: Record<string, unknown> }> };
  const fields = new Set(Object.keys(schema.properties ?? {}));
  if (typeof type === 'string') for (const k of Object.keys(schema.$defs?.[type]?.properties ?? {})) fields.add(k);
  return fields;
}

export function validateManifestSchema(obj: unknown): string[] {
  if (!manifestValidator) manifestValidator = ajv().compile(readJson('mme-core.manifest.schema.json'));
  if (manifestValidator(obj)) return [];
  return formatErrors(manifestValidator.errors);
}

function formatErrors(errors: ErrorObject[] | null | undefined): string[] {
  if (!errors) return [];
  const out = new Set<string>();
  for (const e of errors) {
    // if/then wrappers add noise
    if (e.keyword === 'if') continue;
    const at = e.instancePath || '/';
    if (e.keyword === 'unevaluatedProperties' || e.keyword === 'additionalProperties') {
      const p = (e.params as { unevaluatedProperty?: string; additionalProperty?: string });
      out.add(`${at}: unknown field "${p.unevaluatedProperty ?? p.additionalProperty}" (put custom data into "extra")`);
    } else if (e.keyword === 'enum') {
      out.add(`${at}: must be one of ${(e.params as { allowedValues: unknown[] }).allowedValues.join(', ')}`);
    } else {
      out.add(`${at}: ${e.message}`);
    }
  }
  return [...out];
}

export function relationRules(): RelationRules {
  if (!rules) rules = readJson('relations.json') as unknown as RelationRules;
  return rules;
}

export function isRelationAllowed(type: RelationType, source: ElementType, target: ElementType): boolean {
  const def = relationRules().relations[type];
  if (!def) return false;
  return def.rules.some((r) => r.source.includes(source) && r.target.includes(target));
}

export function relationLabel(type: string): string {
  return relationRules().relations[type]?.label ?? type;
}

export function allowedRelationsSummary(): string {
  const lines: string[] = [];
  for (const [type, def] of Object.entries(relationRules().relations)) {
    lines.push(`${type}: ${def.rules.map((r) => `${r.source.join('|')} -> ${r.target.join('|')}`).join('; ')}`);
  }
  return lines.join('\n');
}
