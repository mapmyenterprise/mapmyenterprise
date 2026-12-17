#!/usr/bin/env node
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { mcpLaunch, packageRoot, packageVersion, resolveModelDir, skillsDir, isDir } from '../core/paths.ts';
import { loadModel } from '../core/model.ts';
import { validateModel } from '../core/validate.ts';
import { computeCoverage, computeGaps } from '../core/analysis.ts';
import { catalogAction, initModel, modelStatus } from '../core/ops.ts';
import { importTable } from '../core/importer.ts';
import { exportModel } from '../export/index.ts';
import { SURVEY_ANSWERS_FILE, buildSurvey, importAnswers } from '../core/survey.ts';
import type { SurveyOptions } from '../core/survey.ts';
import { renderSurveyHtml } from '../survey/page.ts';
import { startSurveyServer } from '../survey/server.ts';
import type { ElementType, Phase, Problem } from '../core/types.ts';
import { COMMANDS, commandHelp } from './help.ts';

const MAIN_HELP = () => `/mapmyenterprise ${packageVersion()} – map your enterprise in days, not months.

Usage: mapmyenterprise <command> [options]     (alias: mme)

Commands:
${COMMANDS.map((c) => `  ${c.name.padEnd(10)} ${c.summary}`).join('\n')}

Run "mapmyenterprise <command> --help" for details.
Docs: https://mapmyenterprise.com · Source: https://github.com/mapmyenterprise/mme`;

// Exit quietly when the output pipe closes early (e.g. "| head").
process.stdout.on('error', (e: NodeJS.ErrnoException) => {
  if (e.code === 'EPIPE') process.exit(0);
  throw e;
});

const out = (s: string) => process.stdout.write(s.endsWith('\n') ? s : s + '\n');
const err = (s: string) => process.stderr.write(s.endsWith('\n') ? s : s + '\n');

function fmtProblem(p: Problem): string {
  return `  ${p.code} ${p.severity.padEnd(7)} ${p.element ?? p.file ?? ''}${p.file && p.element ? ` (${p.file})` : ''}: ${p.message}`;
}

function bar(score: number): string {
  const n = Math.round(score / 10);
  return '█'.repeat(n) + '░'.repeat(10 - n);
}

