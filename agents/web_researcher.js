import { GOOGLE_SEARCH, LlmAgent } from '@google/adk';
import { createGeminiModel } from '../lib/model.js';
import { parseJsonArrayText } from '../lib/schemas.js';

export const webResearcher = new LlmAgent({
  name: 'web_researcher',
  model: createGeminiModel(),
  description: 'Researches questions using Google Search and returns structured JSON claims.',
  instruction: [
    'You are a web researcher. Use the Google Search tool to find factual information for the target sub-questions below.',
    'Target sub-questions: {sub_questions?}',
    'Already verified findings (do NOT repeat these unless adding new missing details): {verified_findings?}',
    'Return ONLY a valid JSON array (no markdown, no prose) of objects with exact keys:',
    'claim (string), source_type ("web"), source (page title), url_or_page (URL), snippet (supporting excerpt).',
    'If no search results are available, return [].',
  ].join('\n'),
  tools: [GOOGLE_SEARCH],
  outputKey: 'web_findings',
  afterModelCallback: ({ context, response }) => {
    const text = response?.content?.parts
      ?.filter((part) => typeof part.text === 'string' && !part.thought)
      .map((part) => part.text)
      .join('');
    if (!text) {
      return undefined;
    }
    try {
      const parsed = parseJsonArrayText(text);
      if (parsed) {
        context.actions.setModelResponse = parsed;
      }
    } catch {
      // Leave raw text if the model did not return valid JSON.
    }
    return undefined;
  },
});
