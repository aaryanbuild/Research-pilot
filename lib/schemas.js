const citationProperties = {
  source_type: {
    type: 'STRING',
    enum: ['web', 'doc'],
    description: 'Origin type: "web" or "doc".',
  },
  source: {
    type: 'STRING',
    description: 'Source title (for web) or filename (for doc).',
  },
  url_or_page: {
    type: 'STRING',
    description: 'Source URL (for web) or page/line reference (for doc).',
  },
  snippet: {
    type: 'STRING',
    description: 'Supporting excerpt from the source.',
  },
};

const citationSchema = {
  type: 'OBJECT',
  properties: citationProperties,
  required: ['source_type', 'source', 'url_or_page', 'snippet'],
};

export const claimsOutputSchema = {
  type: 'ARRAY',
  description: 'JSON array of extracted claims with source citations.',
  items: {
    type: 'OBJECT',
    properties: {
      claim: {
        type: 'STRING',
        description: 'Factual claim supported by the source.',
      },
      ...citationProperties,
    },
    required: ['claim', 'source_type', 'source', 'url_or_page', 'snippet'],
  },
};

export const verifiedFindingsOutputSchema = {
  type: 'ARRAY',
  description: 'JSON array of verified claims with support status and citations.',
  items: {
    type: 'OBJECT',
    properties: {
      claim: {
        type: 'STRING',
        description: 'The evaluated claim or summary of the disputed topic.',
      },
      status: {
        type: 'STRING',
        enum: ['supported', 'single-source', 'conflicting'],
        description:
          'supported (backed by 2+ distinct sources), single-source (backed by 1 source), or conflicting (sources disagree).',
      },
      citations: {
        type: 'ARRAY',
        description: 'Citations supporting the claim (all involved citations for conflicts).',
        items: citationSchema,
      },
      conflict_sides: {
        type: 'ARRAY',
        description: 'For conflicting claims only: both opposing sides with their respective citations.',
        items: {
          type: 'OBJECT',
          properties: {
            position: {
              type: 'STRING',
              description: 'Statement of one side of the conflict.',
            },
            citations: {
              type: 'ARRAY',
              items: citationSchema,
            },
          },
          required: ['position', 'citations'],
        },
      },
    },
    required: ['claim', 'status', 'citations'],
  },
};

/**
 * Parses a JSON array from model text, stripping optional Markdown code fences.
 */
export function parseJsonArrayText(text) {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  const parsed = JSON.parse(cleaned);
  return Array.isArray(parsed) ? parsed : null;
}
