import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { join } from 'node:path';
import { ROOT, buildSampleModel } from './helpers.ts';
import { loadModel } from '../src/core/model.ts';
import { modelStatus, updateProgress } from '../src/core/ops.ts';
import { nextQuestions } from '../src/core/analysis.ts';
import { loadOpenQuestions, parseOpenQuestions, setProposals } from '../src/core/open-questions.ts';
import { buildSurvey, cleanAnswers, importAnswers, mergeAnswers, readAnswers, saveAnswers } from '../src/core/survey.ts';
import type { SurveyAnswers } from '../src/core/survey.ts';
import { renderSurveyHtml } from '../src/survey/page.ts';
import { SURVEY_JS } from '../src/survey/client.ts';
import { startSurveyServer } from '../src/survey/server.ts';
import { validateModel } from '../src/core/validate.ts';

const at = (s: number) => `2026-12-17T10:00:${String(s).padStart(2, '0')}.000Z`;

async function sampleWithQuestions() {
  const dir = await buildSampleModel();
  updateProgress(dir, {
    open_questions: [
      { phase: 'capabilities', text: 'Is field sales a capability of its own?', to: 'Head of Sales', why: 'Decides the split', proposal: 'Keep it inside **Sales**.', options: ['Keep it', 'Split | it'] },
      { phase: 'organisation', text: 'Who decides on prices?', to: 'CFO' },
    ],
  });
  return dir;
}
const answers = (dir: string, part: Partial<SurveyAnswers>): SurveyAnswers => ({ survey: 1, key: buildSurvey(dir).key, questions: {}, ratings: {}, ...part });

test('open-questions.md: both layouts are read, agent notes and raw answers are told apart', () => {
  const qs = parseOpenQuestions(`# Open questions

## Phase 1: init

- **INIT-1** (CEO) Who **sponsors** the map? *Why:* decides who confirms
- **INIT-2** Is the deadline fixed?
  *Why:* decides the order.
  *Answered 2026-12-15:* yes, end of March.
- **INIT-3** Which sites (all or one)?
  *Answer 2026-12-17, CEO:* All sites.

Notes that are not a question
- retail
- **XX-1** unknown prefix
`);
  assert.deepEqual(qs.map((q) => q.id), ['INIT-1', 'INIT-2', 'INIT-3']);
  assert.deepEqual([qs[0].to, qs[0].text, qs[0].why], ['CEO', 'Who sponsors the map?', 'decides who confirms']);
  assert.equal(qs[1].worked_in, true);
  assert.equal(qs[2].text, 'Which sites (all or one)?');
  assert.deepEqual(qs[2].answers, [{ label: '2026-12-17, CEO', text: 'All sites.' }]);
  assert.equal(qs[2].worked_in, false);
});

test('proposals and options are stored with the question and can be replaced', async () => {
  const dir = await sampleWithQuestions();
  const q = loadOpenQuestions(dir).find((x) => x.id === 'CAP-1')!;
  assert.deepEqual([q.proposal, q.options], ['Keep it inside Sales.', ['Keep it', 'Split / it']]);
  const r = setProposals(dir, [{ id: 'ORG-1', proposal: 'The CFO' }, { id: 'CAP-1', proposal: 'Split it' }, { id: 'ORG-9', proposal: 'x' }]);
  assert.deepEqual(r, { updated: ['ORG-1', 'CAP-1'], unknown: ['ORG-9'] });
  const after = loadOpenQuestions(dir);
  assert.equal(after.length, 2);
  assert.deepEqual([after[0].proposal, after[0].options, after[0].why], ['Split it', undefined, 'Decides the split']);
  assert.equal(after[1].proposal, 'The CFO');
});

