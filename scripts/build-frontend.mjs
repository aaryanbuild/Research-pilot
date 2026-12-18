import { existsSync } from 'node:fs';
import { cp, mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const cwd = process.cwd();
const ROOT_DIR = existsSync(path.join(cwd, 'frontend'))
  ? cwd
  : fileURLToPath(new URL('..', import.meta.url));
const FRONTEND_DIR = path.join(ROOT_DIR, 'frontend');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const apiBaseUrl = (process.env.API_BASE_URL || '').trim().replace(/\/+$/, '');

await rm(DIST_DIR, { recursive: true, force: true });
await mkdir(DIST_DIR, { recursive: true });
await cp(FRONTEND_DIR, DIST_DIR, { recursive: true });
await writeFile(
  path.join(DIST_DIR, 'config.js'),
  `window.RESEARCH_PILOT_API_BASE = ${JSON.stringify(apiBaseUrl)};\n`,
  'utf8',
);

const files = await readdir(DIST_DIR);
console.log(
  `Built frontend into ${DIST_DIR} (${files.join(', ')}) with API_BASE_URL=${apiBaseUrl ? apiBaseUrl : '(same-origin)'}`,
);
