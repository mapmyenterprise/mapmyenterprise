import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { childIndex, ensureModelDirs, hasModel, incomingIndex, loadModel, removeElement, writeElement, writeManifest } from './model.ts';
import { checkElementStandalone, validateModel } from './validate.ts';
import { isRelationAllowed } from './schema.ts';
import { computeCoverage, computeGaps, currentPhase } from './analysis.ts';
import { getCapabilityCatalog, listCapabilityCatalogs, listPlaybooks, playbookForOccasion, resolveCatalog } from './catalogs.ts';
import type { AccessMode, Confidence, Element, ElementType, Engagement, Manifest, Model, Phase, PhaseStatus, Problem, Provenance, Relation, RelationType, Status } from './types.ts';
import { ACCESS_MODES, ELEMENT_TYPES, MME_VERSION, PHASES, RELATION_TYPES, STATUSES, isElementType, nowStamp, today, typeFromId } from './types.ts';

export class MmeError extends Error {}

function requireModel(dir: string): Model {
  const model = loadModel(dir);
  if (!model.manifest) {
    throw new MmeError(`No model found in ${dir} (missing mme.yaml). Initialise one with mme_init / "mapmyenterprise init".`);
  }
  return model;
}

function problemsForIds(model: Model, ids: Iterable<string>): Problem[] {
  const set = new Set(ids);
  const res = validateModel(model);
  return [...res.errors, ...res.warnings].filter((p) => p.element && set.has(p.element));
}

export function defaultProvenance(p?: Partial<Provenance>, by: 'agent' | 'human' = 'agent'): Provenance {
  return {
    status: p?.status ?? 'proposed',
    confidence: p?.confidence ?? 'medium',
    source: p?.source ?? 'agent',
    by: p?.by ?? by,
    updated: p?.updated ?? today(),
  };
}

// ---------------- init ----------------

export interface InitInput {
  organisation: { name: string; industry?: string; size?: string; country?: string; website?: string; markets?: string[]; source?: string; confidence?: Confidence };
  engagement?: Engagement;
  occasion?: string;
  name?: string;
  language?: string;
  description?: string;
  catalogs?: string[];
  overwrite?: boolean;
}

export function initModel(dir: string, input: InitInput) {
  if (hasModel(dir) && !input.overwrite) {
    throw new MmeError(`A model already exists in ${dir} (mme.yaml). Pass overwrite: true to replace the manifest (elements are kept).`);
  }
  mkdirSync(dir, { recursive: true });
  ensureModelDirs(dir);
  const catalogs = input.catalogs ?? (() => {
    const ids = ['cross-industry'];
    const ind = input.organisation.industry;
    if (ind && listCapabilityCatalogs({ dir }).some((c) => c.id === ind)) ids.push(ind);
    return ids;
  })();
  const org: Manifest['organisation'] = { name: input.organisation.name };
  for (const k of ['industry', 'size', 'country', 'website', 'source'] as const) if (input.organisation[k]) org[k] = input.organisation[k];
  if (input.organisation.markets?.length) org.markets = input.organisation.markets;
  if (input.organisation.confidence) org.confidence = input.organisation.confidence;
  const manifest: Manifest = {
    mme: MME_VERSION,
    name: input.name ?? `${input.organisation.name} Enterprise Map`,
    organisation: org,
    occasion: input.occasion ?? 'baseline',
    language: input.language ?? 'en',
    ...(input.description ? { description: input.description } : {}),
    ...(input.engagement ? { engagement: cleanEngagement(input.engagement) } : {}),
    catalogs,
    // init stays in progress until sponsor, scope and decisions are recorded and the user agrees (mme_progress).
    progress: { phases: { init: 'in_progress' }, answered_questions: [], log: [] },
    created: today(),
    updated: today(),
  };
  const model = loadModel(dir);
  writeManifest(model, manifest);
  const gi = join(dir, '.gitignore');
  if (!existsSync(gi)) writeFileSync(gi, 'exports/\n');
  return {
    dir,
    manifest,
    playbook: playbookForOccasion(model)?.id ?? null,
    next: `Record sponsor, decisions, scope and deadline (mme_progress engagement), ${playbookForOccasion(model) ? 'read the playbook (mme_catalog action playbook), ' : `occasion "${manifest.occasion}" has no playbook, `}answer the open init questions (mme_next_questions), then set init to done (or ready_for_review in unattended mode) with mme_progress and continue with phase "research".`,
  };
}

