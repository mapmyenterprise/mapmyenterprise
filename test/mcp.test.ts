import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, tempDir } from './helpers.ts';

const BUNDLE = join(ROOT, 'dist', 'mapmyenterprise.mjs');

/** Minimal JSON-RPC client over stdio (newline-delimited JSON). */
function startServer(modelDir: string) {
  const child = spawn(process.execPath, [BUNDLE, 'mcp', '--model', modelDir], { stdio: ['pipe', 'pipe', 'pipe'] });
  let buf = '';
  const waiting = new Map<number, (msg: Record<string, unknown>) => void>();
  child.stdout.on('data', (d: Buffer) => {
    buf += d.toString('utf8');
    let i: number;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      const msg = JSON.parse(line);
      if (typeof msg.id === 'number' && waiting.has(msg.id)) {
        waiting.get(msg.id)!(msg);
        waiting.delete(msg.id);
      }
    }
  });
  let next = 1;
  const request = (method: string, params: unknown = {}) =>
    new Promise<Record<string, any>>((resolve, reject) => {
      const id = next++;
      const timer = setTimeout(() => reject(new Error(`timeout waiting for ${method}`)), 10000);
      waiting.set(id, (m) => {
        clearTimeout(timer);
        resolve(m as Record<string, any>);
      });
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });
  const notify = (method: string, params: unknown = {}) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n');
  return { child, request, notify };
}

test('MCP server over stdio: initialize, list tools, init, upsert, validate', { skip: !existsSync(BUNDLE) && 'run npm run build first' }, async () => {
  const dir = join(tempDir(), 'map');
  const { child, request, notify } = startServer(dir);
  try {
    const init = await request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } });
    assert.equal(init.result.serverInfo.name, 'mapmyenterprise');
    assert.ok(init.result.instructions.includes('proposes'));
    notify('notifications/initialized');

    const tools = await request('tools/list');
    const names = tools.result.tools.map((t: { name: string }) => t.name).sort();
    assert.equal(names.length, 19, names.join(','));
    for (const n of ['mme_init', 'mme_status', 'mme_upsert', 'mme_link', 'mme_validate', 'mme_export', 'mme_next_questions', 'mme_catalog', 'mme_import', 'mme_impact']) assert.ok(names.includes(n), n);

    const call = async (name: string, args: unknown) => {
      const r = await request('tools/call', { name, arguments: args });
      assert.ok(!r.error, JSON.stringify(r.error));
      return { isError: !!r.result.isError, data: r.result.isError ? r.result.content[0].text : JSON.parse(r.result.content[0].text) };
    };
    const created = await call('mme_init', { organisation: { name: 'Stdio Test GmbH', country: 'AT' }, occasion: 'baseline' });
    assert.equal(created.isError, false, created.data);
    const up = await call('mme_upsert', {
      elements: [
        { id: 'cap-sales', name: 'Sales', provenance: { source: 'test', confidence: 'high' } },
        { id: 'app-crm', name: 'CRM', vendor: 'Example', relations: [{ type: 'supports', target: 'cap-sales' }], provenance: { source: 'test' } },
      ],
    });
    assert.deepEqual(up.data.created, ['cap-sales', 'app-crm']);
    const crm = await call('mme_get', { id: 'app-crm' });
    assert.equal(crm.data.element.vendor, 'Example', 'type-specific fields must pass through the MCP input schema');
    const val = await call('mme_validate', {});
    assert.equal(val.data.valid, true, JSON.stringify(val.data));
    const status = await call('mme_status', {});
    assert.equal(status.data.elements, 2);
    const bad = await call('mme_get', { id: 'cap-missing' });
    assert.equal(bad.isError, true);

    const progress = await call('mme_progress', { open_questions: [{ phase: 'init', text: 'Who sponsors the map?', proposal: 'The CEO', options: ['CEO', 'CFO'] }] });
    assert.deepEqual(progress.data.open_questions_added, ['INIT-1']);
    const open = await call('mme_survey', { action: 'open' });
    assert.equal(open.isError, false, open.data);
    assert.deepEqual([open.data.questions, open.data.without_proposal], [1, []]);
    assert.match(await (await fetch(open.data.url)).text(), /Who sponsors the map/);
    const closed = await call('mme_survey', { action: 'close' });
    assert.equal(closed.data.closed, true);
    assert.equal((await call('mme_survey', { action: 'import' })).isError, true, 'no answers yet');
    await call('mme_survey', { action: 'open' });

    const prompts = await request('prompts/list');
    assert.equal(prompts.result.prompts.length, 9);
    const res = await request('resources/read', { uri: 'mme://schema/element' });
    assert.match(res.result.contents[0].text, /mme-core element/);
    // An open survey page does not keep the server alive when its client is gone.
    const exit = new Promise((resolve) => child.on('exit', resolve));
    child.stdin.end();
    const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('server still running')), 8000).unref());
    assert.equal(await Promise.race([exit, timeout]), 0);
  } finally {
    child.kill();
  }
});
