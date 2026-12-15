import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

let cachedRoot: string | undefined;

/** Folder of the installed "mapmyenterprise" package (holds catalogs/, schema/, skills/). */
export function packageRoot(): string {
  if (cachedRoot) return cachedRoot;
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 8; i++) {
    const pj = join(dir, 'package.json');
    if (existsSync(pj)) {
      try {
        const name = JSON.parse(readFileSync(pj, 'utf8')).name;
        if (name === 'mapmyenterprise') return (cachedRoot = dir);
      } catch {
        /* ignore */
      }
    }
    const up = dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  // Fallback: next to the bundle (dist/..)
  return (cachedRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..'));
}

export function packageVersion(): string {
  try {
    return JSON.parse(readFileSync(join(packageRoot(), 'package.json'), 'utf8')).version ?? '0.0.0';
  } catch {
    return '0.0.0';
  }
}

/** Built-in catalogs folder; MME_CATALOGS_DIR overrides it (used by tests). */
export function builtinCatalogsDir(): string {
  return process.env.MME_CATALOGS_DIR ? resolve(process.env.MME_CATALOGS_DIR) : join(packageRoot(), 'catalogs');
}

export function schemaDir(): string {
  return join(packageRoot(), 'schema');
}

export function skillsDir(): string {
  return join(packageRoot(), 'skills');
}

/**
 * How an MCP client starts the server. An installed package (inside node_modules, e.g. via npx)
 * is started with npx; a local copy such as a clone of the repository is started with node and
 * the absolute path of its bundle, so the configuration works before the npm package exists.
 */
export function mcpLaunch(root: string = packageRoot()): { command: string; args: string[]; local: boolean } {
  if (root.split(/[\\/]/).includes('node_modules')) return { command: 'npx', args: ['-y', 'mapmyenterprise', 'mcp'], local: false };
  return { command: 'node', args: [join(root, 'dist', 'mapmyenterprise.mjs'), 'mcp'], local: true };
}

/**
 * Resolve the model folder (spec §2): --model flag, MME_MODEL_DIR, nearest ancestor with mme.yaml, cwd.
 */
export function resolveModelDir(flag?: string, cwd: string = process.cwd()): string {
  if (flag) return resolve(cwd, flag);
  if (process.env.MME_MODEL_DIR) return resolve(cwd, process.env.MME_MODEL_DIR);
  let dir = resolve(cwd);
  for (;;) {
    if (existsSync(join(dir, 'mme.yaml'))) return dir;
    const up = dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  return resolve(cwd);
}

export function isDir(p: string): boolean {
  try {
    return statSync(p).isDirectory();
  } catch {
    return false;
  }
}
