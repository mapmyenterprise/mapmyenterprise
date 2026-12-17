import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { childIndex, loadModel } from './model.ts';
import { currentPhase, nextQuestions } from './analysis.ts';
import { addOpenQuestions, isOpen, loadOpenQuestions, recordAnswers, storedText } from './open-questions.ts';
import { assessCapabilities, updateProgress } from './ops.ts';
import type { Criticality, Element, Model, Phase } from './types.ts';
import { CRITICALITIES, PHASES, PHASE_TITLES, slugify, today } from './types.ts';

/**
 * Survey page: the open questions and capability ratings of a map as a form for people
 * who use neither an AI agent nor YAML. Answers are kept in survey/answers.json until they are imported.
 */
export const SURVEY_ANSWERS_FILE = join('survey', 'answers.json');

export interface SurveyOptions {
  phase?: Phase;
  /** Only questions addressed to this role. */
  to?: string;
  only?: 'questions' | 'ratings';
  /** Capability ids (with their subtrees) to rate. */
  include?: string[];
  max_level?: number;
  /** Also list capabilities that are rated already. */
  all?: boolean;
}

export interface SurveyQuestion {
  id: string;
  phase: Phase;
  text: string;
  to?: string;
  why?: string;
  proposal?: string;
  options?: string[];
  /** Names of elements the map already proposes as the answer. */
  known?: string[];
}

export interface SurveyRating {
  id: string;
  name: string;
  description?: string;
  group: string;
  current: RatingValues;
}

export interface RatingValues {
  importance?: number;
  maturity?: number;
  criticality?: Criticality;
  note?: string;
}

export interface SurveyPack {
  survey: 1;
  /** Identifies the map, so answers are not imported into another one. */
  key: string;
  name: string;
  organisation: string;
  language: string;
  generated: string;
  phases: { id: Phase; title: string }[];
  questions: SurveyQuestion[];
  ratings: SurveyRating[];
}

export const ANSWER_STATUSES = ['agree', 'own', 'unknown', 'later'] as const;
export type AnswerStatus = (typeof ANSWER_STATUSES)[number];

export interface QuestionAnswer {
  status?: AnswerStatus;
  options?: string[];
  text?: string;
  /** The proposal the person agreed to, as shown to them. */
  proposal?: string;
  /** Role of the person, when several people answer on the same page. */
  by?: string;
  at: string;
}

export interface RatingAnswer extends RatingValues {
  by?: string;
  at: string;
}

export interface SurveyAnswers {
  survey: 1;
  key: string;
  /** Role entered last; stands in for answers without one. */
  by?: string;
  by_at?: string;
  questions: Record<string, QuestionAnswer>;
  ratings: Record<string, RatingAnswer>;
}

function requireMap(dir: string): Model {
  const model = loadModel(dir);
  if (!model.manifest) throw new Error(`No model found in ${dir} (missing mme.yaml). Initialise one with mme_init / "mapmyenterprise init".`);
  return model;
}

/** Derived from organisation and map name, so a copy of the map on another machine has the same key. */
export function surveyKey(model: Model): string {
  const m = model.manifest!;
  return `${slugify(m.organisation.name) || 'map'}-${createHash('sha256').update(`${m.organisation.name}\n${m.name}\n${m.created ?? ''}`).digest('hex').slice(0, 8)}`;
}

// ---------------- what to ask ----------------

export function buildSurvey(dir: string, opts: SurveyOptions = {}): SurveyPack {
  const model = requireMap(dir);
  const m = model.manifest!;
  if (opts.phase && !PHASES.includes(opts.phase)) throw new Error(`Unknown phase "${opts.phase}". Phases: ${PHASES.join(', ')}`);
  if (opts.only && !['questions', 'ratings'].includes(opts.only)) throw new Error('only must be "questions" or "ratings".');
  const questions = opts.only === 'ratings' ? [] : surveyQuestions(model, opts);
  // Ratings belong to the capabilities phase; asking for another phase leaves them out.
  const wantRatings = opts.only === 'ratings' || (opts.only !== 'questions' && (!opts.phase || opts.phase === 'capabilities' || opts.phase === 'review'));
  const ratings = wantRatings ? surveyRatings(model, opts) : [];
  const used = new Set(questions.map((q) => q.phase));
  return {
    survey: 1,
    key: surveyKey(model),
    name: m.name,
    organisation: m.organisation.name,
    language: m.language ?? 'en',
    generated: today(),
    phases: PHASES.filter((p) => used.has(p)).map((id) => ({ id, title: PHASE_TITLES[id] })),
    questions,
    ratings,
  };
}

