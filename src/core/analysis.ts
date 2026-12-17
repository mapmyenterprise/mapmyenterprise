import { childIndex, incomingIndex } from './model.ts';
import { depthRank, loadQuestions, occasionDepth, playbookForOccasion } from './catalogs.ts';
import type { Question } from './catalogs.ts';
import { loadOpenQuestions, needsWorkIn } from './open-questions.ts';
import type { Depth, Element, ElementType, Facet, Model, Phase, Problem } from './types.ts';
import { FACET_OF, FACETS, PHASE_FACETS, PHASES } from './types.ts';

// ---------------- gaps ----------------

export interface Gap extends Problem {
  element: string;
}

/** Gap codes that count for the "connection" part of coverage (spec §6.2). */
const CONNECTION_CODES = new Set(['G01', 'G02', 'G03', 'G04', 'G06', 'G07', 'G09', 'G10', 'G11']);

/**
 * Element types that close a connection gap. Until the model holds at least one of them, the gap is
 * reported but does not lower coverage, so earlier phases are not marked down for later ones.
 */
const CLOSED_BY: Record<string, ElementType[]> = {
  G01: ['application', 'technology'],
  G02: ['org_unit', 'role', 'partner'],
  G03: ['application'],
  G04: ['org_unit', 'role', 'partner'],
  G07: ['capability'],
  G10: ['capability'],
};

