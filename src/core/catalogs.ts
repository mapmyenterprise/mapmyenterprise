import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { builtinCatalogsDir, isDir, packageRoot } from './paths.ts';
import { parseYaml } from './yamlio.ts';
import type { Depth, Facet, Model, Phase } from './types.ts';
import { DEPTHS, FACETS, PHASES } from './types.ts';

// ---------- capability catalogs ----------

export interface CatalogEntry {
  id: string;
  name: string;
  description?: string;
  parent?: string;
  aliases?: string[];
  children?: CatalogEntry[];
}

export interface CapabilityCatalog {
  id: string;
  name: string;
  version: string;
  license?: string;
  description?: string;
  extends?: string | null;
  industry?: string;
  capabilities: CatalogEntry[];
  file: string;
}

export interface FlatCapability {
  id: string;
  name: string;
  description?: string;
  level: number;
  parent?: string;
  aliases?: string[];
  catalog: string;
  version: string;
}

/** Catalog folders, highest priority first: model-local catalogs, then the built-in ones. */
export function catalogDirs(model?: Model | { dir: string }): string[] {
  const dirs: string[] = [];
  if (model) {
    const local = join(model.dir, 'catalogs');
    if (isDir(local)) dirs.push(local);
  }
  dirs.push(builtinCatalogsDir());
  return dirs;
}

function readYamlFile(file: string): unknown {
  return parseYaml(readFileSync(file, 'utf8'));
}

export function listCapabilityCatalogs(model?: Model | { dir: string }): CapabilityCatalog[] {
  const seen = new Map<string, CapabilityCatalog>();
  for (const dir of catalogDirs(model)) {
    const cdir = join(dir, 'capabilities');
    if (!isDir(cdir)) continue;
    for (const f of readdirSync(cdir).filter((f) => /\.ya?ml$/.test(f)).sort()) {
      try {
        const data = readYamlFile(join(cdir, f)) as Partial<CapabilityCatalog>;
        if (!data || typeof data !== 'object' || !data.id) continue;
        if (seen.has(data.id)) continue; // local overrides built-in
        seen.set(data.id, {
          id: String(data.id),
          name: String(data.name ?? data.id),
          version: String(data.version ?? '0.0.0'),
          license: data.license,
          description: data.description,
          extends: data.extends ?? null,
          industry: data.industry,
          capabilities: Array.isArray(data.capabilities) ? data.capabilities : [],
          file: join(cdir, f),
        });
      } catch {
        /* skip broken catalog files; reported by validateCatalogs */
      }
    }
  }
  return [...seen.values()];
}

export function getCapabilityCatalog(id: string, model?: Model | { dir: string }): CapabilityCatalog | undefined {
  return listCapabilityCatalogs(model).find((c) => c.id === id);
}

/** Flatten one catalog (without its base). Levels follow nesting; top-level entries with parent get parent level + 1 (resolved later). */
function flattenEntries(cat: CapabilityCatalog): FlatCapability[] {
  const out: FlatCapability[] = [];
  const walk = (entries: CatalogEntry[], level: number, parent?: string) => {
    for (const e of entries ?? []) {
      if (!e || !e.id) continue;
      out.push({ id: e.id, name: e.name, description: e.description, level, parent: parent ?? e.parent, aliases: e.aliases, catalog: cat.id, version: cat.version });
      if (Array.isArray(e.children)) walk(e.children, level + 1, e.id);
    }
  };
  for (const top of cat.capabilities) {
    walk([top], top.parent ? -1 : 1, undefined); // -1 = resolve from parent later
  }
  return out;
}

/** Resolve a catalog including its `extends` chain into a flat list with levels. */
export function resolveCatalog(id: string, model?: Model | { dir: string }): FlatCapability[] {
  const all = listCapabilityCatalogs(model);
  const chain: CapabilityCatalog[] = [];
  let cur = all.find((c) => c.id === id);
  const guard = new Set<string>();
  while (cur && !guard.has(cur.id)) {
    guard.add(cur.id);
    chain.unshift(cur);
    cur = cur.extends ? all.find((c) => c.id === cur!.extends) : undefined;
  }
  if (!chain.length) throw new Error(`Unknown catalog "${id}". Available: ${all.map((c) => c.id).join(', ') || 'none'}`);
  const byId = new Map<string, FlatCapability>();
  for (const cat of chain) {
    // first pass: add entries, fix relative levels
    const flat = flattenEntries(cat);
    // compute levels for subtrees attached to an existing capability (top-level entries with `parent`)
    const depthInSubtree = new Map<string, { root: string; depth: number }>();
    for (const top of cat.capabilities) {
      if (!top.parent) continue;
      const mark = (e: CatalogEntry, depth: number) => {
        depthInSubtree.set(e.id, { root: top.id, depth });
        for (const c of e.children ?? []) mark(c, depth + 1);
      };
      mark(top, 0);
    }
    for (const f of flat) {
      const sub = depthInSubtree.get(f.id);
      if (sub) {
        const rootEntry = cat.capabilities.find((c) => c.id === sub.root)!;
        const parentLevel = byId.get(rootEntry.parent!)?.level ?? 0;
        f.level = parentLevel + 1 + sub.depth;
        if (sub.depth === 0) f.parent = rootEntry.parent;
      }
      if (!byId.has(f.id)) byId.set(f.id, f);
    }
  }
  return [...byId.values()];
}

// ---------- occasions ----------

export interface Occasion {
  id: string;
  name: string;
  description?: string;
  depth: Partial<Record<Facet, Depth>>;
  playbook?: string | null;
}

