import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Phase } from './types.ts';
import { PHASES } from './types.ts';

/**
 * open-questions.md: questions nobody could answer during the survey, one list item per question.
 *
 *   - **CAP-3** (Head of Sales) Is field sales a capability of its own? *Why:* decides the L2 split
 *     *Proposal:* Keep it inside Sales.
 *     *Options:* Keep it | Split it
 *     *Answer 2026-12-17, Head of Sales:* Keep it inside Sales.
 *
 * "*Answer …:*" is a raw answer from a person that still has to be worked into the map.
 * "*Answered …:*" is the note of an agent that did so.
 */
export const OPEN_QUESTIONS_FILE = 'open-questions.md';

export const QUESTION_PREFIX: Record<Phase, string> = {
  init: 'INIT', research: 'RES', identity: 'ID', capabilities: 'CAP', organisation: 'ORG',
  applications: 'APP', information: 'INF', 'value-streams': 'VS', review: 'REV',
};

export interface OpenQuestionInput {
  phase: Phase;
  text: string;
  to?: string;
  why?: string;
  /** Suggested answer; a survey page offers it for one-click agreement. */
  proposal?: string;
  /** Possible answers to pick from. */
  options?: string[];
  /** Id of the catalog question this entry stands for. */
  catalog?: string;
}

export interface RecordedAnswer {
  /** Date and person as written, e.g. "2026-12-17, Head of Sales". */
  label: string;
  text: string;
}

export interface OpenQuestion {
  id: string;
  phase: Phase;
  text: string;
  to?: string;
  why?: string;
  proposal?: string;
  options?: string[];
  catalog?: string;
  /** Raw answers from people. */
  answers: RecordedAnswer[];
  /** An agent noted that the answer is in the map. */
  worked_in: boolean;
}

const ITEM = /^- \*\*([A-Z]+)-(\d+)\*\*\s*(.*)$/;
const MARKER = /(?:^|\s)\*(Why|Proposal|Options|Catalog question|Answered\b[^*\n]*|Answer\b[^*\n]*|Partly answered[^*\n]*):?\*/g;

const read = (dir: string): string | undefined => {
  const file = join(dir, OPEN_QUESTIONS_FILE);
  return existsSync(file) ? readFileSync(file, 'utf8') : undefined;
};

/** One line, so that text typed by a person cannot start a new list item, heading or field. */
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
/** Also neutralises the field markers of this file inside free text. */
const fieldText = (s: string) => oneLine(s).replace(/\*\*/g, '').replace(/\*/g, '∗');
const plain = (s: string) => oneLine(s.replace(/\*\*/g, '').replace(/`/g, ''));

interface Block {
  id: string;
  phase: Phase;
  start: number;
  /** Line after the last non-empty line of the item. */
  end: number;
}

function blocks(lines: string[]): Block[] {
  const byPrefix = new Map(Object.entries(QUESTION_PREFIX).map(([p, x]) => [x, p as Phase]));
  const out: Block[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = ITEM.exec(lines[i]);
    const phase = m && byPrefix.get(m[1]);
    if (!m || !phase) continue;
    let end = i + 1;
    // The item goes on while lines are indented or empty; any other line starts something new.
    while (end < lines.length && (/^\s+\S/.test(lines[end]) || lines[end].trim() === '')) end++;
    while (end > i + 1 && lines[end - 1].trim() === '') end--;
    out.push({ id: `${m[1]}-${m[2]}`, phase, start: i, end });
  }
  return out;
}

export function parseOpenQuestions(text: string): OpenQuestion[] {
  const lines = text.split('\n');
  const out: OpenQuestion[] = [];
  for (const b of blocks(lines)) {
    const body = [ITEM.exec(lines[b.start])![3], ...lines.slice(b.start + 1, b.end)].join('\n');
    const marks = [...body.matchAll(MARKER)];
    let head = body.slice(0, marks[0]?.index ?? body.length).trim();
    const q: OpenQuestion = { id: b.id, phase: b.phase, text: '', answers: [], worked_in: false };
    const to = /^\(([^()]{1,80})\)\s+(?=\S)/.exec(head);
    if (to) {
      q.to = to[1];
      head = head.slice(to[0].length);
    }
    q.text = plain(head);
    marks.forEach((m, i) => {
      const value = plain(body.slice(m.index + m[0].length, marks[i + 1]?.index ?? body.length));
      const key = m[1].replace(/:$/, '');
      if (key === 'Why') q.why = value;
      else if (key === 'Proposal') q.proposal = value;
      else if (key === 'Options') q.options = value.split('|').map((s) => s.trim()).filter(Boolean);
      else if (key === 'Catalog question') q.catalog = value;
      else if (key.startsWith('Answered')) q.worked_in = true;
      else if (key.startsWith('Answer')) q.answers.push({ label: key.slice('Answer'.length).trim(), text: value });
    });
    out.push(q);
  }
  return out;
}

export function loadOpenQuestions(dir: string): OpenQuestion[] {
  const text = read(dir);
  return text === undefined ? [] : parseOpenQuestions(text);
}

/** Nobody answered yet, neither in the file nor according to mme.yaml. */
export function isOpen(q: OpenQuestion, answered: ReadonlySet<string>): boolean {
  return !q.worked_in && !q.answers.length && !answered.has(q.id) && !(q.catalog && answered.has(q.catalog));
}

/** A person answered, but the question is not marked answered in mme.yaml yet. */
export function needsWorkIn(q: OpenQuestion, answered: ReadonlySet<string>): boolean {
  return !q.worked_in && q.answers.length > 0 && !answered.has(q.id) && !(q.catalog && answered.has(q.catalog));
}

/**
 * Append open questions, under a section per phase, numbered with the phase prefix (INIT-1, RES-1, ...).
 * Used when nobody can answer during the run.
 */
export function addOpenQuestions(dir: string, questions: OpenQuestionInput[]): string[] {
  let text = read(dir) ?? '# Open questions\n\nQuestions nobody could answer during the survey, grouped by phase and addressed to a role.\n';
  const ids: string[] = [];
  for (const q of questions) {
    if (!(PHASES as readonly string[]).includes(q.phase)) throw new Error(`Unknown phase "${q.phase}" for an open question.`);
    const prefix = QUESTION_PREFIX[q.phase];
    const used = [...text.matchAll(new RegExp(`\\b${prefix}-(\\d+)\\b`, 'g'))].map((m) => Number(m[1]));
    const id = `${prefix}-${(used.length ? Math.max(...used) : 0) + 1}`;
    const item = [`- **${id}**${q.to ? ` (${q.to})` : ''} ${q.text.trim()}${q.why ? ` *Why:* ${q.why.trim()}` : ''}`];
    if (q.catalog) item.push(`  *Catalog question:* ${q.catalog}`);
    item.push(...proposalLines(q));
    const lines = text.replace(/\s+$/, '').split('\n');
    const label = q.phase.replace('-', '[ -]');
    const head = lines.findIndex((l) => /^## /.test(l) && new RegExp(`\\b${label}\\b`, 'i').test(l));
    if (head < 0) {
      const n = PHASES.indexOf(q.phase) + 1;
      lines.push('', `## Phase ${n}: ${q.phase}`, '', ...item);
    } else {
      let end = lines.findIndex((l, i) => i > head && /^## /.test(l));
      if (end < 0) end = lines.length;
      while (end > head + 1 && lines[end - 1].trim() === '') end--;
      lines.splice(end, 0, ...item);
    }
    text = lines.join('\n') + '\n';
    ids.push(id);
  }
  writeFileSync(join(dir, OPEN_QUESTIONS_FILE), text);
  return ids;
}