function cleanEngagement(e: Engagement): Engagement {
  const out: Engagement = {};
  if (e.sponsor) out.sponsor = e.sponsor;
  if (e.decisions?.length) out.decisions = [...e.decisions];
  if (e.deadline) out.deadline = e.deadline;
  if (e.scope && (e.scope.included?.length || e.scope.excluded?.length)) {
    out.scope = {};
    if (e.scope.included?.length) out.scope.included = [...e.scope.included];
    if (e.scope.excluded?.length) out.scope.excluded = [...e.scope.excluded];
  }
  if (e.confirmers?.length) out.confirmers = [...e.confirmers];
  if (e.interviewees?.length) out.interviewees = [...e.interviewees];
  return out;
}

// ---------------- upsert ----------------

export interface UpsertResult {
  created: string[];
  updated: string[];
  notes?: string[];
  rejected: { id?: string; errors: string[] }[];
  problems: Problem[];
}

export type ElementInput = Omit<Partial<Element>, 'provenance'> & { provenance?: Partial<Provenance> };

const MERGE_OBJECT_FIELDS = new Set(['assessment', 'provenance', 'extra']);

export function upsertElements(dir: string, inputs: ElementInput[], opts: { merge?: boolean; by?: 'agent' | 'human' } = {}): UpsertResult {
  const model = requireModel(dir);
  const merge = opts.merge ?? true;
  const res: UpsertResult = { created: [], updated: [], rejected: [], problems: [] };
  const keptSource: string[] = [];
  for (const input of inputs) {
    if (!input || typeof input.id !== 'string') {
      res.rejected.push({ errors: ['Every element needs an "id".'] });
      continue;
    }
    const existing = model.elements.get(input.id);
    let el: Element;
    if (existing && merge) {
      el = structuredClone(existing);
      for (const [k, v] of Object.entries(input)) {
        if (v === undefined) continue;
        if (v === null) {
          delete el[k];
          continue;
        }
        if (k === 'relations' && Array.isArray(v)) {
          const rels = [...(el.relations ?? [])];
          for (const r of v as Relation[]) {
            const i = rels.findIndex((x) => x.type === r.type && x.target === r.target);
            if (i < 0) {
              const prov = newRelationProvenance(r, existing, opts.by);
              rels.push(prov ? { ...r, provenance: prov } : r);
            }
            else if ((rels[i].mode ?? '') !== (r.mode ?? '') || r.provenance || r.description) {
              rels[i] = { ...rels[i], ...r, provenance: { ...(rels[i].provenance ?? {}), ...(r.provenance ?? {}) } };
            }
          }
          el.relations = rels;
        } else if (MERGE_OBJECT_FIELDS.has(k) && typeof v === 'object' && !Array.isArray(v)) {
          el[k] = { ...((el[k] as object) ?? {}), ...(v as object) };
        } else {
          el[k] = v;
        }
      }
      el.provenance = { ...defaultProvenance(existing.provenance, opts.by), ...(input.provenance ?? {}), updated: today() };
      if (!input.provenance?.by) el.provenance.by = opts.by ?? 'agent';
      // Structure (parent, level, tags) is not a new fact and needs no new source.
      const contentChanged = Object.keys(input).some((k) => !['id', 'type', 'relations', 'provenance', 'parent', 'level', 'tags'].includes(k));
      if (contentChanged && !input.provenance?.source) keptSource.push(input.id);
    } else {
      const type = (input.type ?? typeFromId(input.id)) as ElementType | undefined;
      if (!type || !isElementType(type)) {
        res.rejected.push({ id: input.id, errors: [`Cannot determine the type of "${input.id}". Give "type" (one of ${ELEMENT_TYPES.join(', ')}) or use a typed id prefix.`] });
        continue;
      }
      if (!input.name) {
        res.rejected.push({ id: input.id, errors: ['"name" is required when creating an element.'] });
        continue;
      }
      el = { ...(input as unknown as Element), type, provenance: defaultProvenance(input.provenance, opts.by) };
      if (Array.isArray(el.relations)) el.relations = el.relations.map((r) => {
        const prov = newRelationProvenance(r, el, opts.by);
        return prov ? { ...r, provenance: prov } : r;
      });
      for (const [k, v] of Object.entries(el)) if (v === null || v === undefined) delete el[k];
      if (type === 'capability' && el.level === undefined) {
        const parent = el.parent ? model.elements.get(el.parent) : undefined;
        el.level = parent?.type === 'capability' && typeof parent.level === 'number' ? parent.level + 1 : 1;
      }
    }
    const errs = checkElementStandalone(el);
    if (errs.length) {
      res.rejected.push({ id: input.id, errors: errs.map((e) => `${e.code} ${e.message}`) });
      continue;
    }
    writeElement(model, el);
    (existing ? res.updated : res.created).push(el.id);
  }
  res.problems = problemsForIds(model, [...res.created, ...res.updated]);
  if (keptSource.length) {
    res.notes = [`Fields changed without provenance.source, so the old source was kept for: ${keptSource.join(', ')}. Pass the source of new facts (a per-field basis may go in extra).`];
  }
  return res;
}