function surveyQuestions(model: Model, opts: SurveyOptions): SurveyQuestion[] {
  const answered = new Set(model.manifest!.progress?.answered_questions ?? []);
  const file = loadOpenQuestions(model.dir);
  const to = opts.to?.trim().toLowerCase();
  const open = file.filter((q) => isOpen(q, answered) && (!opts.phase || q.phase === opts.phase) && (!to || q.to?.toLowerCase() === to));
  const out: SurveyQuestion[] = open.map((q) => ({ id: q.id, phase: q.phase, text: q.text, to: q.to, why: q.why, proposal: q.proposal, options: q.options }));
  // The interview questions of the catalog: for the phase asked for, or when the map has no open questions of its own.
  if (!to && (opts.phase || !out.length)) {
    const phase = opts.phase ?? currentPhase(model);
    const inFile = new Set(file.map((q) => q.catalog).filter(Boolean));
    for (const q of nextQuestions(model, phase, 200).questions) {
      if (inFile.has(q.id)) continue;
      const known = (q as { proposals?: string[] }).proposals?.map((id) => model.elements.get(id)?.name ?? id);
      out.push({ id: q.id, phase, text: q.text, why: q.why, known });
    }
  }
  return out.sort((a, b) => PHASES.indexOf(a.phase) - PHASES.indexOf(b.phase));
}

/** Importance first; maturity is expected where importance is 3 or more (as gap check G05). */
const isRated = (e: Element) => !!e.assessment?.importance && (e.assessment.importance < 3 || !!e.assessment.maturity);

function surveyRatings(model: Model, opts: SurveyOptions): SurveyRating[] {
  const maxLevel = opts.max_level ?? 2;
  const children = childIndex(model);
  let keep: Set<string> | undefined;
  if (opts.include?.length) {
    keep = new Set();
    const stack = [...opts.include];
    const unknown = stack.filter((id) => model.elements.get(id)?.type !== 'capability');
    if (unknown.length) throw new Error(`Unknown capability: ${unknown.join(', ')}`);
    while (stack.length) {
      const id = stack.pop()!;
      if (keep.has(id)) continue;
      keep.add(id);
      stack.push(...(children.get(id) ?? []));
    }
  }
  const topOf = (e: Element): Element => {
    let cur = e;
    for (let i = 0; i < 5 && cur.parent && model.elements.has(cur.parent); i++) cur = model.elements.get(cur.parent)!;
    return cur;
  };
  const rows = [...model.elements.values()].filter((e) => {
    if (e.type !== 'capability' || e.lifecycle === 'retired' || (e.level ?? 1) > maxLevel) return false;
    if (keep && !keep.has(e.id)) return false;
    // Rate the parts, not the whole: a level 1 capability only when it has no children on the page.
    const hasParts = (children.get(e.id) ?? []).some((c) => (model.elements.get(c)?.level ?? 2) <= maxLevel);
    if ((e.level ?? 1) === 1 && hasParts) return false;
    return opts.all || !isRated(e);
  });
  return rows
    .map((e) => {
      const a = e.assessment ?? {};
      return {
        id: e.id,
        name: e.name,
        description: e.description,
        group: topOf(e).name,
        current: { importance: a.importance || undefined, maturity: a.maturity || undefined, criticality: a.criticality, note: a.note },
      };
    })
    .sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name));
}

// ---------------- answers ----------------

const QUESTION_ID = /^(?:[A-Z]{2,4}-\d{1,5}|q-[a-z0-9-]{1,100})$/;
const CAPABILITY_ID = /^cap-[a-z0-9-]{1,120}$/;
const TIME = /^\d{4}-\d{2}-\d{2}T[\d:.]{5,12}Z$/;