async function main(argv: string[]): Promise<number> {
  const [cmd, ...rest] = argv;
  if (!cmd || cmd === '--help' || cmd === '-h' || cmd === 'help') {
    out(MAIN_HELP());
    return 0;
  }
  if (cmd === '--version' || cmd === '-v' || cmd === 'version') {
    out(packageVersion());
    return 0;
  }
  const def = COMMANDS.find((c) => c.name === cmd);
  if (!def) {
    err(`Unknown command "${cmd}".\n`);
    err(MAIN_HELP());
    return 2;
  }
  if (rest.includes('--help') || rest.includes('-h')) {
    out(commandHelp(def));
    return 0;
  }
  const { values, positionals } = parseArgs({
    args: rest,
    allowPositionals: true,
    strict: true,
    options: {
      model: { type: 'string' },
      json: { type: 'boolean' },
      strict: { type: 'boolean' },
      all: { type: 'boolean' },
      org: { type: 'string' },
      industry: { type: 'string' },
      size: { type: 'string' },
      country: { type: 'string' },
      website: { type: 'string' },
      occasion: { type: 'string' },
      catalog: { type: 'string', multiple: true },
      force: { type: 'boolean' },
      'max-level': { type: 'string' },
      include: { type: 'string' },
      type: { type: 'string' },
      map: { type: 'string', multiple: true },
      source: { type: 'string' },
      apply: { type: 'boolean' },
      format: { type: 'string', multiple: true },
      out: { type: 'string' },
      agent: { type: 'string' },
      global: { type: 'boolean' },
      'dry-run': { type: 'boolean' },
      phase: { type: 'string' },
      to: { type: 'string' },
      only: { type: 'string' },
      port: { type: 'string' },
      by: { type: 'string' },
    },
  });
  const modelDir = () => resolveModelDir(values.model);

  switch (cmd) {
    case 'init': {
      if (!values.org) {
        err('init needs --org <name>.\n');
        err(commandHelp(def));
        return 2;
      }
      const dir = resolve(positionals[0] ?? values.model ?? '.');
      const res = initModel(dir, {
        organisation: { name: values.org, industry: values.industry, size: values.size, country: values.country, website: values.website },
        occasion: values.occasion,
        catalogs: values.catalog,
        overwrite: values.force,
      });
      if (values.json) out(JSON.stringify(res, null, 2));
      else {
        out(`Created map "${res.manifest.name}" in ${dir}`);
        out(`Occasion: ${res.manifest.occasion} · Catalogs: ${(res.manifest.catalogs ?? []).join(', ')}`);
        out('\nNext: open your AI agent in this folder and run /mapmyenterprise (or connect the MCP server: mapmyenterprise mcp).');
      }
      return 0;
    }
    case 'status': {
      const s = modelStatus(modelDir());
      if (values.json) {
        out(JSON.stringify(s, null, 2));
        return s.initialised ? 0 : 1;
      }
      if (!s.initialised) {
        err(`No model found in ${s.model_dir}. Create one with: mapmyenterprise init`);
        return 1;
      }
      out(`${s.manifest.name} — ${s.manifest.organisation.name} (occasion: ${s.manifest.occasion})`);
      out(`Model folder: ${s.model_dir}`);
      out(`${s.elements} elements, ${s.relations} relations · validation: ${s.validation.valid ? 'valid' : `${s.validation.errors} error(s)`}, ${s.validation.warnings} warning(s)\n`);
      out('Elements by type (proposed / confirmed / approved):');
      for (const [t, c] of Object.entries(s.counts)) out(`  ${t.padEnd(20)} ${String(c.total).padStart(4)}   ${c.proposed} / ${c.confirmed} / ${c.approved}`);
      out(`\nCoverage ${s.coverage.overall}/100 (draft ${s.coverage.draft}: without confirmation)`);
      for (const [f, c] of Object.entries(s.coverage.facets)) out(`  ${f.padEnd(14)} ${bar(c!.score)} ${String(c!.score).padStart(3)}  (${c!.depth}, ${c!.elements} elements)`);
      out('\nPhases:');
      for (const [p, st] of Object.entries(s.phases)) out(`  ${p === s.current_phase ? '▶' : ' '} ${p.padEnd(14)} ${st}`);
      if (s.top_gaps.length) {
        out('\nTop gaps:');
        for (const g of s.top_gaps) out(fmtProblem(g));
      }
      return 0;
    }
    case 'validate': {
      const res = validateModel(loadModel(modelDir()));
      if (values.json) out(JSON.stringify(res, null, 2));
      else {
        if (res.errors.length) {
          out(`${res.errors.length} error(s):`);
          for (const p of res.errors) out(fmtProblem(p));
        }
        if (res.warnings.length) {
          out(`${res.warnings.length} warning(s):`);
          for (const p of res.warnings) out(fmtProblem(p));
        }
        if (res.valid && !res.warnings.length) out('Model is valid.');
        else if (res.valid) out('Model is valid (with warnings).');
      }
      return !res.valid || (values.strict && res.warnings.length) ? 1 : 0;
    }
    case 'gaps': {
      const model = loadModel(modelDir());
      const gaps = computeGaps(model);
      const coverage = computeCoverage(model, gaps);
      const shown = values.all ? gaps : gaps.filter((g) => g.severity !== 'info');
      if (values.json) {
        out(JSON.stringify({ coverage, gaps: shown }, null, 2));
        return 0;
      }
      out(`Coverage ${coverage.overall}/100 (draft ${coverage.draft}: without confirmation)`);
      for (const [f, c] of Object.entries(coverage.facets)) out(`  ${f.padEnd(14)} ${bar(c!.score)} ${String(c!.score).padStart(3)}`);
      out(`\n${shown.length} gap(s)${values.all ? '' : ` (plus ${gaps.length - shown.length} informational; --all shows them)`}:`);
      for (const g of shown) out(fmtProblem(g));
      return 0;
    }
    case 'catalog': {
      const action = (positionals[0] ?? 'list') as 'list' | 'show' | 'apply';
      if (!['list', 'show', 'apply'].includes(action)) {
        err(commandHelp(def));
        return 2;
      }
      const dir = action === 'apply' ? modelDir() : resolveModelDir(values.model);
      const res = catalogAction(dir, {
        action,
        catalog: positionals[1],
        max_level: values['max-level'] ? Number(values['max-level']) : undefined,
        include: values.include?.split(',').map((s) => s.trim()).filter(Boolean),
      });
      if (values.json) out(JSON.stringify(res, null, 2));
      else if (action === 'list') {
        for (const c of (res as { catalogs: { id: string; name: string; version: string; extends: string | null; capabilities_including_base: number }[] }).catalogs) {
          out(`${c.id.padEnd(26)} ${c.version.padEnd(8)} ${String(c.capabilities_including_base).padStart(4)} capabilities  ${c.name}${c.extends ? ` (extends ${c.extends})` : ''}`);
        }
      } else if (action === 'show') {
        const r = res as { catalog: { id: string; name: string; version: string }; count: number; tree: string };
        out(`${r.catalog.name} (${r.catalog.id}@${r.catalog.version}), ${r.count} capabilities\n`);
        out(r.tree);
      } else {
        const r = res as { catalog: string; created: number; skipped_existing: number };
        out(`Applied ${r.catalog}: ${r.created} capabilities created (proposed), ${r.skipped_existing} skipped (already present).`);
      }
      return 0;
    }
    case 'import': {
      const file = positionals[0];
      if (!file) {
        err(commandHelp(def));
        return 2;
      }
      const mapping: Record<string, string> = {};
      for (const m of values.map ?? []) {
        const i = m.lastIndexOf('=');
        if (i > 0) mapping[m.slice(0, i).trim()] = m.slice(i + 1).trim();
      }
      const res = importTable(modelDir(), { path: resolve(file), type: values.type as ElementType | undefined, mapping, dry_run: !values.apply, source: values.source });
      if (values.json) out(JSON.stringify(res, null, 2));
      else {
        out(`Columns: ${res.columns.map((c) => `${c.column}→${c.field}`).join(', ')}`);
        out(`${res.dry_run ? 'Plan' : 'Result'}: ${res.summary.create} create, ${res.summary.update} update, ${res.summary.skip} skip`);
        for (const p of res.plan) out(`  row ${String(p.row).padStart(3)} ${p.action.padEnd(6)} ${p.id || '-'}  ${p.name}${p.changes?.length ? ` (${p.changes.join(', ')})` : ''}${p.reason ? ` – ${p.reason}` : ''}`);
        if (res.dry_run) out('\nDry run. Add --apply to write the elements.');
      }
      return 0;
    }
    case 'export': {
      const model = loadModel(modelDir());
      if (!model.manifest) {
        err(`No model found in ${model.dir}.`);
        return 1;
      }
      const formats = (values.format ?? ['all']).flatMap((f) => f.split(','));
      const res = exportModel(model, formats, values.out ? resolve(values.out) : undefined);
      if (values.json) out(JSON.stringify(res, null, 2));
      else {
        out(`Exported ${res.formats.join(', ')} to ${res.out}:`);
        for (const f of res.files) out(`  ${f}`);
      }
      return 0;
    }
    case 'survey': {
      const dir = modelDir();
      const action = positionals[0] ?? 'open';
      const opts: SurveyOptions = {
        phase: values.phase as Phase | undefined,
        to: values.to,
        only: values.only as SurveyOptions['only'],
        include: values.include?.split(',').map((s) => s.trim()).filter(Boolean),
        max_level: values['max-level'] ? Number(values['max-level']) : undefined,
        all: values.all,
      };
      if (action === 'import') {
        const file = positionals[1] ? resolve(positionals[1]) : join(dir, SURVEY_ANSWERS_FILE);
        if (!existsSync(file)) {
          err(`No answers found at ${file}. Run "mapmyenterprise survey" first, or name the file somebody sent you.`);
          return 1;
        }
        const res = importAnswers(dir, JSON.parse(readFileSync(file, 'utf8')), { dry_run: !values.apply, by: values.by });
        if (values.json) {
          out(JSON.stringify(res, null, 2));
          return 0;
        }
        const who = (x: { by?: string }) => (x.by ? ` (${x.by})` : '');
        out(`${res.dry_run ? 'Plan' : 'Result'}: ${res.answers.length} answer(s), ${res.ratings.length} rating(s), ${res.unchanged} already in the map`);
        for (const a of res.answers) out(`  ${a.id.padEnd(8)} ${a.question}\n           → ${a.answer}${who(a)}`);
        for (const r of res.ratings) out(`  ${r.id}  ${r.changes.join(', ')}${who(r)}`);
        for (const [label, list] of [['Does not know, ask somebody else', res.unknown], ['Put off until later', res.later]] as const) {
          if (list.length) out(`${label}: ${list.map((x) => `${x.id}${who(x)}${x.note ? ` – ${x.note}` : ''}`).join('; ')}`);
        }
        for (const x of res.skipped) out(`  skipped ${x.id}: ${x.reason}`);
        if (res.dry_run) out('\nDry run. Add --apply to write the answers.');
        else if (res.answers.length) out('\nThe answers are in open-questions.md. Run /mapmyenterprise in your AI agent to work them into the map.');
        return 0;
      }
      if (action === 'page') {
        const pack = buildSurvey(dir, opts);
        const file = values.out ? resolve(values.out) : join(dir, 'survey', 'survey.html');
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, renderSurveyHtml(pack, 'file'));
        if (values.json) out(JSON.stringify({ file, questions: pack.questions.length, ratings: pack.ratings.length }, null, 2));
        else out(`Wrote ${file}: ${pack.questions.length} question(s), ${pack.ratings.length} capabilities to rate.\nThe file contains these questions and capability names. Send it only to people who may see them.\nImport what comes back with: mapmyenterprise survey import <file>`);
        return 0;
      }
      if (action !== 'open') {
        err(commandHelp(def));
        return 2;
      }
      const port = values.port === undefined ? undefined : Number(values.port);
      if (port !== undefined && !(Number.isInteger(port) && port > 0 && port < 65536)) {
        err('--port must be a number from 1 to 65535.');
        return 2;
      }
      const pack = buildSurvey(dir, opts);
      const survey = await startSurveyServer(dir, opts, port);
      out(`Survey for ${pack.name}: ${pack.questions.length} question(s), ${pack.ratings.length} capabilities to rate\n\n  ${survey.url}\n\nOnly this computer can open it. Every click is saved to ${join(dir, SURVEY_ANSWERS_FILE)}.\nStop with Ctrl+C, then: mapmyenterprise survey import`);
      return -1; // keep running
    }
    case 'mcp': {
      const { runStdioServer } = await import('../mcp/server.ts');
      await runStdioServer(modelDir());
      return -1; // keep running
    }
    case 'setup':
      return setup(values.agent ?? 'claude-code', !!values.global, !!values['dry-run']);
  }
  return 0;
}

