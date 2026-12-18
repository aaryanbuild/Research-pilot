import { existsSync, mkdirSync } from 'node:fs';
import { readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import multer from 'multer';
import { InMemoryRunner } from '@google/adk';
import { researchPipeline, runPipelineTurn } from '../agents/pipeline.js';

const PORT = Number(process.env.PORT) || 3000;
const USER_ID = 'web-user';
const DOCS_DIR = fileURLToPath(new URL('../docs', import.meta.url));
const FRONTEND_DIR = fileURLToPath(new URL('../frontend', import.meta.url));
const ALLOWED_EXTENSIONS = new Set(['.txt', '.md', '.csv', '.json', '.log', '.pdf']);
const ALLOWED_ORIGINS = (process.env.CORS_ORIGIN || '*')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const STAGE_LABELS = {
  planner_agent: 'Planning sub-questions...',
  research_parallel_agent: 'Researching web & /docs...',
  web_researcher: 'Searching web...',
  doc_researcher: 'Searching /docs files...',
  verifier_agent: 'Verifying claims & citations...',
  writer_agent: 'Writing Markdown report...',
};

mkdirSync(DOCS_DIR, { recursive: true });

const app = express();
const runner = new InMemoryRunner({ agent: researchPipeline });
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 10 },
});

app.use((req, res, next) => {
  const requestOrigin = typeof req.headers.origin === 'string' ? req.headers.origin.replace(/\/+$/, '') : '';
  if (ALLOWED_ORIGINS.includes('*')) {
    res.setHeader('Access-Control-Allow-Origin', '*');
  } else if (requestOrigin && ALLOWED_ORIGINS.includes(requestOrigin)) {
    res.setHeader('Access-Control-Allow-Origin', requestOrigin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

app.use(express.json());
app.use(express.static(FRONTEND_DIR));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, status: 'healthy' });
});

app.get('/api/docs', async (_req, res, next) => {
  try {
    if (!existsSync(DOCS_DIR)) {
      res.json({ files: [] });
      return;
    }
    const entries = await readdir(DOCS_DIR, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
      if (!entry.isFile()) {
        continue;
      }
      const ext = path.extname(entry.name).toLowerCase();
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        continue;
      }
      const info = await stat(path.join(DOCS_DIR, entry.name));
      files.push({ name: entry.name, size: info.size });
    }
    files.sort((a, b) => a.name.localeCompare(b.name));
    res.json({ files });
  } catch (err) {
    next(err);
  }
});

app.post('/api/upload', upload.array('files', 10), async (req, res, next) => {
  try {
    const incoming = req.files;
    if (!Array.isArray(incoming) || incoming.length === 0) {
      res.status(400).json({ error: 'Select at least one text or PDF file to upload.' });
      return;
    }

    const saved = [];
    for (const file of incoming) {
      const safeName = path.basename(file.originalname).replace(/[^\w.\- ]+/g, '_');
      const ext = path.extname(safeName).toLowerCase();
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        res.status(400).json({
          error: `Unsupported file type "${ext}" for ${safeName}. Allowed: ${[...ALLOWED_EXTENSIONS].join(', ')}`,
        });
        return;
      }
      await writeFile(path.join(DOCS_DIR, safeName), file.buffer);
      saved.push({ name: safeName, size: file.size });
    }

    res.json({ uploaded: saved });
  } catch (err) {
    next(err);
  }
});

app.post('/api/research', async (req, res) => {
  const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
  const requestedSessionId =
    typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';

  if (!question) {
    res.status(400).json({ error: 'Question is required.' });
    return;
  }

  let session;
  if (requestedSessionId) {
    session = await runner.sessionService.getSession({
      appName: runner.appName,
      userId: USER_ID,
      sessionId: requestedSessionId,
    });
    if (!session) {
      res.status(404).json({ error: 'Session not found. Start a new research query.' });
      return;
    }
  } else {
    session = await runner.sessionService.createSession({
      appName: runner.appName,
      userId: USER_ID,
    });
  }

  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const send = (payload) => {
    res.write(`${JSON.stringify(payload)}\n`);
  };

  let lastStage = '';
  send({ type: 'session', sessionId: session.id });
  send({ type: 'progress', stage: 'planner_agent', label: STAGE_LABELS.planner_agent });
  lastStage = 'planner_agent';

  try {
    const { state, writerText } = await runPipelineTurn({
      runner,
      userId: USER_ID,
      sessionId: session.id,
      prompt: question,
      onProgress: ({ agent }) => {
        if (agent !== lastStage && STAGE_LABELS[agent]) {
          lastStage = agent;
          send({ type: 'progress', stage: agent, label: STAGE_LABELS[agent] });
        }
      },
      onWarning: (message) => {
        send({ type: 'warning', message });
      },
    });

    send({
      type: 'result',
      sessionId: session.id,
      isFollowUp: Boolean(requestedSessionId),
      markdown: state.final_report || writerText || '',
      stats: {
        subQuestions: Array.isArray(state.sub_questions) ? state.sub_questions.length : 0,
        webFindings: Array.isArray(state.web_findings) ? state.web_findings.length : 0,
        docFindings: Array.isArray(state.doc_findings) ? state.doc_findings.length : 0,
        verifiedFindings: Array.isArray(state.verified_findings) ? state.verified_findings.length : 0,
      },
    });
  } catch (err) {
    send({
      type: 'error',
      message: err instanceof Error ? err.message : String(err),
    });
  } finally {
    res.end();
  }
});

app.use((err, _req, res, _next) => {
  res.status(400).json({ error: err instanceof Error ? err.message : 'Request failed.' });
});

const server = app.listen(PORT, () => {
  console.log(`ResearchPilot UI running at http://localhost:${PORT}`);
});

async function shutdown() {
  server.close();
  await runner.close();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
