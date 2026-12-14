/**
 * Map Viewer: renders a context pack (docs/spec.md section 11.1) into one self-contained HTML file.
 * No external requests, works from file:// and on any static host.
 */
import { htmlShell } from './template.ts';

export interface ViewerAssessment {
  maturity?: number | null;
  importance?: number | null;
  criticality?: string | null;
  note?: string | null;
}

export interface ViewerElement {
  id: string;
  type: string;
  name: string;
  description?: string | null;
  parent?: string | null;
  level?: number | null;
  owner?: string | null;
  lifecycle?: string | null;
  assessment?: ViewerAssessment | null;
  status?: string | null;
  confidence?: string | null;
  source?: string | null;
  tags?: string[] | null;
  /** Type-specific fields not listed above, e.g. vendor, hosting, disposition, stages, kind, kpi. */
  fields?: Record<string, unknown> | null;
  [key: string]: unknown;
}

export interface ViewerRelation {
  source: string;
  type: string;
  target: string;
  mode?: string | null;
  status?: string | null;
  description?: string | null;
}

export interface ViewerFacetCoverage {
  score: number;
  elements?: number;
  confirmed?: number;
  depth?: string;
}

export interface ViewerGap {
  code: string;
  severity: string;
  element: string;
  message?: string;
}

export interface ViewerPack {
  mme: string;
  generated_at: string;
  generator?: string;
  model: {
    name: string;
    organisation: { name: string; industry?: string; size?: string; country?: string; website?: string };
    occasion?: string;
    description?: string;
    language?: string;
    [key: string]: unknown;
  };
  elements: ViewerElement[];
  relations: ViewerRelation[];
  coverage?: { overall: number; facets: Record<string, ViewerFacetCoverage> } | null;
  gaps?: ViewerGap[] | null;
}

/**
 * Serialise data for an inline <script type="application/json"> block.
 * Escapes characters that could end the script element or break the HTML parser;
 * JSON.parse turns the \uXXXX escapes back into the original characters.
 */
export function embedJson(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/** Render the Map Viewer for a context pack. Returns a complete HTML document. */
export function renderViewerHtml(pack: ViewerPack): string {
  const orgName = pack?.model?.organisation?.name || pack?.model?.name || 'Enterprise map';
  const lang = typeof pack?.model?.language === 'string' && /^[a-z]{2,3}(-[A-Za-z0-9]+)*$/.test(pack.model.language) ? pack.model.language : 'en';
  return htmlShell({ title: orgName + ' \u2013 enterprise map', lang, dataJson: embedJson(pack) });
}
