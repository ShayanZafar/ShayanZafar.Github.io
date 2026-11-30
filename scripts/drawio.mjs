// The flow diagrams on the System design page and their "Open in draw.io" links (not deployed).
//
// Each diagram is written once, as an ordered list in the page (<ol class="flow">), so it reads without JavaScript,
// in both themes and to a screen reader. The link under it opens the same boxes, in the same order, as an editable
// copy at diagrams.net: the diagram travels in the link's #R fragment (draw.io's format: the XML, URI-encoded,
// raw-deflated, then base64), so nothing is embedded in the page and nothing is ever saved back to the site.
//
//   node scripts/drawio.mjs          rewrites each link from the list above it (after editing a diagram)
//   node scripts/drawio.mjs --check  only reports links that no longer match (scripts/check-site.mjs runs this)

import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PAGE = 'system-design/index.html';
export const EDITOR = 'https://app.diagrams.net/';

const BOX = { width: 170, height: 84, gap: 50 };

const decodeEntities = (text) => text
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&amp;/g, '&');
/** The text of a fragment of our own markup: tags dropped by scanning (not a regex replace), then entities decoded.
 * The result is only compared with other text, never written into a page. */
const plain = (html) => {
  let text = '';
  let i = 0;
  for (;;) {
    const open = html.indexOf('<', i);
    if (open === -1) { text += html.slice(i); break; }
    text += html.slice(i, open);
    const close = html.indexOf('>', open + 1);
    if (close === -1) break; // an unclosed tag runs to the end
    i = close + 1;
  }
  return decodeEntities(text).replace(/\s+/g, ' ').trim();
};
const escapeXml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** One box's text as draw.io shows it: the label, then the note on its own line. */
export const boxText = ({ label, note }) => (note ? `${label}\n${note}` : label);

/** The draw.io file for a diagram: its boxes left to right, each joined to the next by an arrow. */
export function diagramXml(name, steps) {
  const cells = ['<mxCell id="0"/>', '<mxCell id="1" parent="0"/>'];
  const style = 'rounded=1;whiteSpace=wrap;html=1;arcSize=12;fillColor=#ffffff;strokeColor=#9aa0a8;fontColor=#15171b;fontSize=13;';
  const edge = 'edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=block;endFill=1;strokeColor=#6b717a;';
  steps.forEach((step, i) => {
    const x = 20 + i * (BOX.width + BOX.gap);
    const value = escapeXml(step.note ? `<b>${escapeXml(step.label)}</b><br>${escapeXml(step.note)}` : `<b>${escapeXml(step.label)}</b>`);
    cells.push(`<mxCell id="s${i}" value="${value}" style="${style}" vertex="1" parent="1"><mxGeometry x="${x}" y="40" width="${BOX.width}" height="${BOX.height}" as="geometry"/></mxCell>`);
    if (i > 0) cells.push(`<mxCell id="e${i}" style="${edge}" edge="1" parent="1" source="s${i - 1}" target="s${i}"><mxGeometry relative="1" as="geometry"/></mxCell>`);
  });
  return `<mxfile><diagram id="${escapeXml(name.toLowerCase().replace(/[^a-z0-9]+/g, '-'))}" name="${escapeXml(name)}">`
    + `<mxGraphModel grid="1" gridSize="10" page="0"><root>${cells.join('')}</root></mxGraphModel></diagram></mxfile>`;
}

/** The diagrams.net link that opens `xml` as a new, unsaved diagram. */
export function drawioLink(xml) {
  const packed = deflateRawSync(Buffer.from(encodeURIComponent(xml), 'utf8')).toString('base64');
  return `${EDITOR}#R${encodeURIComponent(packed)}`;
}

/** The XML a draw.io link carries, or null if it isn't one. */
export function xmlFromLink(href) {
  const url = decodeEntities(href);
  if (!url.startsWith(`${EDITOR}#R`)) return null;
  try {
    const packed = decodeURIComponent(url.slice(EDITOR.length + 2));
    return decodeURIComponent(inflateRawSync(Buffer.from(packed, 'base64')).toString('utf8'));
  } catch {
    return null;
  }
}