export function computeGaps(model: Model): Gap[] {
  const gaps: Gap[] = [];
  const els = model.elements;
  const incoming = incomingIndex(model);
  const children = childIndex(model);
  const add = (code: string, severity: Gap['severity'], el: Element, message: string) => gaps.push({ code, severity, element: el.id, message });
  const inc = (id: string, type?: string) => (incoming.get(id) ?? []).filter((r) => !type || r.type === type);
  const descendants = (id: string): string[] => {
    const out: string[] = [];
    const stack = [...(children.get(id) ?? [])];
    while (stack.length) {
      const c = stack.pop()!;
      out.push(c);
      stack.push(...(children.get(c) ?? []));
    }
    return out;
  };

  for (const el of els.values()) {
    const prov = el.provenance ?? ({} as Element['provenance']);
    switch (el.type) {
      case 'capability': {
        const kids = children.get(el.id) ?? [];
        if (kids.length === 0) {
          const supported = inc(el.id, 'supports').some((r) => {
            const s = els.get(r.source);
            return s && (s.type === 'application' || s.type === 'technology');
          });
          if (!supported) add('G01', 'warning', el, `Leaf capability "${el.name}" has no supporting application or technology.`);
        }
        if (el.level === 1) {
          const ids = [el.id, ...descendants(el.id)];
          const owned = ids.some((id) => inc(id, 'responsible_for').length > 0 || !!els.get(id)?.owner);
          if (!owned) add('G04', 'warning', el, `Level-1 capability "${el.name}" has no responsible org unit, role or partner.`);
        }
        const owners = inc(el.id, 'responsible_for').length + (el.owner ? 1 : 0);
        if (owners > 1) add('G14', 'info', el, `Capability "${el.name}" has ${owners} responsible owners; the method expects one accountable owner (others contribute).`);
        const a = el.assessment ?? {};
        if (!a.importance) add('G05', 'info', el, `Capability "${el.name}" is not assessed (importance 1–5, then maturity where importance is 3 or more).`);
        else if (!a.maturity && a.importance >= 3) add('G05', 'info', el, `Capability "${el.name}" has importance ${a.importance} but no maturity.`);
        if (a.maturity && a.importance && a.importance - a.maturity >= 2 && a.criticality === 'high') {
          add('G13', 'warning', el, `High gap: "${el.name}" importance ${a.importance}, maturity ${a.maturity}, criticality high.`);
        }
        break;
      }
      case 'application': {
        const internalOwner = inc(el.id, 'responsible_for').some((r) => {
          const t = els.get(r.source)?.type;
          return t === 'org_unit' || t === 'role';
        });
        if (!el.owner && !internalOwner) add('G02', 'warning', el, `Application "${el.name}" has no business owner (set owner or link an org unit or role with responsible_for; a vendor does not count).`);
        if (!el.disposition || !el.lifecycle) {
          const missing = [!el.disposition && 'disposition (tolerate/invest/migrate/eliminate)', !el.lifecycle && 'lifecycle'].filter(Boolean).join(' and ');
          add('G09', 'info', el, `Application "${el.name}" has no ${missing}.`);
        }
        break;
      }
      case 'information_object': {
        const masters = inc(el.id, 'accesses').filter((r) => r.mode === 'master' && els.get(r.source)?.type === 'application');
        if (!masters.length) add('G03', 'warning', el, `Information object "${el.name}" has no master system (application with accesses mode: master).`);
        if (masters.length > 1) add('G16', 'warning', el, `Information object "${el.name}" has ${masters.length} master systems (${masters.map((r) => r.source).join(', ')}): a conflict to resolve or to explain in the description.`);
        // An external owner (a franchisor or partner that governs the data) counts as data owner.
        const dataOwner = !!el.owner || inc(el.id, 'responsible_for').some((r) => ['org_unit', 'role', 'partner'].includes(els.get(r.source)?.type ?? ''));
        if (!dataOwner) add('G17', 'info', el, `Information object "${el.name}" has no data owner (org unit, role or governing partner with responsible_for).`);
        break;
      }
      case 'goal': {
        const kind = (el.kind as string) ?? 'goal';
        if (kind !== 'purpose' && kind !== 'principle') {
          const ids = [el.id, ...descendants(el.id)];
          if (!ids.some((id) => inc(id, 'contributes_to').length > 0)) add('G06', 'info', el, `Goal "${el.name}" has nothing contributing to it.`);
        }
        break;
      }
      case 'value_stream': {
        const stages = Array.isArray(el.stages) ? el.stages : [];
        const usesCap = (el.relations ?? []).some((r) => r.type === 'uses' && els.get(r.target)?.type === 'capability');
        if (!stages.length || !usesCap) {
          add('G07', 'info', el, `Value stream "${el.name}" ${!stages.length ? 'has no stages' : ''}${!stages.length && !usesCap ? ' and ' : ''}${!usesCap ? 'uses no capability' : ''}.`);
        }
        break;
      }
      case 'customer_segment': {
        const used = (el.relations ?? []).filter((r) => r.type === 'uses').map((r) => els.get(r.target)?.type);
        const missing = [!used.includes('channel') && 'channel', !used.includes('product') && 'product'].filter(Boolean);
        if (missing.length) add('G18', 'info', el, `Customer segment "${el.name}" uses no ${missing.join(' and no ')}.`);
        break;
      }
      case 'product': {
        const enabled = inc(el.id, 'enables').some((r) => els.get(r.source)?.type === 'capability');
        if (!enabled) add('G10', 'info', el, `Product "${el.name}" has no enabling capability.`);
        break;
      }
    }
    if (prov.status === 'proposed') add('G08', 'info', el, `"${el.name}" is still proposed (not confirmed by a human).`);
    const fromCatalog = typeof prov.source === 'string' && prov.source.startsWith('catalog:');
    // An idea is low-confidence by nature: the review ranks it, it is not to be verified or removed.
    const idea = el.type === 'initiative' && el.state === 'idea';
    if (prov.status === 'proposed' && prov.confidence === 'low' && !fromCatalog && !idea) add('G12', 'warning', el, `"${el.name}" is proposed with low confidence; verify or remove.`);
    const isPurpose = el.type === 'goal' && ['purpose', 'principle'].includes((el.kind as string) ?? 'goal');
    const hasAny = (el.relations?.length ?? 0) > 0 || (incoming.get(el.id)?.length ?? 0) > 0 || !!el.parent || (children.get(el.id)?.length ?? 0) > 0;
    if (!hasAny && !isPurpose) add('G11', 'info', el, `"${el.name}" is not connected to anything (orphan).`);
    const weak = (el.relations ?? []).filter((r) => (r.provenance?.status ?? 'proposed') === 'proposed' && r.provenance?.confidence === 'low');
    if (weak.length) {
      const list = weak.map((r) => `${r.type} ${r.target}`).join(', ');
      add('G15', 'info', el, `"${el.name}" has ${weak.length} proposed relation(s) with low confidence: ${list}. Verify or remove.`);
    }
  }
  const sevRank = { error: 0, warning: 1, info: 2 } as const;
  return gaps.sort((a, b) => sevRank[a.severity] - sevRank[b.severity] || a.code.localeCompare(b.code) || a.element.localeCompare(b.element));
}

