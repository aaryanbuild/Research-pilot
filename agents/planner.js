import { LlmAgent } from '@google/adk';
import { createGeminiModel } from '../lib/model.js';

export const plannerOutputSchema = {
  type: 'ARRAY',
  description: 'A JSON array of focused research sub-questions (3-5 initially, 0-3 on follow-ups).',
  items: {
    type: 'STRING',
    description: 'A single, specific research sub-question.',
  },
  minItems: '0',
  maxItems: '5',
};

export const plannerAgent = new LlmAgent({
  name: 'planner_agent',
  model: createGeminiModel(),
  description: 'Breaks a research question into focused sub-questions, or identifies missing sub-questions on follow-up.',
  instruction: [
    'You are a research planner.',
    'Existing verified findings from earlier turns (empty on first turn): {verified_findings?}',
    'Previous report (empty on first turn): {final_report?}',
    'Rules:',
    '- If existing verified findings are empty, decompose the user research question into 3 to 5 distinct, specific sub-questions.',
    '- If existing verified findings are already present, this is a follow-up turn. Identify ONLY the information missing from existing verified findings that is needed to answer the follow-up question, returning 0 to 3 targeted sub-questions.',
    '- If existing verified findings already answer the follow-up completely, return [].',
    '- Return ONLY a JSON array of strings.',
  ].join('\n'),
  outputSchema: plannerOutputSchema,
  outputKey: 'sub_questions',
});
