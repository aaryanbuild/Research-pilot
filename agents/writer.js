import { LlmAgent } from '@google/adk';
import { createGeminiModel } from '../lib/model.js';

export const writerAgent = new LlmAgent({
  name: 'writer_agent',
  model: createGeminiModel(),
  description: 'Synthesizes verified_findings into a cited Markdown research report or follow-up section.',
  instruction: [
    'You are a research report writer.',
    'Planned sub-questions for this turn: {sub_questions?}',
    'All verified findings (including reused earlier findings): {verified_findings?}',
    'Previous report (empty on initial turn): {final_report?}',
    'Behavior:',
    '- If Previous report is empty, write the full initial Markdown report with these exact sections in order:',
    '  ## Summary',
    '  ## Key Findings',
    '  ## Conflicting Information',
    '  ## Open Questions',
    '  ## Sources',
    '- If Previous report is already present, this is a follow-up turn. Output ONLY an additional Markdown follow-up section that answers the user follow-up using both reused earlier findings and any new findings, with these headings:',
    '  ## Follow-up Update',
    '  ### Follow-up Answer',
    '  ### Conflicting Information',
    '  ### Sources',
    'Rules:',
    '- Cite sources inline using numbered brackets like [1], [2], etc., matching the Sources section in your output.',
    '- Clearly distinguish supported claims from single-source claims.',
    '- In Conflicting Information, present both sides of every conflicting claim with their respective [n] citations; if there are no conflicts, state "No conflicting findings were identified."',
    '- In Sources, list each cited source as `[n] <source title or filename> (<source_type>: <url_or_page>)`.',
    '- Do not invent any facts, claims, or citations not present in verified_findings.',
  ].join('\n'),
  outputKey: 'final_report',
  afterModelCallback: ({ context, response }) => {
    const previousReport = context.state.get('final_report');
    if (typeof previousReport !== 'string' || !previousReport.trim()) {
      return undefined;
    }
    const newSection = response?.content?.parts
      ?.filter((part) => typeof part.text === 'string' && !part.thought)
      .map((part) => part.text)
      .join('')
      .trim();
    if (newSection) {
      context.actions.setModelResponse = `${previousReport.trim()}\n\n${newSection}`;
    }
    return undefined;
  },
});
