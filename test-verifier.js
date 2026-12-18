import assert from 'node:assert/strict';
import { InMemoryRunner } from '@google/adk';
import { verifierAgent } from './agents/verifier.js';

const sampleWebFindings = [
  {
    claim: 'Solid-state EV prototype batteries reach around 450 Wh/kg energy density.',
    source_type: 'web',
    source: 'EV Battery Review 2025',
    url_or_page: 'https://example.com/ev-battery-review-2025',
    snippet: 'Recent prototype solid-state EV cells demonstrate roughly 450 Wh/kg at the cell level.',
  },
  {
    claim: 'Pilot solid-state EV packs currently require 25 to 30 minutes to charge from 10 to 80 percent due to interfacial impedance.',
    source_type: 'web',
    source: 'Automotive Powertrain Journal',
    url_or_page: 'https://example.com/powertrain-charging-limits',
    snippet: 'Independent pack testing shows 10-80% charging takes 25-30 minutes because of solid-solid interface resistance.',
  },
];

const sampleDocFindings = [
  {
    claim: 'Prototype EV packs of solid-state batteries achieved 450 Wh/kg in testing in 2025.',
    source_type: 'doc',
    source: 'battery-benchmarks.pdf',
    url_or_page: 'page 1',
    snippet: 'Page 1: Solid-state batteries achieve 450 Wh/kg in prototype EV packs tested in 2025.',
  },
  {
    claim: 'Pilot sulfide electrolyte cells achieve fast charging from 10 to 80 percent in 12 minutes.',
    source_type: 'doc',
    source: 'battery-benchmarks.pdf',
    url_or_page: 'page 2',
    snippet: 'Page 2: Fast charging from 10 to 80 percent takes 12 minutes in pilot sulfide electrolyte cells.',
  },
  {
    claim: 'Dendrite propagation along grain boundaries during fast charging increases manufacturing complexity.',
    source_type: 'doc',
    source: 'solid-state-notes.md',
    url_or_page: 'lines 9-10',
    snippet: 'High interfacial resistance between solid electrodes and solid electrolytes, along with dendrite propagation along grain boundaries during fast charging, currently increases manufacturing complexity.',
  },
];

const runner = new InMemoryRunner({ agent: verifierAgent });
const userId = 'user';

try {
  const session = await runner.sessionService.createSession({
    appName: runner.appName,
    userId,
    state: {
      web_findings: sampleWebFindings,
      doc_findings: sampleDocFindings,
    },
  });

  for await (const event of runner.runAsync({
    userId,
    sessionId: session.id,
    newMessage: {
      role: 'user',
      parts: [{ text: 'Verify all claims in web_findings and doc_findings.' }],
    },
  })) {
    if (event.errorMessage) {
      throw new Error(`verifier_agent error (${event.errorCode ?? 'UNKNOWN'}): ${event.errorMessage}`);
    }
  }

  const updated = await runner.sessionService.getSession({
    appName: runner.appName,
    userId,
    sessionId: session.id,
  });

  const verified = updated?.state?.verified_findings;
  assert.ok(Array.isArray(verified), 'Expected state.verified_findings to be an array');
  assert.ok(verified.length >= 3, `Expected at least 3 verified entries, got ${verified.length}`);

  const supported = verified.filter((item) => item.status === 'supported');
  const singleSource = verified.filter((item) => item.status === 'single-source');
  const conflicting = verified.filter((item) => item.status === 'conflicting');

  assert.ok(supported.length >= 1, 'Expected at least one supported claim');
  assert.ok(
    supported.some((item) => Array.isArray(item.citations) && item.citations.length >= 2),
    'Expected supported claim to cite at least 2 sources'
  );

  assert.ok(singleSource.length >= 1, 'Expected at least one single-source claim');
  assert.ok(
    singleSource.some((item) => Array.isArray(item.citations) && item.citations.length >= 1),
    'Expected single-source claim to include its citation'
  );

  assert.ok(conflicting.length >= 1, 'Expected at least one conflicting claim');
  assert.ok(
    conflicting.every(
      (item) =>
        Array.isArray(item.conflict_sides) &&
        item.conflict_sides.length >= 2 &&
        item.conflict_sides.every(
          (side) =>
            typeof side.position === 'string' &&
            side.position.trim().length > 0 &&
            Array.isArray(side.citations) &&
            side.citations.length >= 1
        )
    ),
    'Expected conflicting claims to preserve both sides with citations'
  );

  console.log('Saved outputKey (verified_findings):');
  console.log(JSON.stringify(verified, null, 2));
} finally {
  await runner.close();
}