// ---------------- get / search ----------------

export function getElement(dir: string, id: string) {
  const model = requireModel(dir);
  const el = model.elements.get(id);
  if (!el) throw new MmeError(`Unknown element "${id}".`);
  const incoming = (incomingIndex(model).get(id) ?? []).map((r) => ({ ...r, source_name: model.elements.get(r.source)?.name, source_type: model.elements.get(r.source)?.type }));
  const children = (childIndex(model).get(id) ?? []).map((c) => ({ id: c, name: model.elements.get(c)?.name }));
  const outgoing = (el.relations ?? []).map((r) => {
    const t = model.elements.get(r.target);
    // For a value stream (or anything using capabilities) this shows the weak and important ones at a glance.
    const a = t?.type === 'capability' ? t.assessment : undefined;
    return { ...r, target_name: t?.name, target_type: t?.type, ...(a && (a.importance || a.maturity) ? { target_assessment: { importance: a.importance ?? 0, maturity: a.maturity ?? 0 } } : {}) };
  });
  // Outgoing relations are listed once, with target names, not again inside the element.
  const { relations: _rels, ...rest } = el;
  return { element: rest, outgoing, incoming, children };
}

export interface SearchInput {
  type?: string | string[];
  status?: Status | Status[];
  text?: string;
  parent?: string;
  tag?: string;
  limit?: number;
}

export function searchElements(dir: string, q: SearchInput) {
  const model = requireModel(dir);
  const types = q.type ? (Array.isArray(q.type) ? q.type : [q.type]) : undefined;
  const statuses = q.status ? (Array.isArray(q.status) ? q.status : [q.status]) : undefined;
  const text = q.text?.toLowerCase();
  const limit = q.limit ?? 50;
  const all = [...model.elements.values()].filter((e) => {
    if (types && !types.includes(e.type)) return false;
    if (statuses && !statuses.includes(e.provenance?.status)) return false;
    if (q.parent && e.parent !== q.parent) return false;
    if (q.tag && !(e.tags ?? []).includes(q.tag)) return false;
    if (text) {
      const hay = [e.id, e.name, e.description ?? '', ...(e.aliases ?? [])].join(' ').toLowerCase();
      if (!text.split(/\s+/).every((w) => hay.includes(w))) return false;
    }
    return true;
  });
  all.sort((a, b) => a.type.localeCompare(b.type) || (a.level ?? 0) - (b.level ?? 0) || a.id.localeCompare(b.id));
  return {
    total: all.length,
    returned: Math.min(limit, all.length),
    elements: all.slice(0, limit).map((e) => ({
      id: e.id,
      type: e.type,
      name: e.name,
      status: e.provenance?.status,
      confidence: e.provenance?.confidence,
      ...(e.parent ? { parent: e.parent } : {}),
      ...(e.level ? { level: e.level } : {}),
    })),
  };
}

// ---------------- delete ----------------

