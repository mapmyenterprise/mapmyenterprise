import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { loadModel } from '../core/model.ts';
import { packageVersion, skillsDir } from '../core/paths.ts';
import { elementSchema, allowedRelationsSummary } from '../core/schema.ts';
import { validateModel } from '../core/validate.ts';
import { computeCoverage, computeGaps, computeImpact, gapCaveats, nextQuestions } from '../core/analysis.ts';
import {
  assessCapabilities, catalogAction, confirmElements, deleteElements, getElement, initModel, linkElements,
  modelStatus, searchElements, unlinkElements, updateProgress, upsertElements,
} from '../core/ops.ts';
import { importTable } from '../core/importer.ts';
import { exportModel } from '../export/index.ts';
import { SURVEY_ANSWERS_FILE, buildSurvey, importAnswers, readAnswers } from '../core/survey.ts';
import type { SurveyOptions } from '../core/survey.ts';
import { setProposals } from '../core/open-questions.ts';
import { renderSurveyHtml } from '../survey/page.ts';
import { startSurveyServer } from '../survey/server.ts';
import type { SurveyServer } from '../survey/server.ts';
import type { Phase } from '../core/types.ts';
import type { ElementInput } from '../core/ops.ts';
import {
  ACCESS_MODES, CONFIDENCES, CRITICALITIES, ELEMENT_TYPES, EXPORT_FORMATS, FACET_OF, PHASES, PHASE_SKILL, PHASE_STATUSES,
  PHASE_TITLES, RELATION_TYPES, STATUSES,
} from '../core/types.ts';

const METHOD_RULES =
  'Method rules: (1) the agent proposes, the human confirms; (2) only ask what documents and the model cannot answer; (3) every statement gets a source and a confidence.';

export const SERVER_INSTRUCTIONS = `/mapmyenterprise MCP server: read, write, check and export an enterprise map (mme-core v0.1) stored as YAML files in a Git folder (one file per element).
Element types and id prefixes: goal- capability(cap-) value_stream(vs-) process(proc-) customer_segment(seg-) product(prod-) channel(chan-) org_unit(org-) role(role-) partner(partner-) information_object(info-) application(app-) technology(tech-) initiative(init-).
Relations (stored in the source element):
${allowedRelationsSummary()}
Typical loop per phase: mme_status -> mme_next_questions -> ask the user / read documents -> mme_upsert + mme_link (status proposed, with source and confidence) -> mme_confirm what the user confirmed -> mme_gaps -> mme_progress.
${METHOD_RULES}
Never invent facts. If you are unsure, create the element as proposed with confidence low and say so.`;

const provenanceShape = z
  .object({
    status: z.enum(STATUSES).optional().describe('proposed (default, agent suggestion) | confirmed (a human confirmed) | approved (released by the model owner)'),
    confidence: z.enum(CONFIDENCES).optional().describe('low | medium (default) | high'),
    source: z.string().optional().describe('Where this comes from, e.g. "Website /about, read 2026-12-14" or "Interview CFO 2026-12-10". Always give one.'),
    by: z.enum(['agent', 'human']).optional(),
  })
  .describe('Provenance. Required in spirit: always pass a concrete source.');

const engagementInput = z.object({
  sponsor: z.string().optional().describe('Role that commissioned the map'),
  decisions: z.array(z.string()).optional().describe('Decisions the map has to inform'),
  deadline: z.string().optional().describe('ISO date'),
  scope: z.object({ included: z.array(z.string()).optional(), excluded: z.array(z.string()).optional() }).optional(),
  confirmers: z.array(z.string()).optional().describe('Roles who may confirm or approve'),
  interviewees: z.array(z.string()).optional().describe('Roles to interview'),
});

const relationShape = z.object({
  type: z.enum(RELATION_TYPES),
  target: z.string().describe('Target element id'),
  mode: z.enum(ACCESS_MODES).optional().describe('Only for accesses: create | read | update | master'),
  description: z.string().optional(),
  provenance: provenanceShape.optional(),
});

