import { createServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { buildSurvey, cleanAnswers, readAnswers, saveAnswers, surveyKey } from '../core/survey.ts';
import type { SurveyOptions } from '../core/survey.ts';
import { loadModel } from '../core/model.ts';
import { renderSurveyHtml } from './page.ts';

export const DEFAULT_SURVEY_PORT = 4747;
const MAX_BODY = 2_000_000;

export interface SurveyServer {
  url: string;
  port: number;
  close: () => Promise<void>;
}

const listen = (server: Server, port: number) =>
  new Promise<number>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      server.off('error', reject);
      resolve((server.address() as { port: number }).port);
    });
  });

/**
 * Serve the survey page on this computer only (127.0.0.1). GET / builds the page from the map as it is now,
 * GET /answers returns the saved answers, POST /answers merges new ones into survey/answers.json.
 * background: do not keep the process alive for the page (the MCP server ends with its client).
 */
export async function startSurveyServer(dir: string, opts: SurveyOptions = {}, port?: number, run: { background?: boolean } = {}): Promise<SurveyServer> {
  buildSurvey(dir, opts); // report wrong options now, not in the browser
  let hosts = new Set<string>();

  const send = (res: ServerResponse, status: number, type: string, body: string) => {
    res.writeHead(status, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer' });
    res.end(body);
  };
  const json = (res: ServerResponse, status: number, data: unknown) => send(res, status, 'application/json', JSON.stringify(data));

  const handle = async (req: IncomingMessage, res: ServerResponse) => {
    // Other websites open in the same browser must not read or write answers: refuse foreign host names
    // (DNS rebinding) and foreign origins, and accept JSON only (a plain form post needs no permission).
    if (!hosts.has(req.headers.host ?? '')) return json(res, 403, { error: 'unknown host' });
    const origin = req.headers.origin;
    if (origin !== undefined && !hosts.has(origin.replace(/^http:\/\//, ''))) return json(res, 403, { error: 'foreign origin' });
    const path = (req.url ?? '/').split('?')[0];
    if (req.method === 'GET' && path === '/') return send(res, 200, 'text/html', renderSurveyHtml(buildSurvey(dir, opts), 'server'));
    if (req.method === 'GET' && path === '/answers') {
      const saved = readAnswers(dir);
      return json(res, 200, saved && saved.key === surveyKey(loadModel(dir)) ? saved : {});
    }
    if (req.method === 'POST' && path === '/answers') {
      if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) return json(res, 415, { error: 'send JSON' });
      let size = 0;
      const chunks: Buffer[] = [];
      for await (const c of req) {
        size += (c as Buffer).length;
        if (size > MAX_BODY) return json(res, 413, { error: 'too large' });
        chunks.push(c as Buffer);
      }
      const answers = cleanAnswers(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      if (answers.key !== surveyKey(loadModel(dir))) return json(res, 409, { error: 'these answers belong to another map' });
      return json(res, 200, saveAnswers(dir, answers));
    }
    return json(res, 404, { error: 'not found' });
  };
  const server = createServer((req, res) => {
    handle(req, res).catch((e) => {
      if (!res.headersSent) json(res, 400, { error: (e as Error).message });
      else res.end();
    });
  });

  let bound: number;
  try {
    bound = await listen(server, port ?? DEFAULT_SURVEY_PORT);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw e;
    if (port) throw new Error(`Port ${port} is already in use. Choose another one, or leave it out to use a free port.`);
    bound = await listen(server, 0);
  }
  if (run.background) server.unref();
  hosts = new Set([`127.0.0.1:${bound}`, `localhost:${bound}`]);
  return {
    url: `http://127.0.0.1:${bound}/`,
    port: bound,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
