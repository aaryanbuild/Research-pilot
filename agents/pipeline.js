import { SequentialAgent, stringifyContent } from '@google/adk';
import { plannerAgent } from './planner.js';
import { researchParallelAgent } from './research_team.js';
import { verifierAgent } from './verifier.js';
import { writerAgent } from './writer.js';

export const researchPipeline = new SequentialAgent({
  name: 'research_pipeline',
  description:
    'Runs the full research pipeline: planner -> parallel researchers -> verifier -> writer.',
  subAgents: [plannerAgent, researchParallelAgent, verifierAgent, writerAgent],
});

/**
 * Runs one user turn through the pipeline in an existing ADK session.
 */
export async function runPipelineTurn({
  runner,
  userId,
  sessionId,
  prompt,
  onProgress,
  onWarning,
}) {
  const warnings = [];
  let writerText = '';

  for await (const event of runner.runAsync({
    userId,
    sessionId,
    newMessage: { role: 'user', parts: [{ text: prompt }] },
  })) {
    if (event.author) {
      onProgress?.({ agent: event.author });
    }
    if (event.errorMessage) {
      if (event.author === 'web_researcher') {
        const message = `web_researcher skipped (${event.errorCode ?? 'UNKNOWN'}): ${event.errorMessage}`;
        warnings.push(message);
        onWarning?.(message);
        continue;
      }
      throw new Error(`${event.author} error (${event.errorCode ?? 'UNKNOWN'}): ${event.errorMessage}`);
    }
    if (event.author === writerAgent.name) {
      const text = stringifyContent(event).trim();
      if (text) {
        writerText = text;
      }
    }
  }

  const session = await runner.sessionService.getSession({
    appName: runner.appName,
    userId,
    sessionId,
  });

  return {
    state: session?.state ?? {},
    writerText,
    warnings,
  };
}