const text = (v: unknown, max: number): string | undefined => (typeof v === 'string' && v.trim() ? v.slice(0, max) : undefined);
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Answers come from a browser or from a file somebody sent: keep only what has the expected shape. */
export function cleanAnswers(raw: unknown): SurveyAnswers {
  if (!isObject(raw) || raw.survey !== 1 || typeof raw.key !== 'string') throw new Error('This is not a survey answers file (expected the JSON written by the survey page).');
  const out: SurveyAnswers = { survey: 1, key: raw.key.slice(0, 100), questions: {}, ratings: {} };
  const by = text(raw.by, 80);
  if (by) out.by = by.trim();
  if (typeof raw.by_at === 'string' && TIME.test(raw.by_at)) out.by_at = raw.by_at;
  for (const [id, v] of Object.entries(isObject(raw.questions) ? raw.questions : {})) {
    if (!QUESTION_ID.test(id) || !isObject(v) || typeof v.at !== 'string' || !TIME.test(v.at)) continue;
    const a: QuestionAnswer = { at: v.at };
    if (ANSWER_STATUSES.includes(v.status as AnswerStatus)) a.status = v.status as AnswerStatus;
    if (Array.isArray(v.options)) {
      const options = v.options.map((o) => text(o, 500)).filter((o): o is string => !!o).slice(0, 50);
      if (options.length) a.options = options;
    }
    a.text = text(v.text, 10_000);
    a.proposal = text(v.proposal, 10_000);
    a.by = text(v.by, 80);
    out.questions[id] = a;
  }
  const score = (v: unknown) => (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 5 ? (v as number) : undefined);
  for (const [id, v] of Object.entries(isObject(raw.ratings) ? raw.ratings : {})) {
    if (!CAPABILITY_ID.test(id) || !isObject(v) || typeof v.at !== 'string' || !TIME.test(v.at)) continue;
    out.ratings[id] = {
      at: v.at,
      importance: score(v.importance),
      maturity: score(v.maturity),
      criticality: CRITICALITIES.includes(v.criticality as Criticality) ? (v.criticality as Criticality) : undefined,
      note: text(v.note, 2_000),
      by: text(v.by, 80),
    };
  }
  return out;
}

/** Per question and rating the later change wins, so two tabs or an interrupted server lose nothing. */
export function mergeAnswers(a: SurveyAnswers | undefined, b: SurveyAnswers): SurveyAnswers {
  if (!a || a.key !== b.key) return b;
  const later = <T extends { at: string }>(x: Record<string, T>, y: Record<string, T>) => {
    const out = { ...x };
    for (const [id, v] of Object.entries(y)) if (!out[id] || v.at >= out[id].at) out[id] = v;
    return out;
  };
  const by = (b.by_at ?? '') >= (a.by_at ?? '') ? b : a;
  return { survey: 1, key: b.key, by: by.by, by_at: by.by_at, questions: later(a.questions, b.questions), ratings: later(a.ratings, b.ratings) };
}

export function readAnswers(dir: string): SurveyAnswers | undefined {
  const file = join(dir, SURVEY_ANSWERS_FILE);
  return existsSync(file) ? cleanAnswers(JSON.parse(readFileSync(file, 'utf8'))) : undefined;
}

export function saveAnswers(dir: string, answers: SurveyAnswers): SurveyAnswers {
  const file = join(dir, SURVEY_ANSWERS_FILE);
  const before = readAnswers(dir);
  // The map was renamed or the folder reused: keep the earlier answers next to the new file.
  if (before && before.key !== answers.key) renameSync(file, join(dirname(file), `answers-${slugify(before.key) || 'earlier'}.json`));
  const merged = mergeAnswers(before, answers);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, JSON.stringify(merged, null, 2) + '\n');
  renameSync(`${file}.tmp`, file);
  return merged;
}

// ---------------- import ----------------

export interface SurveyImport {
  dry_run: boolean;
  /** Answers to questions: recorded in open-questions.md, for the agent to work into the map. */
  answers: { id: string; question: string; answer: string; by?: string }[];
  /** Ratings: written to the capabilities. */
  ratings: { id: string; name: string; changes: string[]; by?: string }[];
  /** Already in the map or the file. */
  unchanged: number;
  /** The person does not know: ask somebody else. */
  unknown: { id: string; by?: string; note?: string }[];
  later: { id: string; by?: string; note?: string }[];
  skipped: { id: string; reason: string }[];
  next: string;
}

const localDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? today() : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function answerText(a: QuestionAnswer): string {
  const agreed = a.status === 'agree' ? a.proposal : undefined;
  return [agreed, a.options?.join('; '), a.text?.trim()].filter(Boolean).join(' – ');
}

/**
 * Bring answers into the map. Ratings are facts with a fixed field and are written directly.
 * Answers to questions are prose: they are recorded word for word under their question, and an agent
 * (or a person) turns them into elements. Importing the same file twice changes nothing.
 */