function proposalLines(q: { proposal?: string; options?: string[] }): string[] {
  const out: string[] = [];
  if (q.proposal?.trim()) out.push(`  *Proposal:* ${fieldText(q.proposal)}`);
  const options = (q.options ?? []).map((o) => fieldText(o).replace(/\|/g, '/')).filter(Boolean);
  if (options.length) out.push(`  *Options:* ${options.join(' | ')}`);
  return out;
}

/** Add lines at the end of existing items; `drop` removes earlier lines of the same field. */
function extendItems(dir: string, add: { id: string; lines: string[]; drop?: RegExp }[]): void {
  const text = read(dir);
  if (text === undefined || !add.length) return;
  const lines = text.split('\n');
  for (const a of add) {
    const b = blocks(lines).find((x) => x.id === a.id);
    if (!b) continue;
    const kept = lines.slice(b.start + 1, b.end).filter((l) => !a.drop?.test(l));
    lines.splice(b.start + 1, b.end - b.start - 1, ...kept, ...a.lines);
  }
  writeFileSync(join(dir, OPEN_QUESTIONS_FILE), lines.join('\n'));
}

/** Set the suggested answer and options of existing questions (replaces earlier ones written by this tool). */
export function setProposals(dir: string, list: { id: string; proposal?: string; options?: string[] }[]): { updated: string[]; unknown: string[] } {
  const known = new Set(loadOpenQuestions(dir).map((q) => q.id));
  const ok = list.filter((p) => known.has(p.id));
  extendItems(dir, ok.map((p) => ({ id: p.id, lines: proposalLines(p), drop: /^\s+\*(Proposal|Options):\*/ })));
  return { updated: ok.map((p) => p.id), unknown: list.filter((p) => !known.has(p.id)).map((p) => p.id) };
}

/** Write answers of people under their questions. The answer is raw input: an agent still works it into the map. */
export function recordAnswers(dir: string, answers: { id: string; text: string; date: string; by?: string }[]): void {
  extendItems(dir, answers.map((a) => ({ id: a.id, lines: [`  *Answer ${a.date}${a.by ? `, ${fieldText(a.by).replace(/:/g, ' ')}` : ''}:* ${fieldText(a.text)}`] })));
}

/** The text as it reads back from the file; used to recognise an answer that is already recorded. */
export const storedText = (s: string) => plain(fieldText(s));
