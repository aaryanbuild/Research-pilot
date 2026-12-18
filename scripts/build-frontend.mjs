import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = fileURLToPath(new URL('..', import.meta.url));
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

console.log(
  `Built frontend into dist/ with API_BASE_URL=${apiBaseUrl ? apiBaseUrl : '(same-origin)'}`,
);