// ---------------- coverage ----------------

/** Checks that cannot find anything yet because the data they need is missing. */
export function gapCaveats(model: Model): string[] {
  const caps = [...model.elements.values()].filter((e) => e.type === 'capability');
  const important = caps.filter((e) => (e.assessment?.importance ?? 0) >= 3);
  const blind = important.filter((e) => !e.assessment?.maturity || !e.assessment?.criticality);
  const out: string[] = [];
  if (caps.length && blind.length) {
    out.push(`G13 (high gap) cannot be evaluated for ${blind.length} of ${important.length} capabilities with importance 3 or more: maturity or criticality is missing. An empty G13 list does not mean there are no weak, critical capabilities.`);
  }
  return out;
}

export interface FacetCoverage {
  score: number;
  elements: number;
  confirmed: number;
  depth: Depth;
  presence: number;
  confirmation: number;
  connection: number;
  /** Gap codes (with counts) that lower the connection part, e.g. { G03: 14 } */
  connection_gaps: Record<string, number>;
  /** Mean of presence and connection: the agent's part, before people confirm (shows progress of unattended runs). */
  draft: number;
  /** Capabilities only: share (0-100) with an importance score. */
  assessed?: number;
  /** Capabilities only: how many have an importance score. */
  assessed_count?: number;
  /** Capabilities only: how many have importance 3 or more but no maturity yet. */
  maturity_missing?: number;
}

export interface Coverage {
  overall: number;
  /** Mean of the facets' draft scores (presence and connection, without confirmation). */
  draft: number;
  facets: Partial<Record<Facet, FacetCoverage>>;
}

const MIN_ELEMENTS: Record<Depth, number> = { none: 0, light: 1, standard: 3, deep: 5 };

export function computeCoverage(model: Model, gaps: Gap[] = computeGaps(model)): Coverage {
  const depth = occasionDepth(model);
  const present = new Set([...model.elements.values()].map((e) => e.type));
  const counts = (code: string) => {
    if (!CONNECTION_CODES.has(code)) return false;
    const closers = CLOSED_BY[code];
    return !closers || closers.some((t) => present.has(t));
  };
  const failing = new Set(gaps.filter((g) => counts(g.code)).map((g) => g.element));
  const facets: Partial<Record<Facet, FacetCoverage>> = {};
  const scores: number[] = [];
  const drafts: number[] = [];
  for (const f of FACETS) {
    const d = depth[f];
    if (d === 'none') continue;
    const els = [...model.elements.values()].filter((e) => FACET_OF[e.type as ElementType] === f);
    const n = els.length;
    const confirmed = els.filter((e) => e.provenance?.status === 'confirmed' || e.provenance?.status === 'approved').length;
    const presence = Math.min(100, (n / MIN_ELEMENTS[d]) * 100);
    const confirmation = n ? (confirmed / n) * 100 : 0;
    const connection = n ? (els.filter((e) => !failing.has(e.id)).length / n) * 100 : 0;
    const score = Math.round((presence + confirmation + connection) / 3);
    // Which gap checks pull the connection part down, so the score explains itself.
    const ids = new Set(els.map((e) => e.id));
    const open: Record<string, number> = {};
    for (const g of gaps) if (counts(g.code) && g.element && ids.has(g.element)) open[g.code] = (open[g.code] ?? 0) + 1;
    const draft = Math.round((presence + connection) / 2);
    drafts.push(draft);
    facets[f] = { score, draft, elements: n, confirmed, depth: d, presence: Math.round(presence), confirmation: Math.round(confirmation), connection: Math.round(connection), connection_gaps: open };
    if (f === 'capabilities') {
      // Assessment is reported next to the score, not inside "connection".
      const caps = els.filter((e) => e.type === 'capability');
      const scored = caps.filter((e) => (e.assessment?.importance ?? 0) > 0).length;
      facets[f]!.assessed = caps.length ? Math.round((scored / caps.length) * 100) : 0;
      facets[f]!.assessed_count = scored;
      facets[f]!.maturity_missing = caps.filter((e) => (e.assessment?.importance ?? 0) >= 3 && !e.assessment?.maturity).length;
    }
    scores.push(score);
  }
  const overall = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
  const draft = drafts.length ? Math.round(drafts.reduce((a, b) => a + b, 0) / drafts.length) : 0;
  return { overall, draft, facets };
}

