import assert from 'node:assert/strict';
import { InMemoryRunner } from '@google/adk';
import { docResearcher } from './agents/doc_researcher.js';
import { researchParallelAgent } from './agents/research_team.js';
import { searchDocs } from './tools/search_docs.js';

function assertClaimsShape(claims, expectedSourceType) {
  assert.ok(Array.isArray(claims), `Expected ${expectedSourceType} findings to be an array`);
  assert.ok(claims.length > 0, `Expected at least 1 ${expectedSourceType} claim`);
  for (const item of claims) {
    assert.equal(typeof item.claim, 'string');
    assert.equal(item.source_type, expectedSourceType);
    assert.equal(typeof item.source, 'string');
    assert.equal(typeof item.url_or_page, 'string');
    assert.equal(typeof item.snippet, 'string');
  }
}

// 1. Direct verification of /docs search tool across text and PDF files
const toolResult = await searchDocs({ query: 'solid-state battery 450 Wh/kg charging' });
assert.ok(
  toolResult.results.some((r) => r.filename.endsWith('.md')),
  'Expected search_docs to match markdown file in /docs'
);
assert.ok(
  toolResult.results.some((r) => r.filename.endsWith('.pdf') && r.page.startsWith('page ')),
  'Expected search_docs to match PDF file with page number in /docs'
);
console.log('search_docs tool matches:', toolResult.results.length);

const query =
  process.argv.slice(2).join(' ').trim() ||
  'What energy density, thermal stability, and fast charging results exist for solid-state batteries?';

// 2. Run doc_researcher standalone to verify outputKey "doc_findings"
const docRunner = new InMemoryRunner({ agent: docResearcher });
try {
  const session = await docRunner.sessionService.createSession({
    appName: docRunner.appName,
    userId: 'user',
  });

  for await (const event of docRunner.runAsync({
    userId: 'user',
    sessionId: session.id,
    newMessage: { role: 'user', parts: [{ text: query }] },
  })) {
    if (event.errorMessage) {
      throw new Error(`doc_researcher error (${event.errorCode ?? 'UNKNOWN'}): ${event.errorMessage}`);
    }
  }

  const updated = await docRunner.sessionService.getSession({
    appName: docRunner.appName,
    userId: 'user',
    sessionId: session.id,
  });
  const docFindings = updated?.state?.doc_findings;
  assertClaimsShape(docFindings, 'doc');
  console.log('doc_findings:');
  console.log(JSON.stringify(docFindings, null, 2));
} finally {
  await docRunner.close();
}

// 3. Run ParallelAgent (web_researcher + doc_researcher)
const parallelRunner = new InMemoryRunner({ agent: researchParallelAgent });
try {
  const session = await parallelRunner.sessionService.createSession({
    appName: parallelRunner.appName,
    userId: 'user',
  });

  const agentErrors = [];
  for await (const event of parallelRunner.runAsync({
    userId: 'user',
    sessionId: session.id,
    newMessage: { role: 'user', parts: [{ text: query }] },
  })) {
    if (event.errorMessage) {
      agentErrors.push(`${event.author}: (${event.errorCode ?? 'UNKNOWN'}) ${event.errorMessage}`);
    }
  }

  const updated = await parallelRunner.sessionService.getSession({
    appName: parallelRunner.appName,
    userId: 'user',
    sessionId: session.id,
  });

  if (agentErrors.length > 0) {
    console.log('ParallelAgent errors:', agentErrors.join(' | '));
  }
  console.log('ParallelAgent state keys:', Object.keys(updated?.state ?? {}));
  assertClaimsShape(updated?.state?.doc_findings, 'doc');
  console.log('ParallelAgent doc_findings count:', updated.state.doc_findings.length);

  if (updated?.state?.web_findings) {
    console.log('ParallelAgent web_findings:');
    console.log(JSON.stringify(updated.state.web_findings, null, 2));
  } else {
    console.log('ParallelAgent web_findings unavailable:', agentErrors.join(' | '));
  }
} finally {
  await parallelRunner.close();
}
