// mme-core v0.1 types and constants. See docs/spec.md.

export const MME_VERSION = '0.1';

export const ELEMENT_TYPES = [
  'goal',
  'capability',
  'value_stream',
  'process',
  'customer_segment',
  'product',
  'channel',
  'org_unit',
  'role',
  'partner',
  'information_object',
  'application',
  'technology',
  'initiative',
] as const;
export type ElementType = (typeof ELEMENT_TYPES)[number];

export const PREFIX: Record<ElementType, string> = {
  goal: 'goal-',
  capability: 'cap-',
  value_stream: 'vs-',
  process: 'proc-',
  customer_segment: 'seg-',
  product: 'prod-',
  channel: 'chan-',
  org_unit: 'org-',
  role: 'role-',
  partner: 'partner-',
  information_object: 'info-',
  application: 'app-',
  technology: 'tech-',
  initiative: 'init-',
};

export const FACETS = [
  'identity',
  'experience',
  'capabilities',
  'organisation',
  'applications',
  'information',
  'value-streams',
  'change',
] as const;
export type Facet = (typeof FACETS)[number];

export const FACET_OF: Record<ElementType, Facet> = {
  goal: 'identity',
  customer_segment: 'experience',
  product: 'experience',
  channel: 'experience',
  capability: 'capabilities',
  org_unit: 'organisation',
  role: 'organisation',
  partner: 'organisation',
  application: 'applications',
  technology: 'applications',
  information_object: 'information',
  value_stream: 'value-streams',
  process: 'value-streams',
  initiative: 'change',
};

export const PHASES = [
  'init',
  'research',
  'identity',
  'capabilities',
  'organisation',
  'applications',
  'information',
  'value-streams',
  'review',
] as const;
export type Phase = (typeof PHASES)[number];

export const PHASE_FACETS: Record<Phase, Facet[]> = {
  init: [],
  research: [...FACETS],
  identity: ['identity', 'experience'],
  capabilities: ['capabilities'],
  organisation: ['organisation'],
  applications: ['applications'],
  information: ['information'],
  'value-streams': ['value-streams'],
  review: [...FACETS],
};

export const PHASE_TITLES: Record<Phase, string> = {
  init: 'Init',
  research: 'Research',
  identity: 'Identity and experience',
  capabilities: 'Capability map',
  organisation: 'Organisation',
  applications: 'Applications and technology',
  information: 'Information objects',
  'value-streams': 'Value streams',
  review: 'Review and output',
};

/** Skill folder that holds the instructions of each phase. */
export const PHASE_SKILL: Record<Phase, string> = {
  init: 'mme-init',
  research: 'mme-research',
  identity: 'mme-identity',
  capabilities: 'mme-capabilities',
  organisation: 'mme-organisation',
  applications: 'mme-apps',
  information: 'mme-information',
  'value-streams': 'mme-value-streams',
  review: 'mme-review',
};

export const PHASE_STATUSES = ['not_started', 'in_progress', 'ready_for_review', 'done', 'skipped'] as const;
export type PhaseStatus = (typeof PHASE_STATUSES)[number];

export const STATUSES = ['proposed', 'confirmed', 'approved'] as const;
export type Status = (typeof STATUSES)[number];
export const CONFIDENCES = ['low', 'medium', 'high'] as const;
export type Confidence = (typeof CONFIDENCES)[number];
export const LIFECYCLES = ['planned', 'active', 'phasing_out', 'retired'] as const;
export const CRITICALITIES = ['none', 'low', 'medium', 'high'] as const;
export type Criticality = (typeof CRITICALITIES)[number];

export const DEPTHS = ['none', 'light', 'standard', 'deep'] as const;
export type Depth = (typeof DEPTHS)[number];

export const RELATION_TYPES = [
  'responsible_for',
  'supports',
  'uses',
  'accesses',
  'contributes_to',
  'enables',
  'runs_on',
  'changes',
  'part_of',
] as const;
export type RelationType = (typeof RELATION_TYPES)[number];
export const ACCESS_MODES = ['create', 'read', 'update', 'master'] as const;
export type AccessMode = (typeof ACCESS_MODES)[number];

export const EXPORT_FORMATS = ['markdown', 'context', 'archimate', 'csv', 'mermaid', 'html'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export interface Provenance {
  status: Status;
  confidence: Confidence;
  source: string;
  by?: 'agent' | 'human';
  updated?: string;
}

export interface Relation {
  type: RelationType;
  target: string;
  mode?: AccessMode;
  description?: string;
  provenance?: Partial<Provenance>;
}

export interface Assessment {
  maturity?: number;
  importance?: number;
  criticality?: Criticality;
  note?: string;
  /** Confidence in the assessment itself; may differ from the element's provenance. */
  confidence?: Confidence;
  /** Basis of the assessment, e.g. "Management workshop 2026-03-12". */
  source?: string;
}

export interface Element {
  id: string;
  type: ElementType;
  name: string;
  description?: string;
  aliases?: string[];
  parent?: string;
  owner?: string;
  lifecycle?: (typeof LIFECYCLES)[number];
  tags?: string[];
  links?: string[];
  extra?: Record<string, unknown>;
  provenance: Provenance;
  relations?: Relation[];
  level?: number;
  assessment?: Assessment;
  [field: string]: unknown;
}

export interface Engagement {
  sponsor?: string;
  decisions?: string[];
  deadline?: string;
  scope?: { included?: string[]; excluded?: string[] };
  confirmers?: string[];
  interviewees?: string[];
}

export interface Manifest {
  mme: string;
  name: string;
  organisation: {
    name: string;
    industry?: string;
    size?: string;
    country?: string;
    website?: string;
    markets?: string[];
    source?: string;
    confidence?: Confidence;
  };
  engagement?: Engagement;
  occasion?: string;
  language?: string;
  description?: string;
  catalogs?: string[];
  progress?: {
    phases?: Partial<Record<Phase, PhaseStatus>>;
    answered_questions?: string[];
    /** Question id -> what is still missing. */
    partly_answered?: Record<string, string>;
    log?: { at: string; note: string }[];
  };
  created?: string;
  updated?: string;
  [field: string]: unknown;
}

export type Severity = 'error' | 'warning' | 'info';

export interface Problem {
  code: string;
  severity: Severity;
  element?: string;
  file?: string;
  message: string;
}

export interface Model {
  dir: string;
  manifest: Manifest | null;
  elements: Map<string, Element>;
  /** id -> absolute file path */
  files: Map<string, string>;
  /** problems found while loading (parse errors, duplicates, missing manifest) */
  loadProblems: Problem[];
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Today's date in local time (YYYY-MM-DD): the date the person running the survey sees. */
export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local date and time (YYYY-MM-DD HH:MM) for progress log entries. */
export function nowStamp(): string {
  const d = new Date();
  return `${today()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function isElementType(t: unknown): t is ElementType {
  return typeof t === 'string' && (ELEMENT_TYPES as readonly string[]).includes(t);
}

export function typeFromId(id: string): ElementType | undefined {
  // longest prefix first so that "partner-" wins over nothing ambiguous
  const entries = Object.entries(PREFIX).sort((a, b) => b[1].length - a[1].length);
  for (const [t, p] of entries) if (id.startsWith(p)) return t as ElementType;
  return undefined;
}

export function slugify(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ß/g, 'ss')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 60)
    .replace(/-+$/g, '');
}

export function normalizeName(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

export const ID_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)+$/;