const elementInput = z
  .object({
    id: z.string().describe('Stable id with type prefix, e.g. cap-order-management, app-sap-s4, goal-grow-export. Lowercase, hyphens.'),
    type: z.enum(ELEMENT_TYPES).optional().describe('Required when the id prefix is ambiguous; inferred from the prefix otherwise'),
    name: z.string().optional().describe('Required when creating'),
    description: z.string().optional(),
    aliases: z.array(z.string()).optional(),
    parent: z.string().optional().describe('Same-type parent id (capability hierarchy L1-L3, org units, goals, ...)'),
    level: z.number().int().min(1).max(3).optional().describe('Capabilities only: 1-3; derived from the parent when omitted'),
    owner: z.string().optional().describe('Accountable role or element id (role-..., org-...)'),
    lifecycle: z.enum(['planned', 'active', 'phasing_out', 'retired']).optional(),
    tags: z.array(z.string()).optional(),
    links: z.array(z.string()).optional(),
    provenance: provenanceShape.optional(),
    relations: z.array(relationShape).optional().describe('Outgoing relations to add (merged with existing ones)'),
  })
  .catchall(z.unknown())
  .describe(
    'Partial element. Type-specific fields: goal{kind: purpose|principle|goal|outcome, kpi, horizon}; capability{level, assessment{maturity 0-5, importance 0-5, criticality none|low|medium|high, note, confidence, source}}; value_stream{stages[{name, description}], trigger, value}; process{kind: core|management|support}; customer_segment{kind: b2b|b2c|public|internal}; product{kind: product|service|digital}; channel{kind: digital|physical|personal|partner}; org_unit{kind: legal_entity|division|department|team|location|board, headcount}; partner{kind: supplier|service_provider|alliance|regulator|other}; information_object{classification: public|internal|confidential|secret, personal_data}; application{vendor, product_name, hosting: on_premise|private_cloud|public_cloud|saas|hybrid, disposition: tolerate|invest|migrate|eliminate, users, annual_cost}; technology{kind: platform|infrastructure|database|middleware|device|network|other, vendor, version}; initiative{kind: project|programme|epic, state: idea|planned|running|done|stopped, start, end}. Custom data goes into "extra". Set a field to null to remove it.',
  );

function ok(data: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }] };
}
function fail(e: unknown) {
  return { content: [{ type: 'text' as const, text: `Error: ${(e as Error).message ?? String(e)}` }], isError: true };
}
async function run<T>(fn: () => T | Promise<T>) {
  try {
    return ok(await fn());
  } catch (e) {
    return fail(e);
  }
}

interface SurveyInput extends SurveyOptions {
  action: 'open' | 'page' | 'answers' | 'import' | 'close';
  proposals?: { id: string; proposal?: string; options?: string[] }[];
  file?: string;
  by?: string;
  dry_run?: boolean;
}

/** The one survey page this server has open. */
let survey: SurveyServer | undefined;

async function surveyAction(dir: string, a: SurveyInput) {
  const closed = survey;
  if (a.action === 'close' || a.action === 'open') {
    survey = undefined;
    await closed?.close();
  }
  const answersFile = join(dir, SURVEY_ANSWERS_FILE);
  switch (a.action) {
    case 'close':
      return { closed: !!closed, answers_file: existsSync(answersFile) ? answersFile : null };
    case 'answers': {
      const s = readAnswers(dir);
      const list = Object.values(s?.questions ?? {});
      const count = (...st: string[]) => list.filter((x) => x.status && st.includes(x.status)).length;
      return { open_at: survey?.url ?? null, answered: count('agree', 'own'), unknown: count('unknown'), later: count('later'), ratings: Object.keys(s?.ratings ?? {}).length, answers_file: s ? answersFile : null };
    }
    case 'import': {
      const file = a.file ? resolve(dir, a.file) : answersFile;
      if (!existsSync(file)) throw new Error(`No answers found at ${file}.`);
      return importAnswers(dir, JSON.parse(readFileSync(file, 'utf8')), { dry_run: a.dry_run, by: a.by });
    }
  }
  const proposals = a.proposals?.length ? setProposals(dir, a.proposals) : undefined;
  const pack = buildSurvey(dir, a);
  const summary = { questions: pack.questions.length, without_proposal: pack.questions.filter((q) => !q.proposal).map((q) => q.id), ratings: pack.ratings.length, ...(proposals ? { proposals } : {}) };
  if (a.action === 'page') {
    const file = a.file ? resolve(dir, a.file) : join(dir, 'survey', 'survey.html');
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, renderSurveyHtml(pack, 'file'));
    return { file, ...summary, next: 'Tell the user what the file contains (questions and capability names) and let them send it. Import the answers that come back with action import and file.' };
  }
  survey = await startSurveyServer(dir, a, undefined, { background: true });
  return { url: survey.url, ...summary, answers_file: answersFile, next: 'Give the user the url. When they say they are done, call action import (dry run), show the plan, then import with dry_run false.' };
}