test('survey content: open questions, filters, interview questions of a phase, unrated capabilities', async () => {
  const dir = await sampleWithQuestions();
  const all = buildSurvey(dir);
  assert.deepEqual(all.questions.map((q) => q.id), ['CAP-1', 'ORG-1']);
  // cap-sales has parts, cap-order-management is rated already
  assert.deepEqual(all.ratings.map((r) => [r.id, r.group]), [['cap-pricing', 'Sales']]);
  assert.deepEqual(buildSurvey(dir, { all: true }).ratings.map((r) => r.id), ['cap-order-management', 'cap-pricing']);
  assert.equal(buildSurvey(dir, { all: true }).ratings[0].current.importance, 5);
  assert.deepEqual(buildSurvey(dir, { to: 'head of sales', only: 'questions' }).questions.map((q) => q.id), ['CAP-1']);
  assert.deepEqual(buildSurvey(dir, { only: 'ratings' }).questions, []);
  assert.throws(() => buildSurvey(dir, { include: ['cap-nope'] }), /Unknown capability: cap-nope/);
  const identity = buildSurvey(dir, { phase: 'identity' });
  assert.ok(identity.questions.length > 0 && identity.questions.every((q) => q.phase === 'identity' && q.id.startsWith('q-')));
  assert.deepEqual(identity.ratings, []);
});

test('import: dry run writes nothing; answers are recorded, ratings written; twice changes nothing', async () => {
  const dir = await sampleWithQuestions();
  const catalogId = buildSurvey(dir, { phase: 'identity' }).questions[0].id;
  const given = answers(dir, {
    by: 'Managing Director',
    questions: {
      'CAP-1': { status: 'agree', proposal: 'Keep it inside Sales.', options: ['Keep it'], by: 'Head of Sales', at: at(1) },
      'ORG-1': { status: 'unknown', text: 'ask the board', at: at(2) },
      [catalogId]: { status: 'own', text: 'First line\n- **INIT-9** not a new question\n## nor a heading *Answered x:*', at: at(3) },
      'VS-7': { status: 'own', text: 'lost', at: at(4) },
    },
    ratings: { 'cap-pricing': { importance: 4, maturity: 2, note: 'manual', at: at(5) }, 'cap-order-management': { importance: 5, at: at(5) } },
  });
  const before = readFileSync(join(dir, 'open-questions.md'), 'utf8');
  const plan = importAnswers(dir, given);
  assert.equal(plan.dry_run, true);
  assert.deepEqual([plan.answers.length, plan.ratings.length, plan.unchanged], [2, 1, 1]);
  assert.deepEqual(plan.ratings[0].changes, ['importance – → 4', 'maturity – → 2', 'note – → manual']);
  assert.deepEqual(plan.unknown, [{ id: 'ORG-1', by: 'Managing Director', note: 'ask the board' }]);
  assert.deepEqual(plan.skipped.map((s) => s.id), ['VS-7']);
  assert.equal(readFileSync(join(dir, 'open-questions.md'), 'utf8'), before);

  const done = importAnswers(dir, given, { dry_run: false });
  assert.deepEqual(done.answers.map((a) => a.id), ['CAP-1', 'ID-1']);
  const qs = loadOpenQuestions(dir);
  assert.deepEqual(qs.map((q) => q.id).sort(), ['CAP-1', 'ID-1', 'ORG-1'], 'typed text cannot add questions');
  assert.deepEqual(qs.find((q) => q.id === 'CAP-1')!.answers, [{ label: '2026-12-17, Head of Sales', text: 'Keep it inside Sales. – Keep it' }]);
  const cat = qs.find((q) => q.id === 'ID-1')!;
  assert.deepEqual([cat.catalog, cat.worked_in, cat.answers.length], [catalogId, false, 1]);
  const a = loadModel(dir).elements.get('cap-pricing')!.assessment!;
  assert.deepEqual([a.importance, a.maturity, a.note, a.source, a.confidence], [4, 2, 'manual', 'Survey 2026-12-17 (Managing Director)', 'medium']);
  assert.equal(validateModel(loadModel(dir)).valid, true);

  // The next session sees what is left to do, and does not ask again.
  assert.deepEqual(modelStatus(dir), { ...modelStatus(dir), open_questions: { open: 1, answers_to_work_in: ['CAP-1', 'ID-1'] } });
  const next = nextQuestions(loadModel(dir), 'identity', 50).questions.find((q) => q.id === catalogId)! as { ask_as?: string; recorded_answers?: unknown[] };
  assert.equal(next.recorded_answers?.length, 1);
  assert.match(next.ask_as!, /do not ask again/);
  assert.ok(!buildSurvey(dir, { phase: 'identity' }).questions.some((q) => q.id === catalogId || q.id === 'ID-1'));

  const text = readFileSync(join(dir, 'open-questions.md'), 'utf8');
  const again = importAnswers(dir, given, { dry_run: false });
  assert.deepEqual([again.answers.length, again.ratings.length, again.unchanged], [0, 0, 4]);
  assert.equal(readFileSync(join(dir, 'open-questions.md'), 'utf8'), text);

  updateProgress(dir, { answered: ['CAP-1', catalogId] });
  assert.deepEqual((modelStatus(dir) as { open_questions?: unknown }).open_questions, { open: 1, answers_to_work_in: [] });
});

