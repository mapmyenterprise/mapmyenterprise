import type { ContextPack, PackElement } from './context.ts';
import { relationLabel } from '../core/schema.ts';
import { FACET_OF, FACETS } from '../core/types.ts';
import type { ElementType } from '../core/types.ts';

const TYPE_LABEL: Record<string, string> = {
  goal: 'Goal', capability: 'Capability', value_stream: 'Value stream', process: 'Process', customer_segment: 'Customer segment',
  product: 'Product', channel: 'Channel', org_unit: 'Org unit', role: 'Role', partner: 'Partner', information_object: 'Information object',
  application: 'Application', technology: 'Technology', initiative: 'Initiative',
};

const esc = (s: unknown) => String(s ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');

// ---------------- markdown report ----------------

export function markdownReport(pack: ContextPack): string {
  const org = pack.model.organisation as { name?: string; industry?: string; size?: string };
  const name = (id: string) => pack.elements.find((e) => e.id === id)?.name ?? id;
  const L: string[] = [];
  L.push(`# ${pack.model.name}`, '');
  L.push(`Organisation: **${org.name ?? ''}**${org.industry ? ` · ${org.industry}` : ''}${org.size ? ` · ${org.size}` : ''} · Occasion: ${pack.model.occasion}  `);
  L.push(`Generated ${pack.generated_at.slice(0, 10)} by ${pack.generator} · ${pack.elements.length} elements · ${pack.relations.length} relations`, '');
  if (pack.model.description) L.push(pack.model.description, '');

  L.push('## Coverage', '');
  L.push(`Overall: **${pack.coverage.overall} / 100**`, '');
  L.push('| Facet | Depth | Elements | Confirmed | Presence | Confirmation | Connection | Score |', '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const f of FACETS) {
    const c = pack.coverage.facets[f];
    if (!c) continue;
    L.push(`| ${f} | ${c.depth} | ${c.elements} | ${c.confirmed} | ${c.presence} | ${c.confirmation} | ${c.connection} | **${c.score}** |`);
  }
  L.push('');

  const statusCounts = { proposed: 0, confirmed: 0, approved: 0 } as Record<string, number>;
  for (const e of pack.elements) statusCounts[e.status] = (statusCounts[e.status] ?? 0) + 1;
  L.push(`Status: ${statusCounts.approved} approved, ${statusCounts.confirmed} confirmed, ${statusCounts.proposed} proposed.`, '');

  const rels = (id: string, type: string, dir: 'out' | 'in') =>
    pack.relations.filter((r) => r.type === type && (dir === 'out' ? r.source === id : r.target === id)).map((r) => name(dir === 'out' ? r.target : r.source));

  const section = (title: string, types: ElementType[], cols: [string, (e: PackElement) => unknown][]) => {
    const els = pack.elements.filter((e) => types.includes(e.type as ElementType));
    if (!els.length) return;
    L.push(`## ${title}`, '');
    L.push(`| ${cols.map((c) => c[0]).join(' | ')} |`, `| ${cols.map(() => '---').join(' | ')} |`);
    for (const e of els) L.push(`| ${cols.map((c) => esc(c[1](e)) || '–').join(' | ')} |`);
    L.push('');
  };
  const base: [string, (e: PackElement) => unknown][] = [['Name', (e) => e.name], ['Id', (e) => `\`${e.id}\``]];
  const prov: [string, (e: PackElement) => unknown][] = [['Status', (e) => e.status], ['Confidence', (e) => e.confidence]];

  section('Purpose and goals', ['goal'], [...base, ['Kind', (e) => e.fields.kind ?? 'goal'], ['KPI', (e) => e.fields.kpi], ['Contributors', (e) => rels(e.id, 'contributes_to', 'in').join(', ')], ...prov]);
  section('Customers, offerings and channels', ['customer_segment', 'product', 'channel'], [...base, ['Type', (e) => TYPE_LABEL[e.type]], ['Description', (e) => e.description], ...prov]);

  const caps = pack.elements.filter((e) => e.type === 'capability');
  if (caps.length) {
    L.push('## Capability map', '');
    L.push('| Capability | Level | Maturity | Importance | Gap | Criticality | Owner | Supported by | Status |', '| --- | ---: | ---: | ---: | ---: | --- | --- | --- | --- |');
    const order: PackElement[] = [];
    const walk = (parent: string | undefined) => {
      for (const c of caps.filter((x) => x.parent === parent)) {
        order.push(c);
        walk(c.id);
      }
    };
    walk(undefined);
    for (const c of caps) if (!order.includes(c)) order.push(c);
    for (const c of order) {
      const a = c.assessment ?? {};
      const gap = a.maturity && a.importance ? a.importance - a.maturity : '';
      const owners = [c.owner ? name(c.owner) : '', ...rels(c.id, 'responsible_for', 'in')].filter(Boolean).join(', ');
      L.push(`| ${'&nbsp;&nbsp;'.repeat((c.level ?? 1) - 1)}${esc(c.name)} | ${c.level ?? ''} | ${a.maturity || '–'} | ${a.importance || '–'} | ${gap === '' ? '–' : gap} | ${a.criticality ?? '–'} | ${esc(owners) || '–'} | ${esc(rels(c.id, 'supports', 'in').join(', ')) || '–'} | ${c.status} |`);
    }
    L.push('');
  }
  section('Organisation', ['org_unit', 'role', 'partner'], [...base, ['Type', (e) => TYPE_LABEL[e.type]], ['Responsible for', (e) => rels(e.id, 'responsible_for', 'out').join(', ')], ...prov]);
  section('Applications', ['application'], [...base, ['Vendor', (e) => [e.fields.vendor, e.fields.product_name].filter(Boolean).join(' ')], ['Hosting', (e) => e.fields.hosting], ['Lifecycle', (e) => e.lifecycle], ['Disposition', (e) => e.fields.disposition], ['Owner', (e) => (e.owner ? name(e.owner) : rels(e.id, 'responsible_for', 'in').join(', '))], ['Supports', (e) => rels(e.id, 'supports', 'out').join(', ')], ...prov]);
  section('Technology', ['technology'], [...base, ['Kind', (e) => e.fields.kind], ['Vendor', (e) => e.fields.vendor], ['Used by', (e) => rels(e.id, 'runs_on', 'in').join(', ')], ...prov]);
  section('Information objects', ['information_object'], [...base, ['Classification', (e) => e.fields.classification], ['Personal data', (e) => (e.fields.personal_data ? 'yes' : '')], ['Master system', (e) => pack.relations.filter((r) => r.target === e.id && r.mode === 'master').map((r) => name(r.source)).join(', ')], ...prov]);

  const vss = pack.elements.filter((e) => e.type === 'value_stream');
  if (vss.length) {
    L.push('## Value streams', '');
    for (const v of vss) {
      L.push(`### ${v.name} \`${v.id}\``, '');
      if (v.description) L.push(v.description, '');
      const stages = (v.fields.stages as { name: string; description?: string }[]) ?? [];
      if (stages.length) L.push(stages.map((s, i) => `${i + 1}. **${s.name}**${s.description ? `: ${s.description}` : ''}`).join('\n'), '');
      const caps2 = rels(v.id, 'uses', 'out');
      if (caps2.length) L.push(`Capabilities used: ${caps2.join(', ')}`, '');
    }
  }
  section('Processes', ['process'], [...base, ['Kind', (e) => e.fields.kind], ['Value stream', (e) => rels(e.id, 'part_of', 'out').join(', ')], ...prov]);
  section('Initiatives', ['initiative'], [...base, ['State', (e) => e.fields.state], ['Changes', (e) => rels(e.id, 'changes', 'out').join(', ')], ...prov]);

  L.push('## Gaps', '');
  if (!pack.gaps.length) L.push('No gaps found.', '');
  else {
    const counts: Record<string, number> = {};
    for (const g of pack.gaps) counts[g.code] = (counts[g.code] ?? 0) + 1;
    L.push(Object.entries(counts).map(([c, n]) => `${c}: ${n}`).join(' · '), '');
    L.push('| Code | Severity | Element | Message |', '| --- | --- | --- | --- |');
    for (const g of pack.gaps.filter((g) => g.severity !== 'info')) L.push(`| ${g.code} | ${g.severity} | \`${g.element}\` | ${esc(g.message)} |`);
    const infos = pack.gaps.filter((g) => g.severity === 'info').length;
    if (infos) L.push('', `Plus ${infos} informational gaps (unassessed capabilities, proposed elements, missing APM status …).`);
    L.push('');
  }
  return L.join('\n');
}

// ---------------- CSV ----------------

function csvCell(v: unknown): string {
  const s = v === undefined || v === null ? '' : Array.isArray(v) ? v.join('; ') : typeof v === 'object' ? JSON.stringify(v) : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function csv(rows: unknown[][]): string {
  return '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export function csvExports(pack: ContextPack): { elements: string; relations: string } {
  const name = (id: string) => pack.elements.find((e) => e.id === id)?.name ?? '';
  const header = ['id', 'type', 'name', 'description', 'parent', 'level', 'owner', 'lifecycle', 'status', 'confidence', 'source', 'maturity', 'importance', 'criticality', 'kind', 'vendor', 'product_name', 'hosting', 'disposition', 'classification', 'personal_data', 'tags', 'facet'];
  const rows: unknown[][] = [header];
  for (const e of pack.elements) {
    rows.push([e.id, e.type, e.name, e.description, e.parent, e.level, e.owner, e.lifecycle, e.status, e.confidence, e.source, e.assessment?.maturity, e.assessment?.importance, e.assessment?.criticality, e.fields.kind, e.fields.vendor, e.fields.product_name, e.fields.hosting, e.fields.disposition, e.fields.classification, e.fields.personal_data, e.fields.tags, FACET_OF[e.type as ElementType]]);
  }
  const rrows: unknown[][] = [['source', 'source_name', 'type', 'target', 'target_name', 'mode', 'description', 'status']];
  for (const r of pack.relations) rrows.push([r.source, name(r.source), r.type, r.target, name(r.target), r.mode, r.description, r.status]);
  return { elements: csv(rows), relations: csv(rrows) };
}

// ---------------- Mermaid ----------------

const mid = (id: string) => id.replace(/[^a-zA-Z0-9_]/g, '_');
const mlabel = (s: string) => s.replace(/"/g, "'").replace(/[\[\]{}()<>]/g, ' ');

export function mermaidCapabilityMap(pack: ContextPack): string {
  const caps = pack.elements.filter((e) => e.type === 'capability');
  const L = ['%% Capability map generated by ' + pack.generator, 'flowchart TB'];
  const walk = (parent: string | undefined, indent: string) => {
    for (const c of caps.filter((x) => x.parent === parent)) {
      const kids = caps.filter((x) => x.parent === c.id);
      if (kids.length) {
        L.push(`${indent}subgraph ${mid(c.id)}["${mlabel(c.name)}"]`);
        L.push(`${indent}  direction TB`);
        walk(c.id, indent + '  ');
        L.push(`${indent}end`);
      } else {
        L.push(`${indent}${mid(c.id)}["${mlabel(c.name)}"]`);
      }
    }
  };
  walk(undefined, '  ');
  // heat classes by maturity gap
  const hi = caps.filter((c) => c.assessment?.maturity && c.assessment?.importance && c.assessment.importance - c.assessment.maturity >= 2).map((c) => mid(c.id));
  if (hi.length) {
    L.push('  classDef gap fill:#fde2e1,stroke:#c0392b,color:#000');
    L.push(`  class ${hi.join(',')} gap`);
  }
  return L.join('\n') + '\n';
}

export function mermaidOverview(pack: ContextPack): string {
  const count: Record<string, number> = {};
  for (const e of pack.elements) count[e.type] = (count[e.type] ?? 0) + 1;
  const typeOf = new Map(pack.elements.map((e) => [e.id, e.type]));
  const edges: Record<string, number> = {};
  for (const r of pack.relations) {
    const s = typeOf.get(r.source);
    const t = typeOf.get(r.target);
    if (!s || !t) continue;
    const k = `${s}|${r.type}|${t}`;
    edges[k] = (edges[k] ?? 0) + 1;
  }
  const L = ['%% Model overview generated by ' + pack.generator + ': element types with counts, relations with counts', 'flowchart LR'];
  for (const [t, n] of Object.entries(count)) L.push(`  ${t}["${TYPE_LABEL[t] ?? t} (${n})"]`);
  for (const [k, n] of Object.entries(edges)) {
    const [s, rel, t] = k.split('|');
    L.push(`  ${s} -- "${relationLabel(rel)} (${n})" --> ${t}`);
  }
  return L.join('\n') + '\n';
}
