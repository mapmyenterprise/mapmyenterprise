import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { loadModel, writeElement } from './model.ts';
import { checkElementStandalone } from './validate.ts';
import type { Element, ElementType } from './types.ts';
import { PREFIX, isElementType, normalizeName, slugify, today } from './types.ts';
import { MmeError } from './ops.ts';

/** RFC 4180 CSV parser with delimiter detection (comma, semicolon, tab). */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] ?? '';
  const delims = [',', ';', '\t'];
  const delim = delims.map((d) => ({ d, n: firstLine.split(d).length })).sort((a, b) => b.n - a.n)[0].d;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inQuotes) {
      if (c === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === delim) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((f) => f.trim() !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f.trim() !== '')) rows.push(row);
  return rows;
}

const HEADER_GUESSES: Record<string, string[]> = {
  id: ['id', 'mmeid', 'elementid'],
  name: ['name', 'application', 'app', 'applicationname', 'system', 'systemname', 'title', 'anwendung', 'bezeichnung'],
  description: ['description', 'beschreibung', 'purpose', 'notes', 'comment', 'kommentar'],
  vendor: ['vendor', 'manufacturer', 'hersteller', 'supplier', 'anbieter'],
  product_name: ['product', 'productname', 'produkt', 'software'],
  owner: ['owner', 'responsible', 'businessowner', 'verantwortlich', 'applicationowner'],
  hosting: ['hosting', 'deployment', 'betrieb'],
  lifecycle: ['lifecycle', 'status', 'lebenszyklus', 'state'],
  disposition: ['disposition', 'time', 'apmstatus', 'timeclassification', 'strategy'],
  users: ['users', 'usercount', 'nutzer', 'anzahlnutzer'],
  annual_cost: ['cost', 'annualcost', 'costs', 'kosten', 'jahreskosten', 'licensecost'],
  aliases: ['aliases', 'alias', 'aka', 'othernames'],
  tags: ['tags', 'tag', 'category', 'kategorie'],
  kind: ['kind', 'typ', 'type'],
  version: ['version'],
  parent: ['parent', 'parentid', 'uebergeordnet', 'übergeordnet', 'reportsto'],
  headcount: ['headcount', 'employees', 'mitarbeiter', 'fte', 'staff'],
  classification: ['classification', 'klassifizierung', 'schutzbedarf'],
  level: ['level', 'ebene'],
};

const SYNONYMS: Record<string, Record<string, string>> = {
  hosting: { 'on-premise': 'on_premise', onpremise: 'on_premise', onprem: 'on_premise', 'on-prem': 'on_premise', lokal: 'on_premise', saas: 'saas', cloud: 'public_cloud', publiccloud: 'public_cloud', privatecloud: 'private_cloud', hybrid: 'hybrid', iaas: 'public_cloud', paas: 'public_cloud' },
  lifecycle: { active: 'active', inuse: 'active', production: 'active', live: 'active', aktiv: 'active', planned: 'planned', plan: 'planned', geplant: 'planned', phaseout: 'phasing_out', phasingout: 'phasing_out', sunset: 'phasing_out', retiring: 'phasing_out', retired: 'retired', decommissioned: 'retired', abgeschaltet: 'retired' },
  disposition: { t: 'tolerate', tolerate: 'tolerate', i: 'invest', invest: 'invest', m: 'migrate', migrate: 'migrate', e: 'eliminate', eliminate: 'eliminate' },
};

function guessField(header: string): string | undefined {
  const h = normalizeName(header);
  for (const [field, guesses] of Object.entries(HEADER_GUESSES)) if (guesses.includes(h)) return field;
  return undefined;
}

export interface ImportInput {
  type?: ElementType;
  csv?: string;
  path?: string;
  mapping?: Record<string, string>;
  dry_run?: boolean;
  source?: string;
}

export interface ImportPlanItem {
  action: 'create' | 'update' | 'skip';
  id: string;
  name: string;
  row: number;
  changes?: string[];
  reason?: string;
}