/** The boxes in draw.io XML, in order, as label and note text. */
export function stepsFromXml(xml) {
  const steps = [];
  for (const [, value] of xml.matchAll(/<mxCell id="s\d+" value="([^"]*)"[^>]*vertex="1"/g)) {
    const [label, note] = decodeEntities(value).split('<br>').map(plain);
    steps.push(note ? { label, note } : { label });
  }
  return steps;
}

/**
 * The diagrams in a page: each <figure class="flow-figure"> with its name (data-diagram), its boxes from the
 * <ol class="flow"> (.flow__label and .flow__note in each <li>), and its draw.io link (a[data-drawio]).
 */
export function diagramsIn(html) {
  const diagrams = [];
  for (const [figure] of html.matchAll(/<figure class="flow-figure"[\s\S]*?<\/figure>/g)) {
    const name = figure.match(/data-diagram="([^"]*)"/)?.[1] ?? '';
    const steps = [...figure.matchAll(/<li class="flow__step">([\s\S]*?)<\/li>/g)].map(([, li]) => {
      const label = plain(li.match(/<span class="flow__label">([\s\S]*?)<\/span>/)?.[1] ?? '');
      const note = li.match(/<span class="flow__note">([\s\S]*?)<\/span>/)?.[1];
      return note ? { label, note: plain(note) } : { label };
    });
    const link = figure.match(/<a [^>]*data-drawio[^>]*>/)?.[0] ?? '';
    const href = link.match(/href="([^"]*)"/)?.[1] ?? null;
    diagrams.push({ name, steps, href, link });
  }
  return diagrams;
}

/** What is wrong with the page's diagrams and links: [] when every link opens exactly the boxes above it. */
export function diagramProblems(html) {
  const problems = [];
  const diagrams = diagramsIn(html);
  if (!diagrams.length) problems.push('has no flow diagrams');
  for (const { name, steps, href, link } of diagrams) {
    const where = `the ${name || 'unnamed'} diagram`;
    if (!name) problems.push(`${where} has no data-diagram name`);
    if (steps.length < 2) problems.push(`${where} has fewer than two boxes`);
    if (steps.some((s) => !s.label)) problems.push(`${where} has a box with no label`);
    if (!href) { problems.push(`${where} has no "Open in draw.io" link (a[data-drawio])`); continue; }
    if (!/target="_blank"/.test(link) || !/rel="noopener"/.test(link)) problems.push(`${where}: its draw.io link must open in a new tab with rel="noopener"`);
    const xml = xmlFromLink(href);
    if (!xml) { problems.push(`${where}: its link isn't a diagrams.net #R link`); continue; }
    if (JSON.stringify(stepsFromXml(xml)) !== JSON.stringify(steps)) {
      problems.push(`${where}: the draw.io link shows different boxes from the page; run node scripts/drawio.mjs`);
    }
  }
  return problems;
}

/** The page with every draw.io link rebuilt from the list above it. */
export function withFreshLinks(html) {
  return html.replace(/<figure class="flow-figure"[\s\S]*?<\/figure>/g, (figure) => {
    const [{ name, steps }] = diagramsIn(figure);
    const href = drawioLink(diagramXml(name, steps));
    return figure.replace(/(<a [^>]*data-drawio[^>]*href=")[^"]*(")|(<a [^>]*href=")[^"]*("[^>]*data-drawio)/, (m, a1, a2, b1, b2) => (a1 ? `${a1}${href}${a2}` : `${b1}${href}${b2}`));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = join(dirname(fileURLToPath(import.meta.url)), '..', PAGE);
  const html = readFileSync(file, 'utf8');
  if (process.argv.includes('--check')) {
    const problems = diagramProblems(html);
    for (const p of problems) console.error(`${PAGE}: ${p}`);
    process.exitCode = problems.length ? 1 : 0;
  } else {
    const fresh = withFreshLinks(html);
    if (fresh !== html) writeFileSync(file, fresh);
    console.log(`${PAGE}: ${diagramsIn(fresh).length} draw.io links ${fresh === html ? 'already match' : 'rewritten'}`);
  }
}