// ---------------- impact ----------------

export interface ImpactEntry {
  id: string;
  type: string;
  name: string;
  distance: number;
  via: string;
}

/**
 * Dependency semantics: an edge "X depends on Y".
 *  A supports B -> B depends on A; A runs_on B -> A depends on B; A uses B -> A depends on B;
 *  A accesses B -> A depends on B; A enables B -> B depends on A; A contributes_to B -> B depends on A;
 *  A responsible_for B -> B depends on A; A changes B -> B depends on A; A part_of B -> B depends on A;
 *  parent P of child C -> P depends on C.
 */
function dependencyEdges(model: Model): { from: string; to: string; via: string }[] {
  const edges: { from: string; to: string; via: string }[] = [];
  for (const el of model.elements.values()) {
    for (const r of el.relations ?? []) {
      if (!model.elements.has(r.target)) continue;
      const forward = ['runs_on', 'uses', 'accesses'].includes(r.type);
      if (forward) edges.push({ from: el.id, to: r.target, via: r.type });
      else edges.push({ from: r.target, to: el.id, via: r.type });
    }
    if (el.parent && model.elements.has(el.parent)) edges.push({ from: el.parent, to: el.id, via: 'parent' });
  }
  return edges;
}

export function computeImpact(model: Model, id: string, maxDepth = 3) {
  const root = model.elements.get(id);
  if (!root) throw new Error(`Unknown element "${id}".`);
  const edges = dependencyEdges(model);
  const dependsOn = new Map<string, { to: string; via: string }[]>();
  const dependents = new Map<string, { from: string; via: string }[]>();
  for (const e of edges) {
    (dependsOn.get(e.from) ?? dependsOn.set(e.from, []).get(e.from)!).push({ to: e.to, via: e.via });
    (dependents.get(e.to) ?? dependents.set(e.to, []).get(e.to)!).push({ from: e.from, via: e.via });
  }
  const bfs = (next: (n: string) => { id: string; via: string }[]): ImpactEntry[] => {
    const seen = new Map<string, ImpactEntry>();
    let frontier = [id];
    for (let d = 1; d <= maxDepth && frontier.length; d++) {
      const nf: string[] = [];
      for (const n of frontier) {
        for (const m of next(n)) {
          if (m.id === id || seen.has(m.id)) continue;
          const el = model.elements.get(m.id)!;
          seen.set(m.id, { id: m.id, type: el.type, name: el.name, distance: d, via: m.via });
          nf.push(m.id);
        }
      }
      frontier = nf;
    }
    return [...seen.values()];
  };
  const affected = bfs((n) => (dependents.get(n) ?? []).map((x) => ({ id: x.from, via: x.via })));
  const depends = bfs((n) => (dependsOn.get(n) ?? []).map((x) => ({ id: x.to, via: x.via })));
  const group = (list: ImpactEntry[]) => {
    const g: Record<string, ImpactEntry[]> = {};
    for (const e of list.sort((a, b) => a.distance - b.distance || a.id.localeCompare(b.id))) (g[e.type] ??= []).push(e);
    return g;
  };
  return {
    element: { id: root.id, type: root.type, name: root.name },
    max_depth: maxDepth,
    affected_if_changed_or_failing: group(affected),
    depends_on: group(depends),
    counts: { affected: affected.length, depends_on: depends.length },
  };
}

// ---------------- phases and questions ----------------