test('answers: foreign maps and broken input are refused, the later change wins', async () => {
  const dir = await sampleWithQuestions();
  assert.throws(() => importAnswers(dir, { ...answers(dir, {}), key: 'other-12345678' }), /belong to another map/);
  assert.throws(() => cleanAnswers({ hello: 1 }), /not a survey answers file/);
  const raw = JSON.parse(`{"survey":1,"key":"k","questions":{"__proto__":{"at":"${at(1)}"},"constructor":{"at":"${at(1)}"},"CAP-1":{"status":"hacked","text":7,"options":["a",3],"at":"${at(1)}"},"CAP-2":{"text":"no time"}},"ratings":{"cap-x":{"importance":9,"maturity":3,"at":"${at(1)}"}}}`);
  const c = cleanAnswers(raw);
  assert.deepEqual(Object.keys(c.questions), ['CAP-1']);
  assert.deepEqual([c.questions['CAP-1'].status, c.questions['CAP-1'].text, c.questions['CAP-1'].options], [undefined, undefined, ['a']]);
  assert.deepEqual([c.ratings['cap-x'].importance, c.ratings['cap-x'].maturity], [undefined, 3]);

  const one = answers(dir, { questions: { 'CAP-1': { status: 'own', text: 'new', at: at(9) }, 'ORG-1': { status: 'own', text: 'only here', at: at(1) } } });
  const two = answers(dir, { questions: { 'CAP-1': { status: 'own', text: 'old', at: at(3) } } });
  assert.equal(mergeAnswers(one, two).questions['CAP-1'].text, 'new');
  saveAnswers(dir, one);
  saveAnswers(dir, two);
  assert.deepEqual(Object.values(readAnswers(dir)!.questions).map((q) => q.text).sort(), ['new', 'only here']);
  // Another map in the same folder must not wipe the earlier answers.
  saveAnswers(dir, { ...two, key: 'renamed-00000000' });
  assert.equal(readdirSync(join(dir, 'survey')).length, 2);
});

test('survey page: self-contained, and model text cannot break out of the data block', async () => {
  const dir = await sampleWithQuestions();
  updateProgress(dir, { open_questions: [{ phase: 'init', text: 'Is </script><img src=x onerror=alert(1)> fine?' }] });
  for (const mode of ['server', 'file'] as const) {
    const html = renderSurveyHtml(buildSurvey(dir), mode);
    assert.equal(html.match(/<\/script>/g)!.length, 2);
    assert.ok(!html.includes('<img src=x'));
    assert.ok(!/(?:src|href)="https?:(?!\/\/mapmyenterprise\.com")/.test(html), 'loads nothing from other hosts');
    assert.equal(html.includes('id="download"'), mode === 'file');
  }
  assert.ok(!SURVEY_JS.includes('`') && !SURVEY_JS.includes('${') && !SURVEY_JS.includes('</script'));
  new Function(SURVEY_JS); // parses
});