export function deleteElements(dir: string, ids: string[], cascade = false) {
  const model = requireModel(dir);
  const unknown = ids.filter((id) => !model.elements.has(id));
  if (unknown.length) throw new MmeError(`Unknown element(s): ${unknown.join(', ')}`);
  const children = childIndex(model);
  const toDelete = new Set(ids);
  if (cascade) {
    const stack = [...ids];
    while (stack.length) {
      const id = stack.pop()!;
      for (const c of children.get(id) ?? []) if (!toDelete.has(c)) (toDelete.add(c), stack.push(c));
    }
  }
  const referrers: { id: string; refers_to: string; how: string }[] = [];
  for (const el of model.elements.values()) {
    if (toDelete.has(el.id)) continue;
    for (const r of el.relations ?? []) if (toDelete.has(r.target)) referrers.push({ id: el.id, refers_to: r.target, how: r.type });
    if (el.parent && toDelete.has(el.parent)) referrers.push({ id: el.id, refers_to: el.parent, how: 'parent' });
    if (el.owner && toDelete.has(el.owner)) referrers.push({ id: el.id, refers_to: el.owner, how: 'owner' });
  }
  if (referrers.length && !cascade) {
    return { deleted: [], refused: true, reason: 'Other elements reference these ids. Remove the references or pass cascade: true (also deletes children and removes incoming relations).', referrers };
  }
  const cleaned: string[] = [];
  for (const el of [...model.elements.values()]) {
    if (toDelete.has(el.id)) continue;
    let changed = false;
    if (el.relations?.some((r) => toDelete.has(r.target))) {
      el.relations = el.relations.filter((r) => !toDelete.has(r.target));
      changed = true;
    }
    if (el.owner && toDelete.has(el.owner)) {
      delete el.owner;
      changed = true;
    }
    if (changed) {
      writeElement(model, el);
      cleaned.push(el.id);
    }
  }
  for (const id of toDelete) removeElement(model, id);
  return { deleted: [...toDelete], cleaned_references_in: cleaned };
}

// ---------------- link / unlink ----------------

export interface LinkInput {
  source: string;
  type: RelationType;
  target: string;
  mode?: AccessMode;
  description?: string;
  provenance?: Partial<Provenance>;
}

/**
 * Provenance for a new relation. Given provenance gets the defaults status proposed, by and updated.
 * Without provenance the relation inherits from its element, unless the element is no longer proposed:
 * then the relation is marked proposed, so it does not inherit a confirmation it never had.
 */
function newRelationProvenance(r: { provenance?: Partial<Provenance> }, owner: Element | undefined, by: 'agent' | 'human' = 'agent'): Partial<Provenance> | undefined {
  const ownerStatus = owner?.provenance?.status ?? 'proposed';
  if (!r.provenance || !Object.keys(r.provenance).length) {
    return ownerStatus === 'proposed' ? undefined : { status: 'proposed', by, updated: today() };
  }
  return { status: 'proposed', by, ...r.provenance, updated: r.provenance.updated ?? today() };
}

export function linkElements(dir: string, links: LinkInput[]) {
  const model = requireModel(dir);
  const added: LinkInput[] = [];
  const changed: LinkInput[] = [];
  const updatedRel: LinkInput[] = [];
  const changedFrom = new Map<LinkInput, string>();
  const existing: LinkInput[] = [];
  const rejected: (LinkInput & { reason: string })[] = [];
  const touched = new Set<string>();
  for (const l of links) {
    const s = model.elements.get(l.source);
    const t = model.elements.get(l.target);
    if (!s) { rejected.push({ ...l, reason: `Unknown source "${l.source}".` }); continue; }
    if (!t) { rejected.push({ ...l, reason: `Unknown target "${l.target}".` }); continue; }
    if (!(RELATION_TYPES as readonly string[]).includes(l.type)) { rejected.push({ ...l, reason: `Unknown relation type "${l.type}". Use one of ${RELATION_TYPES.join(', ')}.` }); continue; }
    if (!isRelationAllowed(l.type, s.type, t.type)) { rejected.push({ ...l, reason: `${l.type} is not allowed from ${s.type} to ${t.type}.` }); continue; }
    if (l.mode && l.type !== 'accesses') { rejected.push({ ...l, reason: '"mode" is only allowed on accesses relations.' }); continue; }
    if (l.mode && !(ACCESS_MODES as readonly string[]).includes(l.mode)) { rejected.push({ ...l, reason: `mode must be one of ${ACCESS_MODES.join(', ')}.` }); continue; }
    const rels = s.relations ?? [];
    const same = rels.find((r) => r.type === l.type && r.target === l.target);
    if (same && (same.mode ?? '') === (l.mode ?? '')) {
      // Present already: a new description or provenance updates it in place (keeps the relation).
      if (l.description || (l.provenance && Object.keys(l.provenance).length)) {
        if (l.description) same.description = l.description;
        if (l.provenance) same.provenance = { ...(same.provenance ?? {}), ...l.provenance, updated: today() };
        touched.add(s.id);
        updatedRel.push(l);
      } else existing.push(l);
      continue;
    }
    if (same) {
      // Same type and target, different mode: update the mode, keep the relation and its provenance.
      changedFrom.set(l, same.mode ?? 'none');
      if (l.mode) same.mode = l.mode;
      else delete same.mode;
      if (l.description) same.description = l.description;
      same.provenance = { ...(same.provenance ?? {}), ...(l.provenance ?? {}), updated: today() };
      touched.add(s.id);
      changed.push(l);
      continue;
    }
    const rel: Relation = { type: l.type, target: l.target };
    if (l.mode) rel.mode = l.mode;
    if (l.description) rel.description = l.description;
    const prov = newRelationProvenance(l, s);
    if (prov) rel.provenance = prov;
    s.relations = [...rels, rel];
    touched.add(s.id);
    added.push(l);
  }
  for (const id of touched) writeElement(model, model.elements.get(id)!);
  // Compact echo: one line per relation keeps large batches cheap for the caller's context.
  const line = (l: LinkInput) => `${l.source} ${l.type}${l.mode ? `(${l.mode})` : ''} ${l.target}`;
  return {
    added: added.map(line),
    ...(changed.length ? { mode_changed: changed.map((l) => `${line(l)} (was ${changedFrom.get(l)})`) } : {}),
    ...(updatedRel.length ? { updated: updatedRel.map(line) } : {}),
    already_present: existing.map(line),
    rejected: rejected.map((r) => ({ relation: line(r), reason: r.reason })),
    problems: problemsForIds(model, touched),
  };
}