const AGENTS = ['claude-code', 'codex', 'cursor', 'copilot', 'gemini'] as const;

/** Quote a shell word only when it needs it. */
const shellWord = (w: string) => (/^[\w@%+=:,./-]+$/.test(w) ? w : JSON.stringify(w));

function mcpSnippet(agent: string): string {
  const { command, args } = mcpLaunch();
  const json = (key: string) => JSON.stringify({ [key]: { mapmyenterprise: { command, args } } }, null, 2);
  const line = [command, ...args].map(shellWord).join(' ');
  switch (agent) {
    case 'claude-code':
      return `Claude Code:\n  claude mcp add --transport stdio --scope user mapmyenterprise -- ${line}\n  (or install the plugin: /plugin marketplace add mapmyenterprise/mme, then /plugin install mapmyenterprise@mme)\n\nClaude Desktop (claude_desktop_config.json):\n${json('mcpServers')}`;
    case 'cursor':
      return `Cursor (.cursor/mcp.json):\n${json('mcpServers')}`;
    case 'copilot':
      return `VS Code / GitHub Copilot (.vscode/mcp.json):\n${JSON.stringify({ servers: { mapmyenterprise: { type: 'stdio', command, args } } }, null, 2)}`;
    case 'codex':
      return `Codex (~/.codex/config.toml):\n  [mcp_servers.mapmyenterprise]\n  command = ${JSON.stringify(command)}\n  args = [${args.map((a) => JSON.stringify(a)).join(', ')}]`;
    case 'gemini':
      return `Gemini CLI (~/.gemini/settings.json):\n${json('mcpServers')}`;
  }
  return '';
}

