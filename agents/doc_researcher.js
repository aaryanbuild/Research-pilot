import { LlmAgent } from '@google/adk';
import { createGeminiModel } from '../lib/model.js';
import { claimsOutputSchema } from '../lib/schemas.js';
import { searchDocsTool } from '../tools/search_docs.js';

export const docResearcher = new LlmAgent({
  name: 'doc_researcher',
  model: createGeminiModel(),
  description: 'Searches local text and PDF files in /docs and returns structured JSON claims.',
  instruction: [
    'You are a local document researcher. Call search_docs once with a concise keyword query targeting the missing sub-questions below.',
    'Target sub-questions: {sub_questions?}',
    'Already verified findings (do NOT repeat these unless adding new missing details): {verified_findings?}',
    'Extract up to 5 new factual claims strictly from the returned snippets, then immediately return your final structured response.',
    'Set source_type to "doc", source to the filename, url_or_page to the returned page/line value, and snippet to the supporting excerpt.',
    'If no relevant new passages are found, return [].',
  ].join('\n'),
  tools: [searchDocsTool],
  outputSchema: claimsOutputSchema,
  outputKey: 'doc_findings',
});
