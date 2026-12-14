import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { Model } from '../core/types.ts';
import { EXPORT_FORMATS } from '../core/types.ts';
import type { ExportFormat } from '../core/types.ts';
import { buildContextPack, contextMarkdown } from './context.ts';
import type { ContextPack } from './context.ts';
import { csvExports, markdownReport, mermaidCapabilityMap, mermaidOverview } from './formats.ts';
import { archimateXml } from './archimate.ts';
import { renderViewerHtml } from '../viewer/render.ts';
import type { ViewerPack } from '../viewer/render.ts';

export { buildContextPack, contextMarkdown };

export function viewerHtml(pack: ContextPack): string {
  return renderViewerHtml(pack as unknown as ViewerPack);
}

export function normalizeFormats(formats: string[] | string | undefined): ExportFormat[] {
  const list = (Array.isArray(formats) ? formats : formats ? formats.split(',') : ['all']).map((f) => f.trim().toLowerCase()).filter(Boolean);
  if (!list.length || list.includes('all')) return [...EXPORT_FORMATS];
  const bad = list.filter((f) => !(EXPORT_FORMATS as readonly string[]).includes(f));
  if (bad.length) throw new Error(`Unknown export format(s): ${bad.join(', ')}. Use ${EXPORT_FORMATS.join(', ')} or all.`);
  return list as ExportFormat[];
}

/** Render export files in memory: relative path -> content */
export function renderExports(model: Model, formats: ExportFormat[]): Map<string, string> {
  const pack = buildContextPack(model);
  const files = new Map<string, string>();
  for (const f of formats) {
    switch (f) {
      case 'markdown':
        files.set('report.md', markdownReport(pack));
        break;
      case 'context':
        files.set('context/enterprise-context.md', contextMarkdown(pack));
        files.set('context/enterprise-context.json', JSON.stringify(pack, null, 2) + '\n');
        break;
      case 'archimate':
        files.set('archimate/model.xml', archimateXml(pack));
        break;
      case 'csv': {
        const c = csvExports(pack);
        files.set('csv/elements.csv', c.elements);
        files.set('csv/relations.csv', c.relations);
        break;
      }
      case 'mermaid':
        files.set('mermaid/capability-map.mmd', mermaidCapabilityMap(pack));
        files.set('mermaid/overview.mmd', mermaidOverview(pack));
        break;
      case 'html':
        files.set('viewer/index.html', viewerHtml(pack));
        break;
    }
  }
  return files;
}

export function exportModel(model: Model, formats: string[] | string | undefined, out?: string) {
  const fmts = normalizeFormats(formats);
  const outDir = resolve(model.dir, out ?? 'exports');
  const files = renderExports(model, fmts);
  const written: string[] = [];
  for (const [rel, content] of files) {
    const p = join(outDir, rel);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, content);
    written.push(p);
  }
  return { out: outDir, formats: fmts, files: written };
}