export function importTable(dir: string, input: ImportInput) {
  const type = input.type ?? 'application';
  if (!isElementType(type)) throw new MmeError(`Unknown type "${type}".`);
  let text = input.csv;
  if (!text && input.path) text = readFileSync(input.path, 'utf8');
  if (!text) throw new MmeError('Provide "csv" (text) or "path" (file).');
  const rows = parseCsv(text);
  if (rows.length < 2) throw new MmeError('The CSV needs a header row and at least one data row.');
  const header = rows[0].map((h) => h.trim());
  const mapping: Record<number, string> = {};
  const unmapped: string[] = [];
  header.forEach((h, i) => {
    const explicit = input.mapping?.[h];
    const field = explicit ?? guessField(h);
    if (field && field !== 'ignore' && field !== '-') mapping[i] = field;
    else unmapped.push(h);
  });
  if (!Object.values(mapping).includes('name')) {
    throw new MmeError(`No column is mapped to "name". Columns: ${header.join(', ')}. Pass mapping, e.g. {"${header[0]}": "name"}.`);
  }
  const model = loadModel(dir);
  if (!model.manifest) throw new MmeError(`No model in ${dir}.`);
  const source = input.source ?? `import:${input.path ? basename(input.path) : 'csv'} (${today()})`;

  // index existing elements of the type by normalised name/alias/id
  const index = new Map<string, Element>();
  for (const el of model.elements.values()) {
    if (el.type !== type) continue;
    index.set(normalizeName(el.id), el);
    index.set(normalizeName(el.name), el);
    for (const a of el.aliases ?? []) index.set(normalizeName(a), el);
  }
  const plan: ImportPlanItem[] = [];
  const pending = new Map<string, Element>();
  const usedIds = new Set(model.elements.keys());

  rows.slice(1).forEach((r, idx) => {
    const rowNo = idx + 2;
    const rec: Record<string, unknown> = {};
    const extra: Record<string, unknown> = {};
    for (const [i, field] of Object.entries(mapping)) {
      const raw = (r[Number(i)] ?? '').trim();
      if (!raw) continue;
      let v: unknown = raw;
      if (field in SYNONYMS) {
        const mapped = SYNONYMS[field][normalizeName(raw)];
        if (!mapped) { extra[header[Number(i)]] = raw; continue; }
        v = mapped;
      } else if (field === 'annual_cost') {
        const n = Number(raw.replace(/[^\d.,-]/g, '').replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'));
        if (Number.isFinite(n)) v = n; else { extra[header[Number(i)]] = raw; continue; }
      } else if (field === 'users') {
        v = /^\d+$/.test(raw) ? Number(raw) : raw;
      } else if (field === 'headcount' || field === 'level') {
        if (/^\d+$/.test(raw)) v = Number(raw); else { extra[header[Number(i)]] = raw; continue; }
      } else if (field === 'aliases' || field === 'tags') {
        v = raw.split(/[,;|]/).map((s) => s.trim()).filter(Boolean);
      }
      rec[field] = v;
    }
    for (const h of unmapped) {
      const i = header.indexOf(h);
      const raw = (r[i] ?? '').trim();
      if (raw) extra[h] = raw;
    }
    const name = String(rec.name ?? '').trim();
    if (!name) { plan.push({ action: 'skip', id: '', name: '', row: rowNo, reason: 'empty name' }); return; }
    const keys = [rec.id, name, ...((rec.aliases as string[]) ?? [])].filter(Boolean).map((k) => normalizeName(String(k)));
    const match = keys.map((k) => index.get(k)).find(Boolean) ?? keys.map((k) => pending.get(k)).find(Boolean);
    if (match) {
      const changes: string[] = [];
      for (const [k, v] of Object.entries(rec)) {
        if (k === 'id' || k === 'name') continue;
        if (k === 'aliases') {
          const add = (v as string[]).filter((a) => !(match.aliases ?? []).includes(a) && a !== match.name);
          if (add.length) { match.aliases = [...(match.aliases ?? []), ...add]; changes.push(`aliases +${add.join(', ')}`); }
        } else if (match[k] === undefined || match[k] === '') {
          match[k] = v;
          changes.push(k);
        }
      }
      if (normalizeName(name) !== normalizeName(match.name) && !(match.aliases ?? []).includes(name)) {
        match.aliases = [...(match.aliases ?? []), name];
        changes.push(`alias ${name}`);
      }
      if (Object.keys(extra).length) {
        const before = JSON.stringify(match.extra ?? {});
        match.extra = { ...extra, ...(match.extra ?? {}) };
        if (JSON.stringify(match.extra) !== before) changes.push('extra');
      }
      const isNew = pending.has(normalizeName(match.name)) || [...pending.values()].includes(match);
      plan.push({ action: changes.length ? 'update' : 'skip', id: match.id, name: match.name, row: rowNo, changes, reason: changes.length ? undefined : isNew ? 'duplicate row in file' : 'already up to date' });
      if (changes.length && !isNew) pending.set(`__upd_${match.id}`, match);
      return;
    }
    let id = typeof rec.id === 'string' && rec.id.startsWith(PREFIX[type]) ? rec.id : `${PREFIX[type]}${slugify(name) || 'item'}`;
    let n = 2;
    while (usedIds.has(id)) id = `${PREFIX[type]}${slugify(name) || 'item'}-${n++}`;
    usedIds.add(id);
    const el: Element = { ...(rec as Partial<Element>), id, type, name, provenance: { status: 'proposed', confidence: 'medium', source, by: 'agent', updated: today() } } as Element;
    if (Object.keys(extra).length) el.extra = extra;
    pending.set(normalizeName(name), el);
    for (const a of (rec.aliases as string[]) ?? []) pending.set(normalizeName(a), el);
    plan.push({ action: 'create', id, name, row: rowNo });
  });

  // resolve parent names to ids (parents may be given by name in spreadsheets)
  for (const el of new Set<Element>(pending.values())) {
    if (typeof el.parent !== 'string' || model.elements.has(el.parent)) continue;
    const key = normalizeName(el.parent);
    const hit = index.get(key) ?? pending.get(key);
    if (hit && hit !== el) el.parent = hit.id;
    else {
      el.extra = { ...(el.extra ?? {}), parent: el.parent };
      delete el.parent;
    }
  }

  const dryRun = input.dry_run ?? true;
  const written: string[] = [];
  const rejected: { id: string; errors: string[] }[] = [];
  if (!dryRun) {
    const unique = new Set<Element>(pending.values());
    for (const el of unique) {
      const errs = checkElementStandalone(el);
      if (errs.length) { rejected.push({ id: el.id, errors: errs.map((e) => e.message) }); continue; }
      writeElement(model, el);
      written.push(el.id);
    }
  }
  const summary = { create: plan.filter((p) => p.action === 'create').length, update: plan.filter((p) => p.action === 'update').length, skip: plan.filter((p) => p.action === 'skip').length };
  return {
    dry_run: dryRun,
    type,
    columns: header.map((h, i) => ({ column: h, field: mapping[i] ?? '(extra)' })),
    summary,
    plan,
    ...(dryRun ? { next: 'Review the plan with the user, adjust mapping if needed, then call again with dry_run: false.' } : { written, rejected }),
  };
}
