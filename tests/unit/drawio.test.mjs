// Unit tests for scripts/drawio.mjs, which keeps each System design diagram and its "Open in draw.io" link in step:
// the link carries the same boxes as the list on the page, in draw.io's #R format. No network needed.
// Run with `node --test` from the repo root.

import assert from 'node:assert/strict';
import test from 'node:test';
import { EDITOR, diagramProblems, diagramXml, diagramsIn, drawioLink, stepsFromXml, withFreshLinks, xmlFromLink } from '../../scripts/drawio.mjs';

const STEPS = [{ label: 'Sources & feeds', note: 'City <open> data' }, { label: 'Ingest' }, { label: 'Map', note: 'In the browser' }];

const figure = (steps, href = '#', attrs = 'target="_blank" rel="noopener"') => `<figure class="flow-figure" data-diagram="Demo">
  <ol class="flow">${steps.map((s) => `<li class="flow__step"><span class="flow__label">${s.label.replace(/&/g, '&amp;')}</span>${s.note ? ` <span class="flow__note">${s.note.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</span>` : ''}</li>`).join('')}</ol>
  <figcaption><a class="flow-figure__edit" href="${href}" ${attrs} data-drawio>Open in draw.io</a></figcaption>
</figure>`;

test('a diagram becomes a diagrams.net link that opens the same boxes, in order, joined by arrows', () => {
  const xml = diagramXml('Demo', STEPS);
  assert.match(xml, /^<mxfile><diagram id="demo" name="Demo"><mxGraphModel/);
  assert.equal((xml.match(/vertex="1"/g) || []).length, 3);
  assert.equal((xml.match(/edge="1"/g) || []).length, 2, 'one arrow between each pair of boxes');
  assert.match(xml, /source="s0" target="s1"/);
  const link = drawioLink(xml);
  assert.ok(link.startsWith(`${EDITOR}#R`), 'the diagram travels in the fragment, so the server never receives it');
  assert.doesNotMatch(link.slice(EDITOR.length + 2), /[^A-Za-z0-9%\-_.!~*'()]/, 'the fragment is URL-safe');
  assert.equal(xmlFromLink(link), xml);
  assert.deepEqual(stepsFromXml(xml), STEPS, 'labels and notes survive, including & and <');
  assert.equal(xmlFromLink('https://example.com/#Rabc'), null);
  assert.equal(xmlFromLink(`${EDITOR}#Rnot-deflated`), null);
});

test('a page passes only when every draw.io link matches its diagram and opens in a new tab', () => {
  const stale = figure(STEPS);
  assert.deepEqual(diagramsIn(stale).map((d) => d.steps), [STEPS]);
  assert.match(diagramProblems(stale).join('\n'), /isn't a diagrams\.net #R link/);

  const fresh = withFreshLinks(stale);
  assert.deepEqual(diagramProblems(fresh), []);
  assert.equal(withFreshLinks(fresh), fresh, 'rebuilding again changes nothing');

  const edited = fresh.replace('Ingest', 'Ingest job');
  assert.match(diagramProblems(edited).join('\n'), /different boxes from the page; run node scripts\/drawio\.mjs/);
  assert.deepEqual(diagramProblems(withFreshLinks(edited)), []);

  assert.match(diagramProblems(withFreshLinks(figure(STEPS, '#', ''))).join('\n'), /new tab/);
  assert.match(diagramProblems(figure([STEPS[0]])).join('\n'), /fewer than two boxes/);
  assert.match(diagramProblems('<main></main>').join('\n'), /no flow diagrams/);
});
