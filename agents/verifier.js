import { LlmAgent } from '@google/adk';
import { createGeminiModel } from '../lib/model.js';
import { verifiedFindingsOutputSchema } from '../lib/schemas.js';

export const verifierAgent = new LlmAgent({
  name: 'verifier_agent',
  model: createGeminiModel(),
  description:
    'Cross-checks web_findings and doc_findings (merging with prior verified_findings), labeling claims as supported, single-source, or conflicting.',
  beforeAgentCallback: (context) => {
    const subQuestions = context.state.get('sub_questions');
    const existing = context.state.get('verified_findings');
    if (Array.isArray(subQuestions) && subQuestions.length === 0 && Array.isArray(existing)) {
      return {
        role: 'model',
        parts: [{ text: 'No new findings to verify; keeping existing verified_findings.' }],
      };
    }
    return undefined;
  },
  instruction: [
    'You are a strict research claim verifier.',
    'Review the previously verified findings (if any) together with new findings from web and local document sources:',
    'Previous verified findings (preserve and reuse all of these): {verified_findings?}',
    'New web findings: {web_findings?}',
    'New document findings: {doc_findings?}',
    'Merge previous verified findings with any new findings, group equivalent or competing claims, and classify each entry with status:',
    '- "supported": backed by 2 or more distinct sources (different source title/filename or URL/page) that agree.',
    '- "single-source": backed by only 1 source.',
    '- "conflicting": sources directly disagree on facts, numbers, or conclusions.',
    'Rules:',
    '- Never drop earlier verified findings unless merging them with new corroborating or conflicting evidence.',
    '- Include all supporting citations in citations (each with source_type, source, url_or_page, snippet).',
    '- For every "conflicting" entry, preserve BOTH sides in conflict_sides, each with its position and citations, and also include all involved citations in citations.',
    '- Do not invent citations or facts not present in the findings.',
    '- If all inputs are empty, return [].',
  ].join('\n'),
  outputSchema: verifiedFindingsOutputSchema,
  outputKey: 'verified_findings',
});
