import assert from 'node:assert/strict';
import { InMemoryRunner } from '@google/adk';
import { researchPipeline, runPipelineTurn } from './agents/pipeline.js';

const question =
  process.argv.slice(2).join(' ').trim() ||
  'How do solid-state batteries compare to lithium-ion batteries for electric vehicles?';

const runner = new InMemoryRunner({ agent: researchPipeline });
const userId = 'user';

try {
  const session = await runner.sessionService.createSession({
    appName: runner.appName,
    userId,
  });

  const { state, warnings } = await runPipelineTurn({
    runner,
    userId,
    sessionId: session.id,
    prompt: question,
  });

  assert.ok(Array.isArray(state.sub_questions) && state.sub_questions.length >= 3, 'Expected 3-5 sub_questions');
  assert.ok(Array.isArray(state.verified_findings), 'Expected verified_findings array');
  assert.equal(typeof state.final_report, 'string', 'Expected final_report markdown string');

  for (const heading of [
    '## Summary',
    '## Key Findings',
    '## Conflicting Information',
    '## Open Questions',
    '## Sources',
  ]) {
    assert.ok(state.final_report.includes(heading), `Expected report to include "${heading}"`);
  }

  console.log('Question:', question);
  console.log('Sub-questions count:', state.sub_questions.length);
  console.log('Web findings count:', Array.isArray(state.web_findings) ? state.web_findings.length : 0);
  console.log('Doc findings count:', Array.isArray(state.doc_findings) ? state.doc_findings.length : 0);
  console.log('Verified findings count:', state.verified_findings.length);
  if (warnings.length > 0) {
    console.warn('Warnings:', warnings.join(' | '));
  }
  console.log('\n--- Final Report ---\n');
  console.log(state.final_report);
} finally {
  await runner.close();
}
