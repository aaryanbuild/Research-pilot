import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FunctionTool } from '@google/adk';
import { extractText } from 'unpdf';

const DOCS_DIR = fileURLToPath(new URL('../docs', import.meta.url));
const TEXT_EXTENSIONS = new Set(['.txt', '.md', '.csv', '.json', '.log']);
const STOP_WORDS = new Set(['a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'how', 'in', 'is', 'of', 'on', 'or', 'that', 'the', 'to', 'what', 'with']);

function tokenize(query) {
  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  return tokens.length > 0 ? [...new Set(tokens)] : [query.toLowerCase().trim()].filter(Boolean);
}

function scoreText(text, tokens) {
  const lower = text.toLowerCase();
  let score = 0;
  for (const token of tokens) {
    if (lower.includes(token)) {
      score += 1;
    }
  }
  return score;
}

async function listFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listFiles(fullPath)));
    } else if (entry.isFile()) {
      files.push(fullPath);
    }
  }
  return files;
}

function searchTextContent(filename, content, tokens) {
  const lines = content.split(/\r?\n/);
  const matches = [];
  let start = 0;

  while (start < lines.length) {
    while (start < lines.length && !lines[start].trim()) {
      start += 1;
    }
    if (start >= lines.length) {
      break;
    }
    let end = start;
    while (end + 1 < lines.length && lines[end + 1].trim()) {
      end += 1;
    }
    const block = lines.slice(start, end + 1).join(' ').trim();
    const score = scoreText(block, tokens);
    if (score > 0) {
      matches.push({
        filename,
        source_type: 'doc',
        page: start === end ? `line ${start + 1}` : `lines ${start + 1}-${end + 1}`,
        snippet: block.slice(0, 500),
        score,
      });
    }
    start = end + 1;
  }
  return matches;
}

async function searchPdfContent(filename, buffer, tokens) {
  const { text: pages } = await extractText(new Uint8Array(buffer), { mergePages: false });
  const matches = [];
  pages.forEach((pageText, index) => {
    const normalized = pageText.replace(/\s+/g, ' ').trim();
    if (!normalized) {
      return;
    }
    const score = scoreText(normalized, tokens);
    if (score > 0) {
      matches.push({
        filename,
        source_type: 'doc',
        page: `page ${index + 1}`,
        snippet: normalized.slice(0, 500),
        score,
      });
    }
  });
  return matches;
}

export async function searchDocs({ query, maxResults = 5 }) {
  const trimmed = typeof query === 'string' ? query.trim() : '';
  if (!trimmed) {
    return { query: '', results: [], error: 'Query must be a non-empty string.' };
  }
  if (!existsSync(DOCS_DIR)) {
    return { query: trimmed, results: [], message: 'No /docs directory found.' };
  }

  const tokens = tokenize(trimmed);
  const limit = Number.isInteger(maxResults) && maxResults > 0 ? Math.min(maxResults, 20) : 5;
  const files = await listFiles(DOCS_DIR);
  const allMatches = [];

  for (const filePath of files) {
    const ext = path.extname(filePath).toLowerCase();
    const relativeName = path.relative(DOCS_DIR, filePath).replaceAll('\\', '/');
    if (ext === '.pdf') {
      const buffer = await readFile(filePath);
      allMatches.push(...(await searchPdfContent(relativeName, buffer, tokens)));
    } else if (TEXT_EXTENSIONS.has(ext)) {
      const content = await readFile(filePath, 'utf8');
      allMatches.push(...searchTextContent(relativeName, content, tokens));
    }
  }

  allMatches.sort((a, b) => b.score - a.score);
  return {
    query: trimmed,
    results: allMatches.slice(0, limit),
  };
}

export const searchDocsTool = new FunctionTool({
  name: 'search_docs',
  description: 'Searches text and PDF files in the /docs folder and returns matching snippets with filenames and page/line locations.',
  parameters: {
    type: 'OBJECT',
    properties: {
      query: {
        type: 'STRING',
        description: 'Keywords or question to search for in /docs.',
      },
      maxResults: {
        type: 'INTEGER',
        description: 'Maximum number of matching snippets to return (default 5).',
      },
    },
    required: ['query'],
  },
  execute: searchDocs,
});