export function unlinkElements(dir: string, links: { source: string; type: RelationType; target: string; mode?: AccessMode }[]) {
  const model = requireModel(dir);
  const removed: typeof links = [];
  const notFound: typeof links = [];
  const touched = new Set<string>();
  for (const l of links) {
    const s = model.elements.get(l.source);
    const before = s?.relations?.length ?? 0;
    if (s?.relations) s.relations = s.relations.filter((r) => !(r.type === l.type && r.target === l.target && (!l.mode || (r.mode ?? 'read') === l.mode)));
    if (s && (s.relations?.length ?? 0) < before) {
      removed.push(l);
      touched.add(s.id);
    } else notFound.push(l);
  }
  for (const id of touched) writeElement(model, model.elements.get(id)!);
  return { removed, not_found: notFound };
}

// ---------------- confirm / assess ----------------

export function confirmElements(dir: string, ids: string[], status: Status, source?: string, confidence?: Provenance['confidence'], includeRelations = false) {
  if (!(STATUSES as readonly string[]).includes(status)) throw new MmeError(`status must be one of ${STATUSES.join(', ')}`);
  const model = requireModel(dir);
  const updated: string[] = [];
  const unknown: string[] = [];
  for (const id of ids) {
    const el = model.elements.get(id);
    if (!el) { unknown.push(id); continue; }
    const prov = defaultProvenance(el.provenance);
    prov.status = status;
    prov.by = 'human';
    prov.updated = today();
    if (confidence) prov.confidence = confidence;
    else if (status !== 'proposed' && prov.confidence === 'low') prov.confidence = 'medium';
    if (source) prov.source = prov.source && prov.source !== source ? `${prov.source} | ${source}` : source;
    el.provenance = prov;
    if (includeRelations) {
      // The person confirmed the element together with its outgoing relations.
      for (const r of el.relations ?? []) {
        if (!r.provenance) continue; // inherits from the element
        r.provenance = { ...r.provenance, status, by: 'human', updated: today(), ...(source ? { source: r.provenance.source && r.provenance.source !== source ? `${r.provenance.source} | ${source}` : source } : {}) };
        if (status !== 'proposed' && r.provenance.confidence === 'low') r.provenance.confidence = confidence ?? 'medium';
      }
    }
    writeElement(model, el);
    updated.push(id);
  }
  return { updated, unknown, status };
}

export interface AssessInput {
  id: string;
  maturity?: number;
  importance?: number;
  criticality?: 'none' | 'low' | 'medium' | 'high';
  note?: string;
  confidence?: Confidence;
  source?: string;
}

