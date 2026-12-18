import { InMemoryRunner, LlmAgent, isFinalResponse, stringifyContent } from '@google/adk';
import { createGeminiModel } from './lib/model.js';

const question = process.argv.slice(2).join(' ').trim() || 'What is the capital of France?';

const agent = new LlmAgent({
  name: 'qa_agent',
  model: createGeminiModel(),
  description: 'A minimal question-answering agent.',
  instruction: 'Answer the user question clearly and concisely.',
});

const runner = new InMemoryRunner({ agent });

try {
  for await (const event of runner.runEphemeral({
    userId: 'user',
    newMessage: { role: 'user', parts: [{ text: question }] },
  })) {
    if (event.errorMessage) {
      console.error(`Error (${event.errorCode ?? 'UNKNOWN'}): ${event.errorMessage}`);
      process.exitCode = 1;
      continue;
    }
    if (isFinalResponse(event)) {
      const answer = stringifyContent(event).trim();
      if (answer) {
        console.log(answer);
      }
    }
  }
} finally {
  await runner.close();
}
