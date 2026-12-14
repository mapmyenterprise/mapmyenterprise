import { relative } from 'node:path';
import { isRelationAllowed, validateElementSchema } from './schema.ts';
import type { Element, Model, Problem, RelationType } from './types.ts';
import { ID_PATTERN, PREFIX, isElementType } from './types.ts';
import { basename, dirname } from 'node:path';

export interface ValidationResult {
  valid: boolean;
  errors: Problem[];
  warnings: Problem[];
}

/** Check one element on its own (schema, id, prefix). Used before writing. */
export function checkElementStandalone(el: Element, file?: string): Problem[] {
  const out: Problem[] = [];
  const schemaErrors = validateElementSchema(el);
  for (const msg of schemaErrors) out.push({ code: 'E001', severity: 'error', element: el?.id, file, message: msg });
  if (el && typeof el.id === 'string' && isElementType(el.type)) {
    const prefix = PREFIX[el.type];
    if (!el.id.startsWith(prefix)) {
      out.push({ code: 'E003', severity: 'error', element: el.id, file, message: `Id "${el.id}" of type ${el.type} must start with "${prefix}".` });
    } else if (!ID_PATTERN.test(el.id)) {
      // already reported by schema
    }
    if (file) {
      const folder = basename(dirname(file));
      const fname = basename(file).replace(/\.ya?ml$/i, '');
      if (folder !== el.type || fname !== el.id) {
        out.push({ code: 'E003', severity: 'error', element: el.id, file, message: `File path should be elements/${el.type}/${el.id}.yaml.` });
      }
    }
  }
  return out;
}

export function validateModel(model: Model): ValidationResult {
  const problems: Problem[] = [...model.loadProblems];
  const els = model.elements;
  const rel = (id: string) => {
    const f = model.files.get(id);
    return f ? relative(model.dir, f) : undefined;
  };

  for (const el of els.values()) {
    const file = rel(el.id);
    problems.push(...checkElementStandalone(el, model.files.get(el.id)).map((p) => ({ ...p, file })));

    // parent
    if (typeof el.parent === 'string') {
      const parent = els.get(el.parent);
      if (!parent) {
        problems.push({ code: 'E004', severity: 'error', element: el.id, file, message: `Parent "${el.parent}" does not exist.` });
      } else if (parent.type !== el.type) {
        problems.push({ code: 'E006', severity: 'error', element: el.id, file, message: `Parent "${el.parent}" is a ${parent.type}, but ${el.id} is a ${el.type}. Use the part_of relation for cross-type belonging.` });
      }
    }

    // capability levels
    if (el.type === 'capability' && typeof el.level === 'number') {
      if (el.parent) {
        const parent = els.get(el.parent);
        if (parent && parent.type === 'capability' && typeof parent.level === 'number' && el.level !== parent.level + 1) {
          problems.push({ code: 'E008', severity: 'error', element: el.id, file, message: `Level ${el.level} but parent "${parent.id}" has level ${parent.level}; expected ${parent.level + 1}.` });
        }
      } else if (el.level !== 1) {
        problems.push({ code: 'E008', severity: 'error', element: el.id, file, message: `Level ${el.level} capability without parent; only level-1 capabilities may have no parent.` });
      }
    }
    if (el.type === 'capability' && el.level === 1 && el.parent) {
      problems.push({ code: 'E008', severity: 'error', element: el.id, file, message: 'A level-1 capability cannot have a parent.' });
    }

    // relations
    const seen = new Set<string>();
    for (const r of Array.isArray(el.relations) ? el.relations : []) {
      if (!r || typeof r !== 'object' || typeof r.target !== 'string') continue;
      // One relation per type and target; for accesses the mode states the strongest access.
      const key = `${r.type}|${r.target}`;
      if (seen.has(key)) {
        const msg = r.type === 'accesses' ? `Two accesses relations to ${r.target}; keep one with the strongest mode (create, update or master).` : `Duplicate relation ${r.type} -> ${r.target}.`;
        problems.push({ code: 'W001', severity: 'warning', element: el.id, file, message: msg });
      }
      seen.add(key);
      const target = els.get(r.target);
      if (!target) {
        problems.push({ code: 'E004', severity: 'error', element: el.id, file, message: `Relation ${r.type} targets unknown id "${r.target}".` });
        continue;
      }
      if (isElementType(el.type) && isElementType(target.type) && !isRelationAllowed(r.type as RelationType, el.type, target.type)) {
        problems.push({ code: 'E005', severity: 'error', element: el.id, file, message: `Relation ${r.type} is not allowed from ${el.type} to ${target.type} ("${r.target}"). See schema/relations.json.` });
      }
      if (r.mode !== undefined && r.type !== 'accesses') {
        problems.push({ code: 'W003', severity: 'warning', element: el.id, file, message: `"mode" is only meaningful on accesses relations (found on ${r.type} -> ${r.target}).` });
      }
    }

    // stage -> capability references
    for (const st of (el.type === 'value_stream' && Array.isArray(el.stages) ? el.stages : []) as { name?: string; capabilities?: string[] }[]) {
      for (const c of st.capabilities ?? []) {
        if (els.get(c)?.type !== 'capability') problems.push({ code: 'W005', severity: 'warning', element: el.id, file, message: `Stage "${st.name}" names "${c}", which is not a capability in the model.` });
      }
    }

    // owner references
    if (typeof el.owner === 'string' && /^(role|org|partner)-[a-z0-9-]+$/.test(el.owner) && !els.has(el.owner)) {
      problems.push({ code: 'W004', severity: 'warning', element: el.id, file, message: `Owner "${el.owner}" looks like an element id but does not exist.` });
    }
  }

  // cycles in parent hierarchy
  const reported = new Set<string>();
  for (const el of els.values()) {
    const visited = new Set<string>([el.id]);
    let cur = el.parent ? els.get(el.parent) : undefined;
    while (cur) {
      if (visited.has(cur.id)) {
        if (!reported.has(el.id)) {
          problems.push({ code: 'E007', severity: 'error', element: el.id, file: rel(el.id), message: `Cycle in parent hierarchy involving "${cur.id}".` });
          reported.add(el.id);
        }
        break;
      }
      visited.add(cur.id);
      cur = cur.parent ? els.get(cur.parent) : undefined;
    }
  }

  // duplicate names within a type
  const names = new Map<string, string>();
  for (const el of els.values()) {
    if (typeof el.name !== 'string') continue;
    const key = `${el.type}|${el.name.trim().toLowerCase()}`;
    const other = names.get(key);
    if (other) problems.push({ code: 'W002', severity: 'warning', element: el.id, file: rel(el.id), message: `Name "${el.name}" is also used by ${other}.` });
    else names.set(key, el.id);
  }

  const errors = problems.filter((p) => p.severity === 'error');
  const warnings = problems.filter((p) => p.severity !== 'error');
  return { valid: errors.length === 0, errors, warnings };
}
