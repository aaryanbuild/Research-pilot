import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Gemini } from '@google/adk';

const ENV_PATH = fileURLToPath(new URL('../.env', import.meta.url));
let envLoaded = false;

/**
 * Loads the project's `.env` file once if it exists.
 */
export function loadEnv() {
  if (envLoaded) {
    return;
  }
  if (existsSync(ENV_PATH)) {
    process.loadEnvFile(ENV_PATH);
  }
  envLoaded = true;
}

/**
 * Creates a Gemini model instance configured with retries for transient HTTP failures.
 */
export function createGeminiModel(model = 'gemini-3.5-flash-lite') {
  loadEnv();
  return new Gemini({
    model,
    retryOptions: {
      attempts: 4,
      initialDelay: 1,
      maxDelay: 8,
    },
  });
}
