import assert from 'node:assert/strict';
import { InMemoryRunner } from '@google/adk';
import { researchPipeline, runPipelineTurn } from './agents/pipeline.js';

const initialQuestion =
  'What are the energy density and thermal safety advantages of solid-state batteries?';
const followUpQuestion =
  'What fast-charging time was achieved in pilot sulfide solid-state cells, and what manufacturing challenges remain?';

const runner = new InMemoryRunner({ agent: researchPipeline });
const userId = 'user';

try {
  const session = await runner.sessionService.createSession({
    appName: runner.appName,
    userId,
  });

  // Turn 1: Initial research in this ADK session
  const turn1 = await runPipelineTurn({
    runner,
    userId,
    sessionId: session.id,
    prompt: initialQuestion,
  });

  assert.ok(Array.isArray(turn1.state.sub_questions) && turn1.state.sub_questions.length >= 3);
  assert.ok(Array.isArray(turn1.state.verified_findings) && turn1.state.verified_findings.length >= 1);
  assert.ok(turn1.state.final_report.includes('## Summary'));

  const initialVerifiedCount = turn1.state.verified_findings.length;
  console.log('=== Turn 1 ===');
  console.log('Sub-questions:', JSON.stringify(turn1.state.sub_questions));
  console.log('Verified findings count:', initialVerifiedCount);

  // Turn 2: Follow-up in the SAME ADK session
  const turn2 = await runPipelineTurn({
    runner,
    userId,
    sessionId: session.id,
    prompt: followUpQuestion,
  });

  assert.ok(Array.isArray(turn2.state.sub_questions), 'Expected follow-up sub_questions array');
  assert.ok(
    turn2.state.sub_questions.length <= 3,
    `Expected <= 3 targeted follow-up sub-questions, got ${turn2.state.sub_questions.length}`
  );
  assert.ok(
    Array.isArray(turn2.state.verified_findings) &&
      turn2.state.verified_findings.length >= initialVerifiedCount,
    'Expected follow-up verified_findings to preserve earlier findings'
  );
  assert.ok(
    turn2.writerText.includes('## Follow-up Update'),
    'Expected follow-up writer output to contain "## Follow-up Update"'
  );
  assert.ok(
    turn2.state.final_report.includes('## Summary') &&
      turn2.state.final_report.includes('## Follow-up Update'),
    'Expected cumulative session state final_report to contain both initial report and follow-up section'
  );

  console.log('\n=== Turn 2 (Follow-up) ===');
  console.log('Targeted missing sub-questions:', JSON.stringify(turn2.state.sub_questions));
  console.log('Merged verified findings count:', turn2.state.verified_findings.length);
  if (turn2.warnings.length > 0) {
    console.warn('Warnings:', turn2.warnings.join(' | '));
  }
  console.log('\n--- Follow-up Report Section ---\n');
  console.log(turn2.writerText);
} finally {
  await runner.close();
}
