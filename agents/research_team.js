import { ParallelAgent } from '@google/adk';
import { docResearcher } from './doc_researcher.js';
import { webResearcher } from './web_researcher.js';

export const researchParallelAgent = new ParallelAgent({
  name: 'research_parallel_agent',
  description: 'Runs web_researcher and doc_researcher concurrently for missing sub-questions.',
  subAgents: [webResearcher, docResearcher],
  beforeAgentCallback: (context) => {
    const subQuestions = context.state.get('sub_questions');
    context.state.set('web_findings', []);
    context.state.set('doc_findings', []);

    if (Array.isArray(subQuestions) && subQuestions.length === 0) {
      return {
        role: 'model',
        parts: [{ text: 'No missing sub-questions; skipping search and reusing existing findings.' }],
      };
    }
    return undefined;
  },
});
