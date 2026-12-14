import type { ContextPack, PackElement } from './context.ts';

/**
 * Open Group Exchange Format 3.x (ArchiMate®) export. Opens in Archi via File > Import > Open Exchange XML Model.
 * parent -> Composition; all mme relations -> named Association (always valid). One "Capability Map" view.
 */

const NS = 'http://www.opengroup.org/xsd/archimate/3.0/';

function x(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    // strip characters not allowed in XML 1.0
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

const xid = (id: string) => `id-${id.replace(/[^A-Za-z0-9_.-]/g, '_')}`;

function xsiType(e: PackElement): string {
  switch (e.type) {
    case 'goal':
      return e.fields.kind === 'outcome' ? 'Outcome' : 'Goal';
    case 'capability': return 'Capability';
    case 'value_stream': return 'ValueStream';
    case 'process': return 'BusinessProcess';
    case 'customer_segment': return 'Stakeholder';
    case 'product': return 'Product';
    case 'channel': return 'BusinessInterface';
    case 'org_unit':
    case 'partner': return 'BusinessActor';
    case 'role': return 'BusinessRole';
    case 'information_object': return 'BusinessObject';
    case 'application': return 'ApplicationComponent';
    case 'technology': {
      const k = e.fields.kind;
      if (k === 'device') return 'Device';
      if (k === 'infrastructure' || k === 'network') return 'Node';
      return 'SystemSoftware';
    }
    case 'initiative': return 'WorkPackage';
    default: return 'Grouping';
  }
}

interface Box { id: string; el: PackElement; x: number; y: number; w: number; h: number; children: Box[] }

const COL_W = 240;
const GAP = 20;
const PAD = 10;
const HEADER = 40;
const LEAF_H = 45;
const PER_ROW = 6;

function layout(caps: PackElement[]): Box[] {
  const kids = (id?: string) => caps.filter((c) => (id ? c.parent === id : !c.parent));
  // returns height
  const measure = (c: PackElement, w: number): Box => {
    const children = kids(c.id).map((k) => measure(k, w - 2 * PAD));
    const h = children.length ? HEADER + children.reduce((s, b) => s + b.h + PAD, 0) : LEAF_H;
    return { id: `id-node-${c.id}`, el: c, x: 0, y: 0, w, h, children };
  };
  const tops = kids().map((c) => measure(c, COL_W));
  // place in rows of PER_ROW columns
  let y = 20;
  for (let i = 0; i < tops.length; i += PER_ROW) {
    const row = tops.slice(i, i + PER_ROW);
    const rowH = Math.max(...row.map((b) => b.h));
    row.forEach((b, j) => {
      b.x = 20 + j * (COL_W + GAP);
      b.y = y;
    });
    y += rowH + GAP * 2;
  }
  // absolute positions for nested children
  const place = (b: Box) => {
    let cy = b.y + HEADER;
    for (const c of b.children) {
      c.x = b.x + PAD;
      c.y = cy;
      cy += c.h + PAD;
      place(c);
    }
  };
  tops.forEach(place);
  return tops;
}

function fill(c: PackElement): string {
  const a = c.assessment;
  if (a?.maturity && a?.importance) {
    const gap = a.importance - a.maturity;
    if (gap >= 2) return '<fillColor r="250" g="200" b="195"/>';
    if (gap === 1) return '<fillColor r="253" g="235" b="200"/>';
    return '<fillColor r="210" g="236" b="214"/>';
  }
  const lvl = c.level ?? 1;
  return lvl === 1 ? '<fillColor r="214" g="230" b="245"/>' : lvl === 2 ? '<fillColor r="232" g="241" b="250"/>' : '<fillColor r="246" g="250" b="254"/>';
}

export function archimateXml(pack: ContextPack): string {
  const propNames = ['mme:id', 'mme:type', 'mme:status', 'mme:confidence', 'mme:source', 'mme:owner', 'mme:lifecycle', 'mme:level', 'mme:maturity', 'mme:importance', 'mme:criticality', 'mme:vendor', 'mme:product_name', 'mme:hosting', 'mme:disposition', 'mme:classification', 'mme:personal_data', 'mme:kind', 'mme:kpi', 'mme:mode'];
  const propId = (n: string) => `propid-${n.replace(/[^a-z_]/gi, '_')}`;
  const used = new Set<string>();
  const props = (pairs: [string, unknown][]) => {
    const p = pairs.filter(([, v]) => v !== undefined && v !== null && v !== '');
    if (!p.length) return '';
    for (const [k] of p) used.add(k);
    return `\n      <properties>${p.map(([k, v]) => `\n        <property propertyDefinitionRef="${propId(k)}"><value xml:lang="en">${x(v)}</value></property>`).join('')}\n      </properties>`;
  };

  const L: string[] = [];
  L.push('<?xml version="1.0" encoding="UTF-8"?>');
  L.push(`<model xmlns="${NS}" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="${NS} http://www.opengroup.org/xsd/archimate/3.1/archimate3_Diagram.xsd" identifier="id-mme-model">`);
  L.push(`  <name xml:lang="en">${x(pack.model.name)}</name>`);
  L.push(`  <documentation xml:lang="en">${x(`Exported by ${pack.generator} on ${pack.generated_at}. Organisation: ${(pack.model.organisation as { name?: string }).name ?? ''}. Occasion: ${pack.model.occasion}. Source of truth: the /mapmyenterprise model (mme-core ${pack.mme}).`)}</documentation>`);
  L.push('  <elements>');
  for (const e of pack.elements) {
    L.push(`    <element identifier="${xid(e.id)}" xsi:type="${xsiType(e)}">`);
    L.push(`      <name xml:lang="en">${x(e.name)}</name>`);
    if (e.description) L.push(`      <documentation xml:lang="en">${x(e.description)}</documentation>`);
    const p = props([
      ['mme:id', e.id], ['mme:type', e.type], ['mme:status', e.status], ['mme:confidence', e.confidence], ['mme:source', e.source],
      ['mme:owner', e.owner], ['mme:lifecycle', e.lifecycle], ['mme:level', e.level],
      ['mme:maturity', e.assessment?.maturity || undefined], ['mme:importance', e.assessment?.importance || undefined], ['mme:criticality', e.assessment?.criticality],
      ['mme:vendor', e.fields.vendor], ['mme:product_name', e.fields.product_name], ['mme:hosting', e.fields.hosting], ['mme:disposition', e.fields.disposition],
      ['mme:classification', e.fields.classification], ['mme:personal_data', e.fields.personal_data], ['mme:kind', e.fields.kind], ['mme:kpi', e.fields.kpi],
    ]);
    if (p) L.push(p.replace(/^\n/, ''));
    L.push('    </element>');
  }
  L.push('  </elements>');

  const ids = new Set(pack.elements.map((e) => e.id));
  const rels: string[] = [];
  let n = 0;
  for (const e of pack.elements) {
    if (e.parent && ids.has(e.parent)) {
      rels.push(`    <relationship identifier="id-rel-${++n}" source="${xid(e.parent)}" target="${xid(e.id)}" xsi:type="Composition"/>`);
    }
  }
  for (const r of pack.relations) {
    if (!ids.has(r.source) || !ids.has(r.target)) continue;
    const p = props([['mme:mode', r.mode], ['mme:status', r.status]]);
    rels.push(`    <relationship identifier="id-rel-${++n}" source="${xid(r.source)}" target="${xid(r.target)}" xsi:type="Association" isDirected="true">\n      <name xml:lang="en">${x(r.type)}</name>${r.description ? `\n      <documentation xml:lang="en">${x(r.description)}</documentation>` : ''}${p}\n    </relationship>`);
  }
  if (rels.length) {
    L.push('  <relationships>');
    L.push(...rels);
    L.push('  </relationships>');
  }

  if (used.size) {
    L.push('  <propertyDefinitions>');
    for (const k of propNames.filter((k) => used.has(k))) {
      L.push(`    <propertyDefinition identifier="${propId(k)}" type="string">\n      <name xml:lang="en">${x(k)}</name>\n    </propertyDefinition>`);
    }
    L.push('  </propertyDefinitions>');
  }

  const caps = pack.elements.filter((e) => e.type === 'capability');
  if (caps.length) {
    const boxes = layout(caps);
    L.push('  <views>');
    L.push('    <diagrams>');
    L.push('      <view identifier="id-view-capability-map" xsi:type="Diagram">');
    L.push('        <name xml:lang="en">Capability Map</name>');
    L.push('        <documentation xml:lang="en">Generated by /mapmyenterprise. Colours: green = maturity meets importance, amber = gap of 1, red = gap of 2 or more, blue = not assessed.</documentation>');
    const emit = (b: Box, indent: string) => {
      L.push(`${indent}<node identifier="${b.id}" elementRef="${xid(b.el.id)}" xsi:type="Element" x="${b.x}" y="${b.y}" w="${b.w}" h="${b.h}">`);
      L.push(`${indent}  <style>${fill(b.el)}<lineColor r="92" g="92" b="92"/></style>`);
      for (const c of b.children) emit(c, indent + '  ');
      L.push(`${indent}</node>`);
    };
    for (const b of boxes) emit(b, '        ');
    L.push('      </view>');
    L.push('    </diagrams>');
    L.push('  </views>');
  }
  L.push('</model>');
  return L.join('\n') + '\n';
}