export function currentPhase(model: Model): Phase {
  const phases = model.manifest?.progress?.phases ?? {};
  for (const p of PHASES) {
    const s = phases[p];
    // ready_for_review: the agent's work is complete, only human confirmation is missing.
    if (s !== 'done' && s !== 'skipped' && s !== 'ready_for_review') return p;
  }
  return 'review';
}

function matchesSkip(model: Model, cond: Record<string, unknown> | undefined): Element[] {
  if (!cond || typeof cond !== 'object') return [];
  const { type, ...rest } = cond as { type?: string } & Record<string, unknown>;
  const found: Element[] = [];
  for (const el of model.elements.values()) {
    if (type && el.type !== type) continue;
    let ok = true;
    for (const [k, v] of Object.entries(rest)) {
      const actual = k === 'kind' && el.type === 'goal' && el.kind === undefined ? 'goal' : el[k];
      if (actual !== v) {
        ok = false;
        break;
      }
    }
    if (ok) found.push(el);
  }
  return found;
}

export function nextQuestions(model: Model, phase?: Phase, limit = 5) {
  const p = phase ?? currentPhase(model);
  const note = model.manifest ? undefined : 'No map yet (no mme.yaml): questions are filtered for the occasion "baseline" until mme_init records the real occasion.';
  const occasion = model.manifest?.occasion ?? 'baseline';
  const depth = occasionDepth(model);
  const facets = PHASE_FACETS[p];
  const phaseDepth: Depth = facets.length
    ? (facets.map((f) => depth[f]).sort((a, b) => depthRank(b) - depthRank(a))[0] ?? 'standard')
    : 'standard';
  const answered = new Set(model.manifest?.progress?.answered_questions ?? []);
  const partly = model.manifest?.progress?.partly_answered ?? {};
  // Catalog questions that a person answered on a survey page, not worked into the map yet.
  const recorded = new Map(loadOpenQuestions(model.dir).filter((q) => q.catalog && needsWorkIn(q, answered)).map((q) => [q.catalog!, q]));
  const all = loadQuestions(p, model);
  const open: (Question & { proposals?: string[] })[] = [];
  const skippedIds: string[] = [];
  for (const q of all) {
    if (answered.has(q.id)) continue;
    const occ = q.occasions ?? ['all'];
    if (!occ.includes('all') && !occ.includes(occasion)) continue;
    if (depthRank(q.depth ?? 'light') > depthRank(phaseDepth)) continue;
    const known = matchesSkip(model, q.skip_if_exists);
    // Skip only what a person confirmed. Proposals keep the question open as a confirmation question.
    if (known.some((e) => e.provenance?.status === 'confirmed' || e.provenance?.status === 'approved')) {
      skippedIds.push(q.id);
      continue;
    }
    open.push(known.length ? { ...q, proposals: known.slice(0, 8).map((e) => e.id) } : q);
  }
  return {
    phase: p,
    occasion,
    depth: phaseDepth,
    total_in_catalog: all.length,
    answered: all.filter((q) => answered.has(q.id)).length,
    skipped_already_known: skippedIds.length,
    skipped_ids: skippedIds,
    open_count: open.length,
    questions: open.slice(0, limit).map((q) => ({
      id: q.id,
      text: q.text,
      why: q.why,
      creates: q.creates,
      follow_ups: q.follow_ups,
      ...(partly[q.id] ? { still_missing: partly[q.id] } : {}),
      ...(q.proposals ? { proposals: q.proposals, ask_as: 'confirmation: show the proposals and ask to confirm or correct them' } : {}),
      ...(recorded.has(q.id)
        ? { recorded_answers: recorded.get(q.id)!.answers, ask_as: `do not ask again: work the recorded answer into the map, then mark ${recorded.get(q.id)!.id} and ${q.id} answered` }
        : {}),
    })),
    playbook: playbookForOccasion(model),
    ...(note ? { note } : {}),
    hint:
      open.length === 0
        ? `No open questions for phase ${p}. Review the gaps (mme_gaps) and mark the phase done with mme_progress.`
        : 'Only ask what documents and the model cannot answer. After an answer: write elements with mme_upsert, then mark the question answered with mme_progress.',
  };
}
