import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { isDir } from './paths.ts';
import { elementToYaml, manifestToYaml, parseYaml } from './yamlio.ts';
import { validateManifestSchema } from './schema.ts';
import type { Element, ElementType, Manifest, Model, Problem } from './types.ts';
import { today } from './types.ts';

export const MANIFEST_FILE = 'mme.yaml';
export const ELEMENTS_DIR = 'elements';

export function manifestPath(dir: string): string {
  return join(dir, MANIFEST_FILE);
}

export function hasModel(dir: string): boolean {
  return existsSync(manifestPath(dir));
}

export function canonicalPath(dir: string, el: { id: string; type: ElementType }): string {
  return join(dir, ELEMENTS_DIR, el.type, `${el.id}.yaml`);
}

/** Load a model folder. Never throws for content problems; they end up in loadProblems. */
export function loadModel(dir: string): Model {
  const model: Model = { dir, manifest: null, elements: new Map(), files: new Map(), loadProblems: [] };
  const mpath = manifestPath(dir);
  if (!existsSync(mpath)) {
    model.loadProblems.push({ code: 'E009', severity: 'error', file: MANIFEST_FILE, message: `No ${MANIFEST_FILE} in ${dir}. Run "mapmyenterprise init" or the mme_init tool.` });
  } else {
    try {
      const m = parseYaml(readFileSync(mpath, 'utf8'));
      const errs = validateManifestSchema(m);
      if (errs.length) {
        model.loadProblems.push({ code: 'E009', severity: 'error', file: MANIFEST_FILE, message: `Invalid ${MANIFEST_FILE}: ${errs.join('; ')}` });
      }
      if (m && typeof m === 'object') {
        const man = m as Manifest;
        if (typeof man.mme === 'number') man.mme = String(man.mme);
        model.manifest = man;
      }
    } catch (e) {
      model.loadProblems.push({ code: 'E009', severity: 'error', file: MANIFEST_FILE, message: `Cannot parse ${MANIFEST_FILE}: ${(e as Error).message}` });
    }
  }

  const edir = join(dir, ELEMENTS_DIR);
  if (!isDir(edir)) return model;
  const files: string[] = [];
  const walk = (d: string) => {
    for (const ent of readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = join(d, ent.name);
      if (ent.isDirectory()) walk(p);
      else if (/\.ya?ml$/i.test(ent.name)) files.push(p);
    }
  };
  walk(edir);
  for (const file of files) {
    const rel = relative(dir, file);
    let data: unknown;
    try {
      data = parseYaml(readFileSync(file, 'utf8'));
    } catch (e) {
      model.loadProblems.push({ code: 'E001', severity: 'error', file: rel, message: `YAML parse error: ${(e as Error).message.split('\n')[0]}` });
      continue;
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      model.loadProblems.push({ code: 'E001', severity: 'error', file: rel, message: 'File does not contain a YAML mapping (one element per file).' });
      continue;
    }
    const el = data as Element;
    if (typeof el.id !== 'string') {
      model.loadProblems.push({ code: 'E001', severity: 'error', file: rel, message: 'Element has no string "id".' });
      continue;
    }
    if (model.elements.has(el.id)) {
      model.loadProblems.push({ code: 'E002', severity: 'error', element: el.id, file: rel, message: `Duplicate id "${el.id}" (also in ${relative(dir, model.files.get(el.id)!)}).` });
      continue;
    }
    model.elements.set(el.id, el);
    model.files.set(el.id, file);
  }
  return model;
}

export function writeElement(model: Model, el: Element): string {
  let file = model.files.get(el.id);
  const canon = canonicalPath(model.dir, el);
  if (!file || basename(dirname(file)) !== el.type) {
    // new element, or type changed: move to canonical path
    if (file && file !== canon && existsSync(file)) rmSync(file);
    file = canon;
  }
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(file, elementToYaml(el));
  model.elements.set(el.id, el);
  model.files.set(el.id, file);
  return file;
}

export function removeElement(model: Model, id: string): void {
  const file = model.files.get(id);
  if (file && existsSync(file)) rmSync(file);
  model.elements.delete(id);
  model.files.delete(id);
}

export class ManifestError extends Error {}

export function writeManifest(model: Model, manifest: Manifest): void {
  manifest.updated = today();
  // Never write a manifest that the next load would reject (E009).
  const errs = validateManifestSchema(JSON.parse(JSON.stringify(manifest)));
  if (errs.length) {
    throw new ManifestError(`mme.yaml was not changed: ${errs.join('; ')}. Leave unknown values out and record them as open questions (for example engagement.deadline must be an ISO date YYYY-MM-DD).`);
  }
  writeFileSync(manifestPath(model.dir), manifestToYaml(manifest));
  model.manifest = manifest;
}

export function elementsOfType(model: Model, type: ElementType): Element[] {
  return [...model.elements.values()].filter((e) => e.type === type);
}

export function childrenOf(model: Model, id: string): Element[] {
  return [...model.elements.values()].filter((e) => e.parent === id);
}

export interface IncomingRelation {
  source: string;
  type: string;
  target: string;
  mode?: string;
}

/** Index of incoming relations: target id -> relations */
export function incomingIndex(model: Model): Map<string, IncomingRelation[]> {
  const idx = new Map<string, IncomingRelation[]>();
  for (const el of model.elements.values()) {
    for (const r of el.relations ?? []) {
      if (!r || typeof r !== 'object') continue;
      const list = idx.get(r.target) ?? [];
      list.push({ source: el.id, type: r.type, target: r.target, mode: r.mode });
      idx.set(r.target, list);
    }
  }
  return idx;
}

export function childIndex(model: Model): Map<string, string[]> {
  const idx = new Map<string, string[]>();
  for (const el of model.elements.values()) {
    if (typeof el.parent === 'string') {
      const list = idx.get(el.parent) ?? [];
      list.push(el.id);
      idx.set(el.parent, list);
    }
  }
  return idx;
}

export function ensureModelDirs(dir: string): void {
  mkdirSync(join(dir, ELEMENTS_DIR), { recursive: true });
}

export function problemsFor(problems: Problem[], ids: Set<string>): Problem[] {
  return problems.filter((p) => p.element && ids.has(p.element));
}
