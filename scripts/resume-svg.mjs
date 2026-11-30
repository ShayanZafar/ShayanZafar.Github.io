#!/usr/bin/env node
// Makes the SVG pages of the résumé from the résumé PDF, so the two never differ: one SVG per PDF page, written next
// to the PDF as Shayan_Zafar_Ahmad_Resume-page-N.svg. resume/index.html shows them and offers them for download.
//
//   node scripts/resume-svg.mjs        needs pdfinfo and pdftocairo (poppler-utils)
//
// The Site workflow runs it right after it renders the PDF, so the deployed SVGs always match the deployed PDF.
// Run it locally after you replace the PDF by hand. Exits with code 1 if the PDF's page count and the pages
// resume/index.html shows don't match.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PDF = 'assets/Shayan_Zafar_Ahmad_Resume.pdf';
export const VIEWER = 'resume/index.html';
export const svgPath = (n) => `assets/Shayan_Zafar_Ahmad_Resume-page-${n}.svg`;
const SVG_NAME = /^Shayan_Zafar_Ahmad_Resume-page-(\d+)\.svg$/;

/** The page count from pdfinfo's output. */
export const pageCount = (pdfinfo) => {
  const m = pdfinfo.match(/^Pages:\s+(\d+)\s*$/m);
  if (!m) throw new Error('pdfinfo did not report a page count');
  return Number(m[1]);
};

/**
 * Tidies one page as pdftocairo writes it: a white sheet behind the text, so the page reads the same on a dark
 * screen or opened on its own; a title for screen readers; and coordinates cut to two decimals (a hundredth of a
 * point, far below what any zoom shows), which makes the file about a fifth smaller.
 */
export const tidyPage = (svg, title) => {
  const open = svg.match(/<svg\b[^>]*>/);
  if (!open) throw new Error('not an SVG document');
  const box = open[0].match(/viewBox="([\d.\s-]+)"/);
  if (!box) throw new Error('the SVG has no viewBox');
  const [x, y, w, h] = box[1].trim().split(/\s+/).map(Number);
  const escaped = title.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const root = open[0].replace(/^<svg\b/, '<svg role="img"');
  const head = `${root}\n<title>${escaped}</title>\n<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#ffffff"/>`;
  const at = open.index;
  const rest = svg.slice(at + open[0].length).replace(/(\d+\.\d{2})\d+/g, '$1');
  return svg.slice(0, at) + head + rest;
};

/** `html` without its comments: the text outside each <!-- … --> pair, an unclosed one running to the end. */
const withoutComments = (html) => html.split('<!--').map((part, i) => (i === 0 ? part : part.split('-->').slice(1).join('-->'))).join('');

/** The page numbers resume/index.html shows, in order, from the SVG files its images load. */
export const pagesShown = (html) => [...withoutComments(html).matchAll(/<img\b[^>]*\ssrc="[^"]*Resume-page-(\d+)\.svg"/g)]
  .map((m) => Number(m[1]));

function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const pdf = join(root, PDF);
  const pages = pageCount(execFileSync('pdfinfo', [pdf], { encoding: 'utf8' }));
  for (let n = 1; n <= pages; n++) {
    const raw = execFileSync('pdftocairo', ['-svg', '-f', String(n), '-l', String(n), pdf, '-'], { encoding: 'utf8', maxBuffer: 64 << 20 });
    writeFileSync(join(root, svgPath(n)), tidyPage(raw, `Résumé of Shayan Zafar Ahmad, page ${n} of ${pages}`));
  }
  // Pages left over from a longer PDF go.
  for (const name of readdirSync(join(root, 'assets'))) {
    const m = name.match(SVG_NAME);
    if (m && Number(m[1]) > pages) rmSync(join(root, 'assets', name));
  }
  console.log(`Résumé SVG: ${pages} page(s) written from ${PDF}.`);

  const shown = existsSync(join(root, VIEWER)) ? pagesShown(readFileSync(join(root, VIEWER), 'utf8')) : [];
  const expected = Array.from({ length: pages }, (_, i) => i + 1);
  if (shown.join() !== expected.join()) {
    console.error(`${VIEWER} shows pages [${shown.join(', ')}] but the PDF has ${pages}: update its page images.`);
    process.exit(1);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