export const DEFAULT_DEPTH: Record<Facet, Depth> = {
  identity: 'standard',
  experience: 'standard',
  capabilities: 'standard',
  organisation: 'standard',
  applications: 'standard',
  information: 'light',
  'value-streams': 'light',
  change: 'light',
};

export function listOccasions(model?: Model | { dir: string }): Occasion[] {
  for (const dir of catalogDirs(model)) {
    const f = join(dir, 'occasions.yaml');
    if (!existsSync(f)) continue;
    try {
      const data = readYamlFile(f) as { occasions?: Occasion[] };
      if (Array.isArray(data?.occasions)) return data.occasions;
    } catch {
      /* fall through */
    }
  }
  return [{ id: 'baseline', name: 'Baseline map', depth: DEFAULT_DEPTH, playbook: null }];
}

export function occasionDepth(model: Model): Record<Facet, Depth> {
  const id = model.manifest?.occasion ?? 'baseline';
  const occ = listOccasions(model).find((o) => o.id === id);
  const out = { ...DEFAULT_DEPTH };
  if (occ?.depth) {
    for (const f of FACETS) {
      const d = occ.depth[f];
      if (d && (DEPTHS as readonly string[]).includes(d)) out[f] = d;
    }
  }
  return out;
}

export function depthRank(d: Depth | string | undefined): number {
  const i = (DEPTHS as readonly string[]).indexOf(d ?? 'standard');
  return i < 0 ? 2 : i;
}

// ---------- questions ----------

export interface Question {
  id: string;
  text: string;
  why?: string;
  creates?: string[];
  depth?: Depth;
  occasions?: string[];
  skip_if_exists?: Record<string, unknown>;
  follow_ups?: string[];
  phase: Phase;
}

export function loadQuestions(phase: Phase, model?: Model | { dir: string }): Question[] {
  const out: Question[] = [];
  const seen = new Set<string>();
  for (const dir of catalogDirs(model)) {
    for (const name of [`${phase}.yaml`, `${phase}.yml`]) {
      const f = join(dir, 'questions', name);
      if (!existsSync(f)) continue;
      try {
        const data = readYamlFile(f) as { questions?: Question[] };
        for (const q of data?.questions ?? []) {
          if (!q?.id || seen.has(q.id)) continue;
          seen.add(q.id);
          out.push({ ...q, phase });
        }
      } catch {
        /* ignore broken file */
      }
    }
  }
  return out;
}

export function allPhases(): readonly Phase[] {
  return PHASES;
}

// ---------- playbooks ----------

export interface Playbook {
  id: string;
  title: string;
  occasion?: string;
  file: string;
  body: string;
  meta: Record<string, unknown>;
}

export function listPlaybooks(model?: Model | { dir: string }): Playbook[] {
  const out: Playbook[] = [];
  const seen = new Set<string>();
  for (const dir of catalogDirs(model)) {
    const pdir = join(dir, 'playbooks');
    if (!isDir(pdir)) continue;
    for (const f of readdirSync(pdir).filter((f) => f.endsWith('.md')).sort()) {
      const text = readFileSync(join(pdir, f), 'utf8');
      const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
      let meta: Record<string, unknown> = {};
      let body = text;
      if (m) {
        try {
          meta = (parseYaml(m[1]) as Record<string, unknown>) ?? {};
        } catch {
          meta = {};
        }
        body = m[2];
      }
      const id = String(meta.id ?? f.replace(/\.md$/, ''));
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ id, title: String(meta.title ?? id), occasion: meta.occasion as string | undefined, file: join(pdir, f), body, meta });
    }
  }
  return out;
}

// ---------- catalog health check (used by CLI/tests) ----------

export function checkCatalogs(model?: Model | { dir: string }): string[] {
  const problems: string[] = [];
  const cats = listCapabilityCatalogs(model);
  const globalIds = new Map<string, string>();
  for (const c of cats) {
    try {
      const flat = resolveCatalog(c.id, model);
      for (const f of flat) {
        if (!/^cap-[a-z0-9]+(-[a-z0-9]+)*$/.test(f.id)) problems.push(`${c.id}: invalid capability id "${f.id}"`);
        if (f.level < 1 || f.level > 3) problems.push(`${c.id}: "${f.id}" resolves to level ${f.level} (allowed 1–3)`);
        if (f.parent && !flat.some((x) => x.id === f.parent)) problems.push(`${c.id}: "${f.id}" has unknown parent "${f.parent}"`);
      }
      for (const f of flattenEntries(c)) {
        const other = globalIds.get(f.id);
        if (other && other !== c.id) problems.push(`id "${f.id}" defined in both ${other} and ${c.id}`);
        globalIds.set(f.id, c.id);
      }
    } catch (e) {
      problems.push(`${c.id}: ${(e as Error).message}`);
    }
  }
  return problems;
}

/** Playbook for the model's occasion (by occasion.playbook, then playbook occasion/id). */
export function playbookForOccasion(model: Model): { id: string; title: string; file: string; path: string } | null {
  const occId = model.manifest?.occasion ?? 'baseline';
  const occ = listOccasions(model).find((o) => o.id === occId);
  const books = listPlaybooks(model);
  const wanted = typeof occ?.playbook === 'string' ? occ.playbook.replace(/\.md$/, '').split('/').pop() : undefined;
  const pb = books.find((b) => b.id === wanted) ?? books.find((b) => b.occasion === occId) ?? books.find((b) => b.id === occId);
  if (!pb) return null;
  const rel = pb.file.startsWith(packageRoot()) ? pb.file.slice(packageRoot().length + 1) : pb.file;
  return { id: pb.id, title: pb.title, file: pb.file, path: rel.split('\\').join('/') };
}