export function importAnswers(dir: string, raw: unknown, opts: { dry_run?: boolean; by?: string } = {}): SurveyImport {
  const model = requireMap(dir);
  const answers = cleanAnswers(raw);
  const key = surveyKey(model);
  if (answers.key !== key) throw new Error(`These answers belong to another map (${answers.key}, this map is ${key}).`);
  const dry = opts.dry_run ?? true;
  const person = (a: { by?: string }) => (opts.by ?? a.by ?? answers.by)?.trim() || undefined;
  const res: SurveyImport = { dry_run: dry, answers: [], ratings: [], unchanged: 0, unknown: [], later: [], skipped: [], next: '' };

  const file = loadOpenQuestions(dir);
  const catalog = new Map<string, { phase: Phase; text: string }>();
  for (const phase of PHASES) for (const q of nextQuestions(model, phase, 500).questions) catalog.set(q.id, { phase, text: q.text });
  const record: { id: string; text: string; date: string; by?: string }[] = [];
  const create: { phase: Phase; text: string; catalog: string }[] = [];
  for (const [id, a] of Object.entries(answers.questions)) {
    if (a.status === 'unknown' || a.status === 'later') {
      res[a.status].push({ id, by: person(a), note: [a.options?.join('; '), a.text?.trim()].filter(Boolean).join(' – ') || undefined });
      continue;
    }
    const answer = answerText(a);
    if (!answer) continue;
    const known = file.find((q) => q.id === id || q.catalog === id);
    const fromCatalog = known ? undefined : catalog.get(id);
    if (!known && !fromCatalog) { res.skipped.push({ id, reason: 'no such open question in this map' }); continue; }
    if (known?.answers.some((x) => x.text === storedText(answer))) { res.unchanged++; continue; }
    if (fromCatalog) create.push({ ...fromCatalog, catalog: id });
    record.push({ id: known?.id ?? id, text: answer, date: localDate(a.at), by: person(a) });
    res.answers.push({ id: known?.id ?? id, question: known?.text ?? fromCatalog!.text, answer, by: person(a) });
  }

  const assess: Parameters<typeof assessCapabilities>[1] = [];
  for (const [id, a] of Object.entries(answers.ratings)) {
    const el = model.elements.get(id);
    const given = (['importance', 'maturity', 'criticality', 'note'] as const).filter((k) => a[k] !== undefined);
    if (!given.length) continue;
    if (el?.type !== 'capability') { res.skipped.push({ id, reason: 'no such capability in this map' }); continue; }
    const now = el.assessment ?? {};
    const changed = given.filter((k) => (now[k] || undefined) !== a[k]);
    if (!changed.length) { res.unchanged++; continue; }
    res.ratings.push({ id, name: el.name, changes: changed.map((k) => `${k} ${now[k] || '–'} → ${a[k]}`), by: person(a) });
    assess.push({ id, ...Object.fromEntries(changed.map((k) => [k, a[k]])), confidence: 'medium', source: `Survey ${localDate(a.at)}${person(a) ? ` (${person(a)})` : ''}` });
  }

  if (!dry && (record.length || assess.length)) {
    if (create.length) {
      const ids = addOpenQuestions(dir, create);
      create.forEach((c, i) => {
        for (const r of record) if (r.id === c.catalog) r.id = ids[i];
        for (const r of res.answers) if (r.id === c.catalog) r.id = ids[i];
      });
    }
    recordAnswers(dir, record);
    if (assess.length) {
      const r = assessCapabilities(dir, assess);
      for (const x of r.rejected) res.skipped.push(x);
    }
    const people = [...new Set([...res.answers, ...res.ratings].map((x) => x.by).filter(Boolean))];
    updateProgress(dir, { note: `Survey answers imported${people.length ? ` (${people.join(', ')})` : ''}: ${record.length} answer(s), ${assess.length} rating(s).` });
  }
  res.next = dry
    ? 'Dry run, nothing written. Show the plan to the user, then import again to write it.'
    : res.answers.length
      ? `Work the recorded answers into the map: write elements with mme_upsert and mme_link (source: the answer's person and date), confirm what the person confirmed with mme_confirm, then mark ${res.answers.map((a) => a.id).join(', ')} answered with mme_progress.`
      : 'No new answers to work in.';
  return res;
}
