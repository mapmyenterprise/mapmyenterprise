import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderViewerHtml, embedJson, type ViewerPack } from './render.ts';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/pack.json', import.meta.url), 'utf8')) as ViewerPack;

function dataBlock(html: string): string {
  const m = html.match(/<script type="application\/json" id="mme-data">([\s\S]*?)<\/script>/);
  assert.ok(m, 'embedded data block present');
  return m[1];
}

test('renders a complete HTML document', () => {
  const html = renderViewerHtml(fixture);
  assert.match(html, /^<!DOCTYPE html>\n<html lang="en"/);
  assert.match(html, /<title>SouthGate Inc\. \u2013 enterprise map<\/title>/);
  assert.ok(html.includes('<style>') && html.includes('</style>'));
  assert.ok(html.trimEnd().endsWith('</html>'));
  assert.equal((html.match(/<script/g) ?? []).length, 2, 'one data block and one script');
});

test('embeds the pack as JSON that parses back to the same data', () => {
  const html = renderViewerHtml(fixture);
  assert.deepEqual(JSON.parse(dataBlock(html)), fixture);
});

test('makes no external requests: the only URL is the footer link', () => {
  const html = renderViewerHtml(fixture);
  const outside = html.replace(dataBlock(html), '');
  const urls = outside.match(/https?:\/\/[^\s"'<>)]*/g) ?? [];
  assert.deepEqual([...new Set(urls)], ['https://mapmyenterprise.com']);
  assert.doesNotMatch(outside, /<link\b|<img\b|<iframe\b|@import|url\(\s*['"]?(https?:)?\/\//i);
  assert.doesNotMatch(outside, /\bsrc=/i, 'no src attributes at all');
});

test('escapes script-breaking sequences in the data', () => {
  const evil: ViewerPack = {
    ...fixture,
    model: { ...fixture.model, organisation: { name: 'Acme </script><script>alert(1)</script> & <!-- co' } },
    elements: [{ id: 'cap-x', type: 'capability', name: 'Line\u2028separator\u2029here', description: '</SCRIPT>', level: 1 }],
    relations: [],
  };
  const html = renderViewerHtml(evil);
  const data = dataBlock(html);
  assert.ok(!/<\/script/i.test(data), 'no closing script tag inside the data');
  assert.ok(!data.includes('<!--'));
  assert.ok(!data.includes('\u2028') && !data.includes('\u2029'));
  assert.deepEqual(JSON.parse(data), evil);
  assert.match(html, /<title>Acme &lt;\/script&gt;/, 'title is HTML-escaped');
});

test('embedJson escapes <, >, & and line separators', () => {
  assert.equal(embedJson({ a: '<b>&\u2028' }), '{"a":"\\u003cb\\u003e\\u0026\\u2028"}');
});

test('survives a minimal pack without coverage or gaps', () => {
  const html = renderViewerHtml({ mme: '0.1', generated_at: '2026-12-14T00:00:00Z', model: { name: 'Empty', organisation: { name: 'Empty Co' } }, elements: [], relations: [] });
  assert.match(html, /<title>Empty Co \u2013 enterprise map<\/title>/);
});