const http = (port: number, opts: { method?: string; path?: string; headers?: Record<string, string>; body?: string }) =>
  new Promise<{ status: number; body: string }>((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, method: opts.method ?? 'GET', path: opts.path ?? '/', headers: opts.headers }, (res) => {
      let body = '';
      res.on('data', (d) => (body += d)).on('end', () => resolve({ status: res.statusCode!, body }));
    });
    req.on('error', reject);
    req.end(opts.body);
  });

test('survey server: saves answers, refuses other websites', async () => {
  const dir = await sampleWithQuestions();
  const s = await startSurveyServer(dir);
  try {
    assert.match((await http(s.port, {})).body, /Is field sales a capability/);
    assert.deepEqual(JSON.parse((await http(s.port, { path: '/answers' })).body), {});
    const body = JSON.stringify(answers(dir, { questions: { 'CAP-1': { status: 'own', text: 'Yes', at: at(1) } } }));
    const json = { 'content-type': 'application/json' };
    const post = (headers: Record<string, string>, b = body) => http(s.port, { method: 'POST', path: '/answers', headers, body: b });
    assert.equal((await post({ 'content-type': 'text/plain' })).status, 415);
    assert.equal((await post({ ...json, origin: 'https://evil.example' })).status, 403);
    assert.equal((await post({ ...json, origin: 'null' })).status, 403);
    assert.equal((await http(s.port, { path: '/answers', headers: { host: 'evil.example' } })).status, 403);
    assert.equal((await post(json, '{broken')).status, 400);
    assert.equal((await post(json, JSON.stringify({ survey: 1, key: 'other', questions: {} }))).status, 409);
    assert.ok(!existsSync(join(dir, 'survey')), 'nothing written so far');
    assert.equal((await post({ ...json, origin: `http://127.0.0.1:${s.port}` })).status, 200);
    assert.equal(JSON.parse((await http(s.port, { path: '/answers' })).body).questions['CAP-1'].text, 'Yes');
    assert.equal((await http(s.port, { path: '/../mme.yaml' })).status, 404);
    await assert.rejects(startSurveyServer(dir, {}, s.port), /already in use/);
  } finally {
    await s.close();
  }
});

test('CLI: survey open, page and import', async () => {
  const dir = await sampleWithQuestions();
  const cli = join(ROOT, 'src', 'cli', 'index.ts');
  const run = (...args: string[]) => spawnSync(process.execPath, [cli, 'survey', ...args, '--model', dir], { encoding: 'utf8' });
  const child = spawn(process.execPath, [cli, 'survey', '--model', dir]);
  try {
    const port = await new Promise<number>((resolve, reject) => {
      let text = '';
      child.stdout.on('data', (d) => {
        const m = /http:\/\/127\.0\.0\.1:(\d+)\//.exec((text += d));
        if (m) resolve(Number(m[1]));
      });
      child.on('exit', () => reject(new Error('survey ended early')));
    });
    assert.equal((await http(port, {})).status, 200);
  } finally {
    child.kill();
  }
  assert.match(run('import').stderr, /No answers found/);
  const page = run('page', '--to', 'CFO');
  assert.equal(page.status, 0, page.stderr);
  assert.match(readFileSync(join(dir, 'survey', 'survey.html'), 'utf8'), /Who decides on prices/);

  const file = join(dir, '..', 'sent-back.json');
  mkdirSync(join(dir, '..'), { recursive: true });
  writeFileSync(file, JSON.stringify(answers(dir, { questions: { 'ORG-1': { status: 'own', text: 'The CFO', at: at(1) } } })));
  assert.match(run('import', file).stdout, /ORG-1.*\n.*The CFO[\s\S]*Dry run/);
  const applied = run('import', file, '--by', 'CFO', '--apply');
  assert.match(applied.stdout, /Result: 1 answer/);
  assert.match(readFileSync(join(dir, 'open-questions.md'), 'utf8'), /\*Answer 2026-12-17, CFO:\* The CFO/);
  assert.equal(run('nonsense').status, 2);
});
