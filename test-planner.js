import assert from 'node:assert/strict';
import { InMemoryRunner } from '@google/adk';
import { plannerAgent } from './agents/planner.js';

const sampleQuestion =
  process.argv.slice(2).join(' ').trim() ||
  'How do solid-state batteries compare to lithium-ion batteries for electric vehicles?';

const runner = new InMemoryRunner({ agent: plannerAgent });
const userId = 'user';

try {
  const session = await runner.sessionService.createSession({
    appName: runner.appName,
    userId,
  });

  for await (const event of runner.runAsync({
    userId,
    sessionId: session.id,
    newMessage: { role: 'user', parts: [{ text: sampleQuestion }] },
  })) {
    if (event.errorMessage) {
      throw new Error(`Agent error (${event.errorCode ?? 'UNKNOWN'}): ${event.errorMessage}`);
    }
  }

  const updatedSession = await runner.sessionService.getSession({
    appName: runner.appName,
    userId,
    sessionId: session.id,
  });

  const subQuestions = updatedSession?.state?.sub_questions;

  assert.ok(Array.isArray(subQuestions), 'Expected state.sub_questions to be an array');
  assert.ok(
    subQuestions.length >= 3 && subQuestions.length <= 5,
    `Expected 3-5 sub-questions, got ${subQuestions.length}`
  );
  assert.ok(
    subQuestions.every((q) => typeof q === 'string' && q.trim().length > 0),
    'Expected every sub-question to be a non-empty string'
  );

  console.log('Question:', sampleQuestion);
  console.log('Saved outputKey (sub_questions):');
  console.log(JSON.stringify(subQuestions, null, 2));
} finally {
  await runner.close();
}