export function assessCapabilities(dir: string, list: AssessInput[]) {
  const model = requireModel(dir);
  const updated: string[] = [];
  const rejected: { id: string; reason: string }[] = [];
  for (const a of list) {
    const el = model.elements.get(a.id);
    if (!el) { rejected.push({ id: a.id, reason: 'unknown id' }); continue; }
    if (el.type !== 'capability') { rejected.push({ id: a.id, reason: `only capabilities are assessed (this is a ${el.type})` }); continue; }
    const bad = (['maturity', 'importance'] as const).find((k) => {
      const v = a[k];
      return v !== undefined && !(Number.isInteger(v) && v >= 0 && v <= 5);
    });
    if (bad) { rejected.push({ id: a.id, reason: `${bad} must be an integer 0–5` }); continue; }
    const assessment = { ...(el.assessment ?? {}) };
    if (a.maturity !== undefined) assessment.maturity = a.maturity;
    if (a.importance !== undefined) assessment.importance = a.importance;
    if (a.criticality !== undefined) assessment.criticality = a.criticality;
    if (a.note !== undefined) assessment.note = a.note;
    if (a.confidence !== undefined) assessment.confidence = a.confidence;
    if (a.source !== undefined) assessment.source = a.source;
    el.assessment = assessment;
    el.provenance = { ...defaultProvenance(el.provenance), updated: today() };
    writeElement(model, el);
    updated.push(a.id);
  }
  return { updated, rejected, problems: problemsForIds(model, updated) };
}

// ---------------- progress ----------------

const QUESTION_PREFIX: Record<Phase, string> = {
  init: 'INIT', research: 'RES', identity: 'ID', capabilities: 'CAP', organisation: 'ORG',
  applications: 'APP', information: 'INF', 'value-streams': 'VS', review: 'REV',
};

export interface OpenQuestionInput {
  phase: Phase;
  text: string;
  to?: string;
  why?: string;
}

/**
 * Append open questions to open-questions.md in the model folder, under a section per phase,
 * numbered with the phase prefix (INIT-1, RES-1, ...). Used when nobody can answer during the run.
 */