function setup(agent: string, global: boolean, dryRun: boolean): number {
  const agents = agent === 'all' ? [...AGENTS] : [agent];
  const bad = agents.filter((a) => !(AGENTS as readonly string[]).includes(a));
  if (bad.length) {
    err(`Unknown agent "${bad.join(', ')}". Use ${AGENTS.join(', ')} or all.`);
    return 2;
  }
  const src = skillsDir();
  if (!isDir(src)) {
    err(`No skills folder found at ${src}.`);
    return 1;
  }
  const skills = readdirSync(src, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(src, d.name, 'SKILL.md'))).map((d) => d.name);
  const targets = new Set<string>();
  for (const a of agents) {
    const base = global ? homedir() : process.cwd();
    targets.add(a === 'claude-code' ? join(base, '.claude', 'skills') : join(base, '.agents', 'skills'));
  }
  for (const t of targets) {
    out(`${dryRun ? '[dry run] ' : ''}Installing ${skills.length} skills into ${t}`);
    for (const s of skills) {
      out(`  ${s}`);
      if (!dryRun) {
        mkdirSync(t, { recursive: true });
        cpSync(join(src, s), join(t, s), { recursive: true });
      }
    }
  }
  out('\nMCP server configuration:\n');
  if (mcpLaunch().local) out(`Running from a local copy (${packageRoot()}): the configuration starts this copy with node. Keep the folder where it is, or run setup again after moving it.\n`);
  for (const a of agents) out(mcpSnippet(a) + '\n');
  out('Then open your agent in an empty folder (your map repository) and run /mapmyenterprise.');
  return 0;
}

main(process.argv.slice(2)).then(
  (code) => {
    if (code >= 0) process.exitCode = code;
  },
  (e) => {
    err(`Error: ${(e as Error).message}`);
    process.exitCode = 1;
  },
);