export interface ToolDoc {
  name: string;
  title: string;
  description: string;
  input: Record<string, z.ZodType>;
}

/** Tool definitions (also used to generate docs/reference/mcp-tools.md). */
export function toolDefinitions(dir: () => string) {
  const tools: (ToolDoc & { handler: (args: Record<string, unknown>) => unknown; readOnly?: boolean; destructive?: boolean })[] = [
    {
      name: 'mme_init',
      title: 'Initialise a map',
      description:
        'Phase 1 (init). Create a new enterprise map in the model folder: writes mme.yaml (organisation, occasion, catalogs) and elements/. Clarify the OCCASION first (why map now: nis2-dora, ai-adoption, erp-replacement, m-and-a, reorganisation, or baseline); it decides which facets are mapped how deeply. Refuses if a model exists unless overwrite is true.',
      input: {
        organisation: z.object({
          name: z.string(),
          industry: z.string().optional().describe('Free text or a capability catalog id such as manufacturing, wholesale-distribution, professional-services'),
          size: z.string().optional().describe('e.g. "about 240 employees, EUR 80m revenue"'),
          country: z.string().optional().describe('ISO 3166-1 alpha-2 of the head office, e.g. AT'),
          website: z.string().optional(),
          markets: z.array(z.string()).optional().describe('Countries or markets the organisation operates in, if more than one'),
          source: z.string().optional().describe('Where size and markets come from (document, date)'),
          confidence: z.enum(['low', 'medium', 'high']).optional(),
        }),
        engagement: engagementInput.optional().describe('Sponsor, decisions, deadline, scope, confirmers and interviewees, as far as known'),
        occasion: z.string().optional().describe('baseline | nis2-dora | ai-adoption | erp-replacement | m-and-a | reorganisation'),
        name: z.string().optional().describe('Map name, default "<organisation> Enterprise Map"'),
        language: z.string().optional().describe('Language of names and descriptions, default en'),
        description: z.string().optional().describe('Why this map exists, one or two sentences'),
        catalogs: z.array(z.string()).optional().describe('Capability catalogs to use; default cross-industry plus the industry catalog if it exists'),
        overwrite: z.boolean().optional(),
      },
      handler: (a) => initModel(dir(), a as unknown as Parameters<typeof initModel>[1]),
    },
    {
      name: 'mme_status',
      title: 'Model status',
      description:
        'Start here in every session. Returns the manifest, element counts per type and status, coverage per facet (0-100), validation summary, the top gaps, phase progress, the suggested current phase and the occasion\'s playbook. In a folder without a map it returns initialised: false and suggests phase init (not an error).',
      input: {},
      readOnly: true,
      handler: () => modelStatus(dir()),
    },
    {
      name: 'mme_upsert',
      title: 'Create or update elements',
      description:
        `Create or update one or many elements (batch). New elements default to provenance {status: proposed, confidence: medium, by: agent}; ALWAYS pass provenance.source (document, page, interview, date). Existing elements are merged field by field: relations are added; assessment, provenance and extra are merged key by key; other fields, including arrays such as tags, are replaced. merge false replaces the whole element. Relations may point to elements created later in the same batch; a target that does not exist yet is kept and reported as E004 until it is created, so create targets first or in the same batch. Returns created/updated ids, rejected elements with reasons, and validation problems for the touched elements. ${METHOD_RULES}`,
      input: {
        elements: z.array(elementInput).min(1).describe('Elements to create or update'),
        merge: z.boolean().optional().describe('Default true. false replaces the whole element'),
      },
      handler: (a) => upsertElements(dir(), a.elements as ElementInput[], { merge: a.merge as boolean | undefined }),
    },
    {
      name: 'mme_get',
      title: 'Get an element',
      description: 'Read one element (id) or up to 50 (ids) with outgoing relations, incoming relations and children (names resolved).',
      input: { id: z.string().optional(), ids: z.array(z.string()).max(50).optional().describe('Read several elements at once') },
      readOnly: true,
      handler: (a) => {
        const ids = [...((a.ids as string[] | undefined) ?? []), ...(a.id ? [a.id as string] : [])];
        if (!ids.length) throw new Error('Give id or ids.');
        if (ids.length === 1) return getElement(dir(), ids[0]);
        const found = [];
        const unknown: string[] = [];
        for (const id of ids) {
          try {
            found.push(getElement(dir(), id));
          } catch {
            unknown.push(id);
          }
        }
        return { elements: found, unknown };
      },
    },
    {
      name: 'mme_search',
      title: 'Search elements',
      description: 'Find elements by type, status, free text (id, name, description, aliases), parent or tag. Use it before creating elements to avoid duplicates.',
      input: {
        type: z.union([z.enum(ELEMENT_TYPES), z.array(z.enum(ELEMENT_TYPES))]).optional(),
        status: z.union([z.enum(STATUSES), z.array(z.enum(STATUSES))]).optional(),
        text: z.string().optional().describe('All words must match'),
        parent: z.string().optional(),
        tag: z.string().optional(),
        limit: z.number().int().min(1).max(500).optional().describe('Default 50'),
      },
      readOnly: true,
      handler: (a) => searchElements(dir(), a as Parameters<typeof searchElements>[1]),
    },
    {
      name: 'mme_delete',
      title: 'Delete elements',
      description:
        'Delete elements. Without cascade it refuses when other elements reference them and lists the referrers. With cascade it also deletes children (subtree) and removes incoming relations and owner references. Use it to drop proposals the user rejected.',
      input: { ids: z.array(z.string()).min(1), cascade: z.boolean().optional() },
      destructive: true,
      handler: (a) => deleteElements(dir(), a.ids as string[], a.cascade as boolean | undefined),
    },
    {
      name: 'mme_link',
      title: 'Add relations',
      description: `Add relations (batch). Each relation is stored in its source element. Allowed source -> target types:\n${allowedRelationsSummary()}\nUse accesses with mode "master" to mark the leading system of an information object; there is one accesses relation per source and target, so linking again with another mode changes the mode. Linking an existing relation again with provenance or description updates them in place (keeps the relation). Two applications with mode master on one object record a known conflict (G16). Rejected relations come back with a reason.`,
      input: {
        relations: z
          .array(
            z.object({
              source: z.string(),
              type: z.enum(RELATION_TYPES),
              target: z.string(),
              mode: z.enum(ACCESS_MODES).optional(),
              description: z.string().optional(),
              provenance: provenanceShape.optional(),
            }),
          )
          .min(1),
      },
      handler: (a) => linkElements(dir(), a.relations as Parameters<typeof linkElements>[1]),
    },
    {
      name: 'mme_unlink',
      title: 'Remove relations',
      description: 'Remove relations identified by source, type and target; for accesses, give mode to remove only that mode. To change the mode of an accesses relation, call mme_link with the new mode instead (it keeps the provenance).',
      input: { relations: z.array(z.object({ source: z.string(), type: z.enum(RELATION_TYPES), target: z.string(), mode: z.enum(ACCESS_MODES).optional() })).min(1) },
      destructive: true,
      handler: (a) => unlinkElements(dir(), a.relations as Parameters<typeof unlinkElements>[1]),
    },
    {
      name: 'mme_confirm',
      title: 'Confirm or approve elements',
      description:
        'Record a human decision: set status confirmed (a knowledgeable person confirmed it) or approved (released by the model owner), or back to proposed. Only call this after the user actually confirmed; pass source = who confirmed and when (e.g. "Workshop with COO, 2026-12-14").',
      input: {
        ids: z.array(z.string()).min(1),
        status: z.enum(STATUSES),
        source: z.string().optional().describe('Who confirmed, when; appended to the existing source'),
        confidence: z.enum(CONFIDENCES).optional(),
        include_relations: z.boolean().optional().describe('Also set this status on the outgoing relations of these elements (when the person confirmed the links too). Default false'),
      },
      handler: (a) =>
        confirmElements(dir(), a.ids as string[], a.status as 'confirmed', a.source as string | undefined, a.confidence as 'high' | undefined, a.include_relations as boolean | undefined),
    },
    {
      name: 'mme_assess',
      title: 'Assess capabilities',
      description:
        'Set the assessment of capabilities (batch): maturity 1-5 (1 initial, 2 repeatable, 3 defined, 4 managed, 5 optimised; 0 = not assessed), strategic importance 1-5 (1 commodity ... 5 differentiating), criticality none|low|medium|high, a short note why, and the confidence and source of the assessment itself. Gap = importance - maturity. Importance alone is a valid first pass; maturity is expected where importance is 3 or more.',
      input: {
        assessments: z
          .array(
            z.object({
              id: z.string(),
              maturity: z.number().int().min(0).max(5).optional(),
              importance: z.number().int().min(0).max(5).optional(),
              criticality: z.enum(CRITICALITIES).optional(),
              note: z.string().optional(),
              confidence: z.enum(['low', 'medium', 'high']).optional().describe('Confidence in this assessment; use low for scores inferred from public sources'),
              source: z.string().optional().describe('Basis: workshop, interview or document'),
            }),
          )
          .min(1),
      },
      handler: (a) => assessCapabilities(dir(), a.assessments as Parameters<typeof assessCapabilities>[1]),
    },
    {
      name: 'mme_validate',
      title: 'Validate the model',
      description: 'Check the whole model: schema (E001), duplicate ids (E002), id/type/path (E003), dangling references (E004), disallowed relations (E005), parent type (E006), cycles (E007), capability levels (E008), manifest (E009), plus warnings W001-W004.',
      input: {},
      readOnly: true,
      handler: () => validateModel(loadModel(dir())),
    },
    {
      name: 'mme_gaps',
      title: 'Gaps and coverage',
      description:
        'Gap check and coverage per facet. Codes: G01 leaf capability without application, G02 application without business owner (vendors do not count), G03 information object without master system, G04 L1 capability without responsible unit, G05 capability not assessed, G06 goal without contributors, G07 value stream without stages/capabilities, G08 still proposed, G09 application without disposition/lifecycle, G10 product without enabling capability, G11 orphan, G12 proposed with low confidence, G13 high gap and high criticality, G14 capability with more than one owner, G15 low-confidence proposed relations, G16 several master systems, G17 information object without data owner, G18 customer segment without channel or product. Use it in the review phase and to decide what to ask next.',
      input: {
        codes: z.array(z.string()).optional().describe('Filter, e.g. ["G01","G03"]'),
        facet: z.enum(['identity', 'experience', 'capabilities', 'organisation', 'applications', 'information', 'value-streams', 'change']).optional(),
        severity: z.enum(['warning', 'info']).optional(),
        limit: z.number().int().min(1).max(1000).optional().describe('Default 100'),
      },
      readOnly: true,
      handler: (a) => {
        const model = loadModel(dir());
        let gaps = computeGaps(model);
        const coverage = computeCoverage(model, gaps);
        const codes = a.codes as string[] | undefined;
        if (codes?.length) gaps = gaps.filter((g) => codes.includes(g.code));
        if (a.severity) gaps = gaps.filter((g) => g.severity === a.severity);
        if (a.facet) gaps = gaps.filter((g) => FACET_OF[model.elements.get(g.element)!.type] === a.facet);
        const counts: Record<string, number> = {};
        for (const g of gaps) counts[g.code] = (counts[g.code] ?? 0) + 1;
        const limit = (a.limit as number | undefined) ?? 100;
        const caveats = gapCaveats(model);
        return { coverage, counts, total: gaps.length, ...(caveats.length ? { caveats } : {}), gaps: gaps.slice(0, limit) };
      },
    },
    {
      name: 'mme_impact',
      title: 'Impact analysis',
      description:
        'What is affected if an element changes or fails (e.g. an application outage: supported capabilities, value streams using them, goals, products), and what the element depends on. Follows relations and hierarchy up to depth hops.',
      input: { id: z.string(), depth: z.number().int().min(1).max(6).optional().describe('Default 3') },
      readOnly: true,
      handler: (a) => computeImpact(loadModel(dir()), a.id as string, (a.depth as number | undefined) ?? 3),
    },
    {
      name: 'mme_next_questions',
      title: 'Next interview questions',
      description:
        'The guided survey: returns the open questions of a phase from the question catalog, filtered by the occasion depth, already answered questions and facts the model already holds. Ask them one or two at a time, in your own words, and only if documents cannot answer them. After the answer, write the result (mme_upsert) and mark the question answered (mme_progress).',
      input: {
        phase: z.enum(PHASES).optional().describe('Default: the current phase'),
        limit: z.number().int().min(1).max(50).optional().describe('Default 5'),
      },
      readOnly: true,
      handler: (a) => nextQuestions(loadModel(dir()), a.phase as Phase | undefined, (a.limit as number | undefined) ?? 5),
    },
    {
      name: 'mme_progress',
      title: 'Record progress',
      description: 'Record progress in mme.yaml: set a phase status (not_started | in_progress | ready_for_review | done | skipped; ready_for_review = all agent work done, only human confirmation missing), mark question ids answered, add a log note, and record engagement facts (sponsor, decisions, deadline, scope included/excluded, confirmers, interviewees) or organisation facts with source. Progress lives in the repo so any session can resume. Set init to done only when sponsor, decisions and scope are recorded.',
      input: {
        phase: z.enum(PHASES).optional(),
        phase_status: z.enum(PHASE_STATUSES).optional().describe('Default in_progress when phase is given'),
        answered: z.array(z.string()).optional().describe('Question ids answered'),
        partly_answered: z.record(z.string(), z.string()).optional().describe('Question id -> what is still missing, for questions sources answered only in part'),
        open_questions: z
          .array(
            z.object({
              phase: z.enum(PHASES),
              text: z.string(),
              to: z.string().optional().describe('Role to ask, e.g. "Head of Data"'),
              why: z.string().optional(),
              proposal: z.string().optional().describe('Your suggested answer, if sources support one; a survey page offers it for one-click agreement'),
              options: z.array(z.string()).optional().describe('Possible answers to pick from'),
            }),
          )
          .optional()
          .describe('Append questions nobody could answer now to open-questions.md (numbered INIT-1, RES-1, ... per phase); returns the new ids'),
        note: z.string().optional(),
        engagement: engagementInput.optional().describe('Merge engagement facts into mme.yaml as they become known (sponsor, decisions, deadline, scope, confirmers, interviewees)'),
        organisation: z
          .object({ industry: z.string().optional(), size: z.string().optional(), country: z.string().optional(), website: z.string().optional(), markets: z.array(z.string()).optional(), source: z.string().optional(), confidence: z.enum(['low', 'medium', 'high']).optional() })
          .optional()
          .describe('Update organisation facts (with source and confidence)'),
      },
      handler: (a) => updateProgress(dir(), a as Parameters<typeof updateProgress>[1]),
    },
    {
      name: 'mme_catalog',
      title: 'Capability catalogs',
      description:
        'Reference catalogs (CC BY-SA 4.0). action list: available capability catalogs; show: the tree of one catalog (including the catalog it extends); apply: create its capabilities in the model as proposed elements (source catalog:<id>@<version>), skipping ids that already exist; playbook: the full playbook for the model\'s occasion (or the playbook id passed as catalog) as Markdown. Phase 1: read the playbook. Phase 4: apply the industry catalog with max_level 2, then tailor it with the user.',
      input: {
        action: z.enum(['list', 'show', 'apply', 'playbook']),
        catalog: z.string().optional().describe('Catalog id (e.g. cross-industry, manufacturing, wholesale-distribution) or, for action playbook, a playbook id (e.g. ai-adoption)'),
        include: z.array(z.string()).optional().describe('Only these capability ids, any level, with their subtrees'),
        parents: z.record(z.string(), z.string()).optional().describe('apply: catalog id -> capability id in the model to place it (and its subtree) under, e.g. {"ps-delivery-quality": "cap-engagement-delivery"}'),
        max_level: z.number().int().min(1).max(3).optional().describe('Default 2'),
      },
      handler: (a) => catalogAction(dir(), a as Parameters<typeof catalogAction>[1]),
    },
    {
      name: 'mme_import',
      title: 'Import a table',
      description:
        'Import a CSV (application list, CMDB, licence or SSO export) as elements, de-duplicated against existing elements by id, name and aliases (case and punctuation ignored). Columns are mapped automatically (name, vendor, owner, hosting, lifecycle, disposition, users, cost ...); unmapped columns go to extra. Default dry_run true: show the plan to the user first, then call again with dry_run false. Imported elements are proposed.',
      input: {
        type: z.enum(ELEMENT_TYPES).optional().describe('Default application'),
        csv: z.string().optional().describe('CSV text (comma, semicolon or tab separated)'),
        path: z.string().optional().describe('Path to a CSV file, relative to the model folder or absolute'),
        mapping: z.record(z.string(), z.string()).optional().describe('Column -> field, e.g. {"System": "name", "Hersteller": "vendor"}; "ignore" drops a column'),
        dry_run: z.boolean().optional(),
        source: z.string().optional().describe('Provenance source, default import:<file>'),
      },
      handler: (a) => {
        const input = { ...(a as Parameters<typeof importTable>[1]) };
        if (input.path && !input.path.startsWith('/')) input.path = join(dir(), input.path);
        return importTable(dir(), input);
      },
    },
    {
      name: 'mme_survey',
      title: 'Survey page for people',
      description:
        'Ask people on a web page instead of in the chat: the open questions of open-questions.md (or the interview questions of a phase) and capability ratings (importance, maturity, criticality). Useful for many questions at once, or for people without an AI agent. action open: start the page on this computer only and return its url, give it to the user (it runs as long as this server); page: write it as one HTML file the user can send to somebody, who sends the downloaded answers back (never send it yourself); answers: how far the person is; import: bring answers into the map, dry_run true by default, show the plan first; close: stop the page. Import writes ratings directly and records answers word for word in open-questions.md; then work each answer into the map yourself and mark it answered with mme_progress. Add a proposal to questions where sources support one: agreeing is faster than writing.',
      input: {
        action: z.enum(['open', 'page', 'answers', 'import', 'close']),
        phase: z.enum(PHASES).optional().describe('open, page: only this phase, with its interview questions. Default: all of open-questions.md, else the current phase'),
        to: z.string().optional().describe('open, page: only questions addressed to this role'),
        only: z.enum(['questions', 'ratings']).optional().describe('open, page: leave the other part out'),
        include: z.array(z.string()).optional().describe('open, page: capability ids to rate, with everything below them'),
        max_level: z.number().int().min(1).max(3).optional().describe('open, page: deepest capability level to rate, default 2'),
        all: z.boolean().optional().describe('open, page: also list capabilities that are rated already'),
        proposals: z
          .array(z.object({ id: z.string().describe('e.g. CAP-3'), proposal: z.string().optional(), options: z.array(z.string()).optional() }))
          .optional()
          .describe('open, page: suggested answers for questions already in open-questions.md, written there first'),
        file: z.string().optional().describe('page: output file, default survey/survey.html; import: answers file, default survey/answers.json. Relative to the model folder or absolute'),
        by: z.string().optional().describe('import: role of the person who answered, if the page does not say so'),
        dry_run: z.boolean().optional().describe('import: default true'),
      },
      handler: (a) => surveyAction(dir(), a as unknown as SurveyInput),
    },
    {
      name: 'mme_export',
      title: 'Export the map',
      description:
        'Write exports into <model>/exports (or out): markdown (report.md), context (AI context pack enterprise-context.md + .json for other agents), archimate (Open Group Exchange Format XML for Archi and other ArchiMate® tools), csv (elements.csv, relations.csv), mermaid (capability map, overview), html (Map Viewer: one self-contained HTML file with capability map, heatmaps, gaps). Use formats ["all"] for everything.',
      input: {
        formats: z.array(z.enum([...EXPORT_FORMATS, 'all'] as [string, ...string[]])).optional().describe('Default all'),
        out: z.string().optional().describe('Output folder relative to the model folder, default exports'),
      },
      handler: (a) => exportModel(loadModel(dir()), (a.formats as string[] | undefined) ?? ['all'], a.out as string | undefined),
    },
  ];
  return tools;
}