export function addOpenQuestions(dir: string, questions: OpenQuestionInput[]): string[] {
  const file = join(dir, 'open-questions.md');
  let text = existsSync(file) ? readFileSync(file, 'utf8') : '# Open questions\n\nQuestions nobody could answer during the survey, grouped by phase and addressed to a role.\n';
  const ids: string[] = [];
  for (const q of questions) {
    if (!(PHASES as readonly string[]).includes(q.phase)) throw new MmeError(`Unknown phase "${q.phase}" for an open question.`);
    const prefix = QUESTION_PREFIX[q.phase];
    const used = [...text.matchAll(new RegExp(`\\b${prefix}-(\\d+)\\b`, 'g'))].map((m) => Number(m[1]));
    const id = `${prefix}-${(used.length ? Math.max(...used) : 0) + 1}`;
    const line = `- **${id}**${q.to ? ` (${q.to})` : ''} ${q.text.trim()}${q.why ? ` *Why:* ${q.why.trim()}` : ''}`;
    const lines = text.replace(/\s+$/, '').split('\n');
    const label = q.phase.replace('-', '[ -]');
    const head = lines.findIndex((l) => /^## /.test(l) && new RegExp(`\\b${label}\\b`, 'i').test(l));
    if (head < 0) {
      const n = PHASES.indexOf(q.phase) + 1;
      lines.push('', `## Phase ${n}: ${q.phase}`, '', line);
    } else {
      let end = lines.findIndex((l, i) => i > head && /^## /.test(l));
      if (end < 0) end = lines.length;
      while (end > head + 1 && lines[end - 1].trim() === '') end--;
      lines.splice(end, 0, line);
    }
    text = lines.join('\n') + '\n';
    ids.push(id);
  }
  writeFileSync(file, text);
  return ids;
}

export function updateProgress(
  dir: string,
  input: {
    phase?: Phase;
    phase_status?: PhaseStatus;
    answered?: string[];
    partly_answered?: Record<string, string>;
    note?: string;
    engagement?: Engagement;
    organisation?: Partial<Manifest['organisation']>;
    open_questions?: OpenQuestionInput[];
  },
) {
  const model = requireModel(dir);
  const added = input.open_questions?.length ? addOpenQuestions(model.dir, input.open_questions) : [];
  const m = model.manifest!;
  if (input.engagement) m.engagement = cleanEngagement({ ...(m.engagement ?? {}), ...input.engagement, scope: { ...(m.engagement?.scope ?? {}), ...(input.engagement.scope ?? {}) } });
  if (input.organisation) {
    for (const [k, v] of Object.entries(input.organisation)) {
      if (v === undefined || v === null || v === '' || k === 'name') continue;
      (m.organisation as Record<string, unknown>)[k] = v;
    }
  }
  m.progress ??= {};
  m.progress.phases ??= {};
  m.progress.answered_questions ??= [];
  if (input.phase) {
    if (!(PHASES as readonly string[]).includes(input.phase)) throw new MmeError(`Unknown phase "${input.phase}". Phases: ${PHASES.join(', ')}`);
    m.progress.phases[input.phase] = input.phase_status ?? 'in_progress';
  }
  for (const q of input.answered ?? []) if (!m.progress.answered_questions.includes(q)) m.progress.answered_questions.push(q);
  for (const [q, missing] of Object.entries(input.partly_answered ?? {})) {
    if (m.progress.answered_questions.includes(q)) continue;
    (m.progress.partly_answered ??= {})[q] = missing;
  }
  // A question answered in full is no longer partly answered.
  if (m.progress.partly_answered) {
    for (const q of m.progress.answered_questions) delete m.progress.partly_answered[q];
    if (!Object.keys(m.progress.partly_answered).length) delete m.progress.partly_answered;
  }
  if (input.note) (m.progress.log ??= []).push({ at: nowStamp(), note: input.note });
  writeManifest(model, m);
  const log = m.progress.log ?? [];
  return {
    progress: { ...m.progress, log: undefined, recent_log: log.slice(-3), log_entries: log.length },
    engagement: m.engagement ?? null,
    organisation: m.organisation,
    current_phase: currentPhase(model),
    ...(added.length ? { open_questions_added: added } : {}),
  };
}

// ---------------- status ----------------

export function modelStatus(dir: string) {
  const loaded = loadModel(dir);
  if (!loaded.manifest) {
    return {
      initialised: false as const,
      model_dir: loaded.dir,
      message: 'No map in this folder yet (no mme.yaml). Start with phase init: ask for organisation, scope and occasion, then call mme_init.',
      suggested_next_phase: 'init' as Phase,
    };
  }
  const model = loaded;
  const counts: Record<string, { total: number; proposed: number; confirmed: number; approved: number }> = {};
  for (const el of model.elements.values()) {
    const c = (counts[el.type] ??= { total: 0, proposed: 0, confirmed: 0, approved: 0 });
    c.total++;
    const s = el.provenance?.status;
    if (s === 'proposed' || s === 'confirmed' || s === 'approved') c[s]++;
  }
  const relations = [...model.elements.values()].reduce((n, e) => n + (e.relations?.length ?? 0), 0);
  const gaps = computeGaps(model);
  const coverage = computeCoverage(model, gaps);
  const validation = validateModel(model);
  const phases: Record<string, PhaseStatus> = {};
  for (const p of PHASES) phases[p] = model.manifest?.progress?.phases?.[p] ?? 'not_started';
  const gapCounts: Record<string, number> = {};
  for (const g of gaps) gapCounts[g.code] = (gapCounts[g.code] ?? 0) + 1;
  return {
    initialised: true as const,
    model_dir: model.dir,
    manifest: { name: model.manifest!.name, organisation: model.manifest!.organisation, occasion: model.manifest!.occasion ?? 'baseline', catalogs: model.manifest!.catalogs ?? [] },
    elements: model.elements.size,
    relations,
    counts,
    coverage,
    validation: { valid: validation.valid, errors: validation.errors.length, warnings: validation.warnings.length },
    gap_counts: gapCounts,
    top_gaps: gaps.filter((g) => g.severity !== 'info').slice(0, 10),
    phases,
    current_phase: currentPhase(model),
    suggested_next_phase: currentPhase(model),
    playbook: playbookForOccasion(model),
  };
}

// ---------------- catalogs ----------------

export function catalogAction(dir: string, input: { action: 'list' | 'show' | 'apply' | 'playbook'; catalog?: string; include?: string[]; max_level?: number; parents?: Record<string, string> }) {
  const ref = { dir };
  if (input.action === 'playbook') {
    const loaded = loadModel(dir);
    const books = listPlaybooks(loaded.manifest ? loaded : ref);
    const wanted = input.catalog ?? (loaded.manifest ? playbookForOccasion(loaded)?.id : undefined);
    if (!wanted) {
      return { playbooks: books.map((b) => ({ id: b.id, title: b.title, occasion: b.occasion ?? null })), hint: 'Pass catalog: <playbook id> to read one. The baseline occasion has no playbook.' };
    }
    const pb = books.find((b) => b.id === wanted || b.occasion === wanted);
    if (!pb) throw new MmeError(`Unknown playbook "${wanted}". Available: ${books.map((b) => b.id).join(', ')}`);
    return { id: pb.id, title: pb.title, occasion: pb.occasion ?? null, meta: pb.meta, content: pb.body.trim() };
  }
  if (input.action === 'list') {
    return {
      catalogs: listCapabilityCatalogs(ref).map((c) => {
        let count = 0;
        try { count = resolveCatalog(c.id, ref).length; } catch { /* ignore */ }
        return { id: c.id, name: c.name, version: c.version, extends: c.extends ?? null, description: c.description, capabilities_including_base: count };
      }),
    };
  }
  if (!input.catalog) throw new MmeError('"catalog" is required for show and apply.');
  const cat = getCapabilityCatalog(input.catalog, ref);
  if (!cat) throw new MmeError(`Unknown catalog "${input.catalog}". Use action "list".`);
  const maxLevel = input.max_level ?? 2;
  let flat = resolveCatalog(input.catalog, ref).filter((f) => f.level <= maxLevel);
  if (input.include?.length) {
    const keep = new Set<string>();
    const byParent = new Map<string, string[]>();
    for (const f of flat) if (f.parent) (byParent.get(f.parent) ?? byParent.set(f.parent, []).get(f.parent)!).push(f.id);
    const stack = [...input.include];
    while (stack.length) {
      const id = stack.pop()!;
      if (keep.has(id)) continue;
      keep.add(id);
      stack.push(...(byParent.get(id) ?? []));
    }
    flat = flat.filter((f) => keep.has(f.id));
  }
  if (input.action === 'show') {
    const lines = flat.map((f) => `${'  '.repeat(f.level - 1)}- ${f.id}: ${f.name}${f.description ? ` — ${f.description}` : ''}`);
    return { catalog: { id: cat.id, name: cat.name, version: cat.version, extends: cat.extends ?? null, license: cat.license }, count: flat.length, tree: lines.join('\n') };
  }
  // apply
  const model = requireModel(dir);
  const created: string[] = [];
  const skipped: string[] = [];
  // parents: place catalog entries (with their subtrees) under capabilities of the model.
  flat = flat.map((f) => ({ ...f }));
  const unplaced: string[] = [];
  for (const [id, parent] of Object.entries(input.parents ?? {})) {
    const f = flat.find((x) => x.id === id);
    const inModel = model.elements.get(parent);
    const pLevel = inModel ? (inModel.type === 'capability' ? Number(inModel.level) || 1 : 0) : flat.find((x) => x.id === parent)?.level ?? 0;
    if (!f || !pLevel) { unplaced.push(id); continue; }
    const delta = pLevel + 1 - f.level;
    const sub = new Set([id]);
    for (let grew = true; grew; ) {
      grew = false;
      for (const x of flat) if (x.parent && sub.has(x.parent) && !sub.has(x.id)) { sub.add(x.id); grew = true; }
    }
    for (const x of flat) if (sub.has(x.id)) x.level += delta;
    f.parent = parent;
  }
  flat = flat.filter((f) => f.level <= 3);
  const byId = new Map(flat.map((f) => [f.id, f]));
  for (const f of flat.sort((a, b) => a.level - b.level)) {
    if (model.elements.has(f.id)) { skipped.push(f.id); continue; }
    if (f.parent && !model.elements.has(f.parent) && !byId.has(f.parent)) { skipped.push(f.id); continue; }
    const el: Element = {
      id: f.id,
      type: 'capability',
      name: f.name,
      ...(f.description ? { description: f.description } : {}),
      ...(f.aliases?.length ? { aliases: f.aliases } : {}),
      ...(f.parent ? { parent: f.parent } : {}),
      level: f.level,
      catalog_ref: `${f.catalog}@${f.version}#${f.id}`,
      // A catalog entry is a template, not evidence that the organisation has the capability.
      provenance: { status: 'proposed', confidence: 'low', source: `catalog:${cat.id}@${cat.version}`, by: 'agent', updated: today() },
    };
    writeElement(model, el);
    created.push(f.id);
  }
  const m = model.manifest!;
  m.catalogs ??= [];
  if (!m.catalogs.includes(cat.id)) m.catalogs.push(cat.id);
  writeManifest(model, m);
  return {
    catalog: `${cat.id}@${cat.version}`,
    created: created.length,
    skipped_existing: skipped.length,
    created_ids: created,
    ...(unplaced.length ? { unplaced } : {}),
    next: 'All new capabilities are "proposed". Tailor them with the user: rename, merge, delete what does not apply, add what is missing, then confirm (mme_confirm) and assess (mme_assess).',
  };
}

export { ELEMENT_TYPES };
