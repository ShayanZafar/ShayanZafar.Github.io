// Unit tests for scripts/resume-svg.mjs, which makes the résumé's SVG pages from the PDF: how it reads the page count,
// tidies each page and finds the pages the viewer shows. No PDF tools or network needed.
// Run with `node --test` from the repo root.

import assert from 'node:assert/strict';
import test from 'node:test';
import { pageCount, pagesShown, svgPath, tidyPage } from '../../scripts/resume-svg.mjs';

const RAW = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="612" height="792" viewBox="0 0 612 792">
<defs><g id="glyph-0-0"><path d="M 10.921875 -15.625 L 9.179688 -16.019531 Z"/></g></defs>
<use xlink:href="#glyph-0-0" x="36.000001" y="58.5"/>
</svg>
`;

test('a résumé page gets a white sheet, a title and shorter coordinates, and stays the same page', () => {
  const svg = tidyPage(RAW, 'Résumé of Shayan Zafar Ahmad, page 1 of 2 & <more>');
  assert.match(svg, /^<\?xml[^>]*>\n<svg role="img" xmlns="http:\/\/www\.w3\.org\/2000\/svg"[^>]*viewBox="0 0 612 792">/);
  assert.match(svg, /<title>Résumé of Shayan Zafar Ahmad, page 1 of 2 &amp; &lt;more><\/title>/);
  // The sheet comes first, so everything else is drawn on top of it.
  assert.ok(svg.indexOf('<rect x="0" y="0" width="612" height="792" fill="#ffffff"/>') < svg.indexOf('<defs>'));
  assert.match(svg, /d="M 10\.92 -15\.62 L 9\.17 -16\.01 Z"/);
  assert.match(svg, /x="36\.00" y="58\.5"/);
  assert.match(svg, /xlink:href="#glyph-0-0"/, 'glyph ids are left alone');
  assert.throws(() => tidyPage('<html></html>', 'x'), /not an SVG/);
  assert.throws(() => tidyPage('<svg width="1" height="1"></svg>', 'x'), /no viewBox/);
});

test("the page count comes from pdfinfo, and the viewer's pages from its images in order", () => {
  assert.equal(pageCount('Title: Résumé\nPages:           2\nEncrypted:       no\n'), 2);
  assert.throws(() => pageCount('Title: Résumé\n'), /page count/);
  const html = `<!-- <img src="/assets/Shayan_Zafar_Ahmad_Resume-page-9.svg"> -->
    <a href="/assets/Shayan_Zafar_Ahmad_Resume-page-1.svg" download>SVG</a>
    <img src="/assets/Shayan_Zafar_Ahmad_Resume-page-1.svg" alt="Résumé, page 1 of 2">
    <img alt="Résumé, page 2 of 2" src="/assets/Shayan_Zafar_Ahmad_Resume-page-2.svg">`;
  assert.deepEqual(pagesShown(html), [1, 2], 'comments and links are not pages');
  assert.equal(svgPath(2), 'assets/Shayan_Zafar_Ahmad_Resume-page-2.svg');
});