function phasePromptText(dir: string, phase: Phase): string {
  const skill = join(skillsDir(), PHASE_SKILL[phase], 'SKILL.md');
  let body = '';
  if (existsSync(skill)) {
    body = readFileSync(skill, 'utf8').replace(/^---\n[\s\S]*?\n---\n?/, '').trim();
  } else {
    body = `Run phase "${phase}" (${PHASE_TITLES[phase]}) of the /mapmyenterprise method.`;
  }
  let questions = '';
  try {
    const model = loadModel(dir);
    if (model.manifest) {
      const q = nextQuestions(model, phase, 10);
      questions = q.questions.length
        ? `\n\n## Open questions for this model\n\n${q.questions.map((x) => `- (${x.id}) ${x.text}${x.why ? ` — why: ${x.why}` : ''}`).join('\n')}`
        : '\n\n## Open questions for this model\n\nNone left in the catalog for this phase. Check mme_gaps.';
    }
  } catch {
    /* no model yet */
  }
  return `${body}\n\n${METHOD_RULES}${questions}`;
}

export function createServer(modelDir: () => string): McpServer {
  const server = new McpServer({ name: 'mapmyenterprise', version: packageVersion() }, { instructions: SERVER_INSTRUCTIONS });
  for (const t of toolDefinitions(modelDir)) {
    server.registerTool(
      t.name,
      {
        title: t.title,
        description: t.description,
        inputSchema: t.input,
        annotations: { readOnlyHint: !!t.readOnly, destructiveHint: !!t.destructive, openWorldHint: false },
      },
      ((args: Record<string, unknown>) => run(() => t.handler(args ?? {}))) as never,
    );
  }

  server.registerResource(
    'element-schema',
    'mme://schema/element',
    { title: 'mme-core element JSON Schema', description: 'JSON Schema (2020-12) of one element file', mimeType: 'application/schema+json' },
    async (uri) => ({ contents: [{ uri: uri.href, mimeType: 'application/schema+json', text: JSON.stringify(elementSchema(), null, 2) }] }),
  );
  server.registerResource(
    'model-manifest',
    'mme://model/manifest',
    { title: 'Model manifest', description: 'mme.yaml of the current model as JSON', mimeType: 'application/json' },
    async (uri) => ({ contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(loadModel(modelDir()).manifest, null, 2) }] }),
  );
  server.registerResource(
    'model-status',
    'mme://model/status',
    { title: 'Model status', description: 'Counts, coverage, gaps and progress', mimeType: 'application/json' },
    async (uri) => {
      let text: string;
      try {
        text = JSON.stringify(modelStatus(modelDir()), null, 2);
      } catch (e) {
        text = JSON.stringify({ error: (e as Error).message });
      }
      return { contents: [{ uri: uri.href, mimeType: 'application/json', text }] };
    },
  );

  for (const phase of PHASES) {
    server.registerPrompt(
      `phase-${phase}`,
      { title: `Phase: ${PHASE_TITLES[phase]}`, description: `Instructions for phase "${phase}" with the open questions of the current model` },
      async () => ({ messages: [{ role: 'user', content: { type: 'text', text: phasePromptText(modelDir(), phase) } }] }),
    );
  }
  return server;
}

export async function runStdioServer(modelDir: string): Promise<void> {
  const server = createServer(() => modelDir);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.stderr.write(`mapmyenterprise MCP server ${packageVersion()} on model folder ${modelDir}\n`);
}
