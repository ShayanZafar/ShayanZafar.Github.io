// Integration tests: the real pages together with the site's scripts, the stylesheet, the résumé PDF and each other, as they are
// served. Outside services (GitHub, GoatCounter) are played by stand-ins; nothing touches the network.
// Run with `node --test` from the repo root.

import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';
import test from 'node:test';
import { parseHTML, textOf } from '../support/mini-dom.mjs';
import { ROOT, SNAPSHOT_URL, inlineScripts, read, runMain, runScript, settle } from '../support/browser.mjs';
import { stepsFromXml, xmlFromLink } from '../../scripts/drawio.mjs';

const PUBLIC_PAGES = ['index.html', 'how-i-work/index.html', 'system-design/index.html', 'resume/index.html', '404.html'];
const PAGES = [...PUBLIC_PAGES, 'admin/index.html'];
const NOW = '2026-10-18T12:00:00Z';
const page = (file) => parseHTML(read(file));

/** The repo file a link on `from` points to, or null for links off the site. Mirrors how GitHub Pages serves paths. */
const target = (from, href) => {
  let url = href.replace(/^https:\/\/shayanzafar\.github\.io\//, '/');
  if (/^(https?:|mailto:|tel:|data:|javascript:)/i.test(url)) return null;
  url = url.split('#')[0].split('?')[0];
  if (!url) return from;
  let file = posix.normalize(url.startsWith('/') ? url.slice(1) : posix.join(posix.dirname(from), url));
  if (file === '.' || file === '') return 'index.html';
  if (file.endsWith('/')) file += 'index.html';
  else if (existsSync(join(ROOT, file)) && statSync(join(ROOT, file)).isDirectory()) file += '/index.html';
  return file;
};

// What the print layout hides: the selectors of styles.css's print rules that set display: none.
const printHidden = () => {
  const css = read('assets/css/styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const print = css.slice(css.indexOf('@media print'));
  return [...print.matchAll(/([^{}]+)\{([^{}]*display:\s*none[^{}]*)\}/g)]
    .flatMap(([, selectors]) => selectors.split(',').map((s) => s.trim()))
    .filter((s) => !s.includes(':')); // pseudo-elements draw nothing a reader sees
};

const screenHidden = ['.print-only'];

/** The text of `root` a reader sees under the given hidden selectors, block by block. */
const visibleText = (root, hidden) => {
  const out = [];
  const walk = (node) => {
    if (node.nodeType === 3) { out.push(node.data); return; }
    if (node.nodeType !== 1 || ['script', 'style', 'svg', 'head'].includes(node.localName)) return;
    if (hidden.some((s) => node.matches(s))) return;
    node.childNodes.forEach(walk);
    out.push(' ');
  };
  walk(root);
  return out.join('').replace(/\s+/g, ' ').trim();
};

test('main.js on the home page fills the years and every career toggle, and the nav follows each section', async () => {
  const { document, observers } = runMain(read('index.html'), { now: NOW, intersectionObserver: true, routes: { [SNAPSHOT_URL]: { status: 404, body: null } } });
  await settle();

  assert.equal(textOf(document.querySelector('h1')), 'Shayan Zafar Ahmad');
  const sections = ['about', 'how-i-lead', 'career', 'projects'];
  const navTargets = document.querySelectorAll('.site-nav a').map((a) => a.hash.slice(1));
  assert.deepEqual(navTargets, [...sections, 'systems'], 'the nav lists About, How I lead, Career, Projects and Systems');
  const systems = document.getElementById('systems');
  assert.ok(document.getElementById('career').contains(systems), 'Systems is the systems block inside Career');
  assert.equal(textOf(systems.querySelector('h3')), 'Systems I’ve worked on');
  for (const id of sections) {
    const section = document.getElementById(id);
    assert.ok(section?.querySelector('h2'), `#${id} has a heading`);
    assert.ok(observers[0].targets.includes(section), `the nav follows #${id}`);
  }
  // About carries the Now notes with the month they were updated.
  const about = document.getElementById('about');
  assert.ok(about.querySelectorAll('h3').some((h) => textOf(h) === 'Now'), 'About has a Now part');
  assert.match(textOf(about.querySelector('.now__date')), /^Updated [A-Z][a-z]+ \d{4}$/);

  // Years of experience: whole years since each start month, on Oct 18, 2026.
  for (const el of document.querySelectorAll('[data-years-since]')) {
    const [year, month] = el.dataset.yearsSince.split('-').map(Number);
    assert.equal(textOf(el), String(Math.floor(((2026 - year) * 12 + (10 - month)) / 12)), `data-years-since="${el.dataset.yearsSince}"`);
  }

  // Each role's toggle says how many highlights it holds, and opens exactly that list.
  const toggles = document.querySelectorAll('.more-toggle');
  assert.ok(toggles.length >= 3, 'the career section has a toggle per role');
  for (const button of toggles) {
    const list = document.getElementById(button.getAttribute('aria-controls'));
    const count = list.querySelectorAll('li').length;
    assert.equal(button.dataset.count, String(count), `${list.id}: data-count matches its highlights`);
    assert.equal(textOf(button), `Show ${count} highlights`);
    assert.ok(button.closest('.role').querySelectorAll('ul').includes(list), `${list.id} is in the same role`);
    button.click();
    assert.equal(button.getAttribute('aria-expanded'), 'true');
    assert.equal(textOf(button), 'Hide highlights');
  }
});

test('main.js on the How I work page fetches nothing and leaves its content as written', async () => {
  const html = read('how-i-work/index.html');
  const before = textOf(parseHTML(html).querySelector('main'));
  const { document, calls } = runMain(html, { now: NOW });
  await settle();
  assert.deepEqual(calls, []);
  assert.equal(textOf(document.querySelector('main')), before);

  assert.equal(textOf(document.querySelector('h1')), 'How I work');
  const toc = document.querySelectorAll('.article__toc a');
  assert.deepEqual(toc.map(textOf), ['As an engineer', 'As a manager', 'Where AI fits']);
  for (const link of toc) {
    const part = document.getElementById(link.hash.slice(1));
    assert.equal(textOf(part?.querySelector('h2')), textOf(link), `${link.hash} leads to its part`);
  }
  assert.equal(target('how-i-work/index.html', document.querySelector('.article__back').href), 'index.html', 'it links back home');
  for (const a of document.querySelectorAll('.site-nav a')) {
    const file = target('how-i-work/index.html', a.href);
    assert.equal(file, 'index.html');
    assert.ok(page('index.html').getElementById(a.hash.slice(1)), `${a.href} exists on the home page`);
  }
});

test('the System design page shows each project with its diagram, and every draw.io link opens the same boxes', async () => {
  const file = 'system-design/index.html';
  const html = read(file);
  const before = textOf(parseHTML(html).querySelector('main'));
  const { document, calls } = runMain(html, { now: NOW });
  await settle();
  assert.deepEqual(calls, [], 'main.js fetches nothing here');
  assert.equal(textOf(document.querySelector('main')), before, 'and leaves the content as written');

  assert.equal(textOf(document.querySelector('h1')), 'System design');
  const toc = document.querySelectorAll('.article__toc a');
  assert.deepEqual(toc.map(textOf), ['Proximity', 'Cookery', 'Corpus', 'ThirteenF']);
  for (const link of toc) {
    const part = document.getElementById(link.hash.slice(1));
    assert.equal(textOf(part?.querySelector('h2')), textOf(link), `${link.hash} leads to its part`);
    const figure = part.querySelector('figure.flow-figure');
    assert.ok(figure, `${link.hash} has a diagram`);
    const boxes = figure.querySelectorAll('ol.flow > li.flow__step');
    assert.ok(boxes.length >= 3, `${link.hash}: the diagram has its boxes, in a list a screen reader reads in order`);
    assert.ok(figure.querySelector('ol.flow').getAttribute('aria-label'), `${link.hash}: the list is named`);
    const edit = figure.querySelector('a[data-drawio]');
    assert.equal(edit.target, '_blank');
    assert.match(edit.rel, /noopener/);
    const xml = xmlFromLink(edit.href);
    assert.ok(xml, `${link.hash}: the draw.io link carries a diagram`);
    assert.deepEqual(stepsFromXml(xml).map((s) => s.label), boxes.map((li) => textOf(li.querySelector('.flow__label'))),
      `${link.hash}: draw.io opens the same boxes as the page`);
  }
  // Private products: nothing on the page links to their code or apps, and the only links off the site are draw.io,
  // the intro call, GoatCounter's privacy note and this site's own repo.
  const offSite = document.querySelectorAll('main a[href^="http"], footer a[href^="http"]').map((a) => new URL(a.href).hostname);
  assert.deepEqual([...new Set(offSite)].sort(), ['app.diagrams.net', 'cal.com', 'github.com', 'www.goatcounter.com']);
  for (const a of document.querySelectorAll('a[href^="http"]').filter((a) => new URL(a.href).hostname === 'github.com')) {
    assert.match(a.href, /\/ShayanZafar\/ShayanZafar\.Github\.io$/, 'the only GitHub link is this site\'s public repo');
  }

  assert.equal(target(file, document.querySelector('.article__back').href), 'index.html', 'it links back home');
  assert.ok(page('index.html').querySelectorAll('a[href]').some((a) => target('index.html', a.href) === file), 'the home page links to it');
});

test('site search on the real pages suggests sections from every page, each linking to a section that exists', async () => {
  const pages = { '/': 'index.html', '/how-i-work/': 'how-i-work/index.html', '/system-design/': 'system-design/index.html' };
  const routes = Object.fromEntries(Object.entries(pages).map(([path, file]) => [path, read(file)]));
  for (const [path, file] of Object.entries(pages)) {
    const { document, window, calls } = runMain(read(file), { now: NOW, location: { pathname: path }, routes });
    await settle();
    assert.ok(!calls.some((url) => url in pages), `${file}: no page is fetched before search opens`);

    // The parts of the combobox point at each other.
    const toggle = document.querySelector('[data-search-toggle]');
    const input = document.querySelector('[role="combobox"]');
    assert.ok(document.getElementById(toggle.getAttribute('aria-controls')), `${file}: the button controls the panel`);
    assert.equal(document.getElementById(input.getAttribute('aria-controls'))?.getAttribute('role'), 'listbox');
    assert.equal(textOf(document.querySelector(`label[for="${input.id}"]`)), 'Search this site');

    toggle.click();
    const found = new Set();
    for (const query of ['hiring', 'kafka', 'phases', 'webvtt', 'guardrails', 'postgis']) {
      input.value = query;
      input.dispatchEvent({ type: 'input' });
      await settle();
      const options = document.querySelectorAll('[role="option"]');
      assert.ok(options.length > 0, `${file}: "${query}" has suggestions`);
      for (const option of options) found.add(textOf(option.querySelector('.site-search__where')).split(' › ')[0]);
    }
    assert.deepEqual([...found].sort(), ['Home', 'How I work', 'System design'], `${file}: suggestions come from every page`);
    assert.ok(!window.location.assigned);

    // Each suggestion for "hiring" goes to a section with that id on its page.
    input.value = 'hiring';
    input.dispatchEvent({ type: 'input' });
    await settle();
    const count = document.querySelectorAll('[role="option"]').length;
    for (let i = 0; i < count; i++) {
      if (document.getElementById('site-search').hidden) toggle.click();
      input.value = 'hiring';
      input.dispatchEvent({ type: 'input' });
      await settle();
      window.location.assigned = undefined;
      window.location.hash = '';
      document.getElementById(`site-search-option-${i}`).click();
      const to = window.location.assigned ?? `${path}#${window.location.hash}`;
      const [toPath, id] = to.split('#');
      assert.ok(page(pages[toPath]).getElementById(id), `${file}: ${to} exists`);
    }
  }
});

test("the print layout of the home page keeps the résumé's name, headings, dates and T-SQL, and links the one PDF", () => {
  const home = page('index.html');
  const printed = visibleText(home.querySelector('body'), printHidden());
  for (const text of ['Shayan Zafar Ahmad', 'Summary', 'Experience', 'Skills', 'Education', 'Sep 2024', 'T-SQL']) {
    assert.ok(printed.includes(text), `the printed résumé shows "${text}"`);
  }
  for (const text of ['Show 9 highlights', 'Request an intro call', 'How I lead', 'More on GitHub', 'Recent commits']) {
    assert.ok(!printed.includes(text), `the printed résumé leaves out "${text}"`);
  }
  assert.doesNotMatch(printed, /\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/, 'no phone number in the résumé');
  // On screen it's the other way round: the résumé-only parts (summary, skills, education) stay out of the page.
  const onScreen = visibleText(home.querySelector('body'), screenHidden);
  for (const id of ['summary-title', 'skills-title', 'education-title']) {
    const title = textOf(home.getElementById(id));
    assert.ok(home.getElementById(id).closest('.print-only'), `${title} is print-only`);
    assert.ok(printed.includes(title));
  }
  assert.ok(onScreen.includes('Request an intro call'), 'the screen shows the web page');
  const careerTitle = home.getElementById('career-title');
  assert.equal(visibleText(careerTitle, screenHidden), 'Career');
  assert.equal(visibleText(careerTitle, printHidden()), 'Experience', 'the résumé calls the career section Experience');

  // Each page's header has one Résumé button, to the viewer; the PDF is linked only from there, as a counted download.
  for (const file of ['index.html', 'how-i-work/index.html', 'system-design/index.html', 'resume/index.html']) {
    const buttons = page(file).querySelectorAll('.site-header a.site-header__resume');
    assert.equal(buttons.length, 1, `${file}: one Résumé button in the header`);
    assert.equal(target(file, buttons[0].href), 'resume/index.html', `${file}: it opens the viewer`);
    assert.equal(textOf(buttons[0]), 'Résumé');
  }
  const links = PUBLIC_PAGES.flatMap((file) => page(file).querySelectorAll('a[href]')
    .filter((a) => /Resume\.pdf$/.test(a.href)).map((a) => ({ file, a })));
  assert.deepEqual([...new Set(links.map(({ file }) => file))], ['resume/index.html'], 'only the viewer links the PDF');
  for (const { file, a } of links) {
    assert.equal(target(file, a.href), 'assets/Shayan_Zafar_Ahmad_Resume.pdf', `${file}: ${a.href}`);
    assert.ok(a.hasAttribute('download'), `${file}: the résumé link downloads`);
    assert.equal(a.getAttribute('data-goatcounter-click'), 'resume-pdf');
  }
  assert.equal(readFileSync(join(ROOT, 'assets/Shayan_Zafar_Ahmad_Resume.pdf')).subarray(0, 5).toString(), '%PDF-');
});

test('the résumé viewer shows every page of the PDF as an SVG on a white sheet, and offers only the PDF to download', () => {
  const viewer = page('resume/index.html');
  const pdf = readFileSync(join(ROOT, 'assets/Shayan_Zafar_Ahmad_Resume.pdf')).toString('latin1');
  const pdfPages = (pdf.match(/\/Type\s*\/Page(?![a-z])/g) || []).length;
  const images = viewer.querySelectorAll('.resume-page img');
  assert.equal(images.length, pdfPages, 'one image per page of the PDF');

  const links = viewer.querySelectorAll('a[href]');
  images.forEach((img, i) => {
    const file = target('resume/index.html', img.src);
    assert.equal(file, `assets/Shayan_Zafar_Ahmad_Resume-page-${i + 1}.svg`);
    assert.equal(img.getAttribute('alt'), `Résumé, page ${i + 1} of ${pdfPages}`);
    const svg = read(file);
    assert.match(svg, /<svg role="img"[^>]*viewBox="0 0 612 792"/, `${file} is a letter page, like the PDF`);
    assert.ok(svg.indexOf('fill="#ffffff"') < svg.indexOf('<defs>'), `${file} draws on a white sheet, readable in dark mode`);
    assert.ok(links.some((a) => a.href === img.src && a.target === '_blank' && /noopener/.test(a.rel)), `page ${i + 1} opens on its own to zoom`);
  });
  const pdfLink = links.find((a) => target('resume/index.html', a.href) === 'assets/Shayan_Zafar_Ahmad_Resume.pdf');
  assert.ok(pdfLink?.hasAttribute('download'), 'the viewer downloads the PDF');
  assert.deepEqual(links.filter((a) => a.hasAttribute('download')).map((a) => target('resume/index.html', a.href)),
    ['assets/Shayan_Zafar_Ahmad_Resume.pdf'], 'the PDF is the only download; the SVG pages are for reading');

  // The home page and How I work lead to the viewer.
  for (const file of ['index.html', 'how-i-work/index.html']) {
    assert.ok(page(file).querySelectorAll('a[href]').some((a) => target(file, a.href) === 'resume/index.html'), `${file} links to /resume/`);
  }
  assert.equal(textOf(viewer.querySelector('h1')), 'Résumé');
});

/** A link's host name, or '' for a link that isn't http(s). */
const hostOf = (href) => (/^https?:\/\//.test(href) ? new URL(href).hostname : '');

const CAL = 'https://cal.com/shayan-zafar-ahmad/intro-call';
const EMAIL = 'mailto:shayan.zafar.ahmad@gmail.com';
const LINKEDIN = 'https://www.linkedin.com/in/shayan-zafar-ahmad-85351023/';

test('every intro-call, email and LinkedIn link on the public pages goes to one address and one click event', () => {
  const links = PUBLIC_PAGES.flatMap((file) => page(file).querySelectorAll('a[href]').map((a) => ({ file, a })));
  const kinds = [
    { name: 'intro call', test: (h) => hostOf(h) === 'cal.com', href: CAL, event: 'request-intro-call' },
    { name: 'email', test: (h) => h.startsWith('mailto:'), href: EMAIL, event: 'email' },
    { name: 'LinkedIn', test: (h) => ['linkedin.com', 'www.linkedin.com'].includes(hostOf(h)) && new URL(h).pathname.startsWith('/in/'), href: LINKEDIN, event: 'linkedin' },
  ];
  for (const { name, test: isKind, href, event } of kinds) {
    const found = links.filter(({ a }) => isKind(a.href));
    for (const { file, a } of found) {
      assert.equal(a.href, href, `${file}: ${name} link`);
      if (a.target === '_blank') assert.match(a.rel, /noopener/, `${file}: ${name} opens safely in a new tab`);
      // Links meant to be clicked are counted; the plain-text contact line printed on the résumé is not a button.
      if (a.hasAttribute('data-goatcounter-click')) assert.equal(a.getAttribute('data-goatcounter-click'), event, `${file}: ${name} event`);
    }
    const counted = found.filter(({ a }) => a.getAttribute('data-goatcounter-click') === event);
    assert.ok(counted.length >= 2, `${name}: counted links on the pages`);
  }
  // "Request an intro call" is in four places: the hero, the contact panel, How I work and System design.
  const calls = links.filter(({ a }) => a.href === CAL);
  assert.deepEqual(calls.map(({ file }) => file), ['index.html', 'index.html', 'how-i-work/index.html', 'system-design/index.html']);
  for (const { a } of calls) assert.match(textOf(a), /Request an intro call/);
  const home = page('index.html');
  assert.ok(home.querySelector('.hero').querySelectorAll('a').some((a) => a.href === CAL), 'the hero has the intro call');
  const heroActions = home.querySelector('.hero__actions').querySelectorAll('a');
  assert.equal(heroActions[0].href, CAL, 'the intro call leads the hero buttons');
  assert.equal(target('index.html', heroActions[1].href), 'resume/index.html', 'the résumé sits next to it and opens the viewer');
  assert.equal(textOf(heroActions[1]), 'Résumé');
  assert.ok(home.getElementById('contact').querySelectorAll('a').some((a) => a.href === CAL), 'the contact panel has the intro call');
});

test('every link to another site opens in a new tab and says so, and keeps its click event', () => {
  const outside = [];
  const counted = new Set();
  for (const file of PAGES) {
    for (const a of page(file).querySelectorAll('a[href]')) {
      const host = /^https?:/.test(a.href) ? hostOf(a.href) : null;
      if (!host || host === 'shayanzafar.github.io') continue;
      outside.push(a.href);
      assert.equal(a.target, '_blank', `${file}: ${a.href} opens in a new tab`);
      assert.match(a.rel, /noopener/, `${file}: ${a.href} has rel="noopener"`);
      assert.equal(textOf(a.querySelector('.new-tab')), '(opens in new tab)', `${file}: ${a.href} says it opens a new tab`);
      if (a.hasAttribute('data-goatcounter-click')) counted.add(a.getAttribute('data-goatcounter-click'));
    }
  }
  for (const host of ['www.linkedin.com', 'github.com', 'www.senecapolytechnic.ca', 'app.diagrams.net', 'cal.com', 'www.goatcounter.com']) {
    assert.ok(outside.some((href) => hostOf(href) === host), `a link to ${host} is checked`);
  }
  // GoatCounter counts a click from the link's data-goatcounter-click, whatever tab it opens in: the outside links keep theirs.
  assert.deepEqual([...counted].sort(), ['github', 'linkedin', 'request-intro-call', 'site-repo']);
});

test('the 404 page counts the missing address, works at any path and leads back home', () => {
  const html = read('404.html');
  const doc = parseHTML(html);
  const scripts = doc.querySelector('head').querySelectorAll('script');
  const config = scripts.findIndex((s) => s.textContent.includes('window.goatcounter'));
  const counter = scripts.findIndex((s) => s.hasAttribute('data-goatcounter'));
  assert.ok(config >= 0 && counter > config, 'the 404 path is set before GoatCounter loads');
  assert.equal(scripts[counter].getAttribute('data-goatcounter'), 'https://shayanzafar.goatcounter.com/count');
  assert.equal(scripts[counter].src, 'https://gc.zgo.at/count.js');

  const { window } = runScript(inlineScripts(html).find((c) => c.includes('goatcounter')), html, { location: { pathname: '/talks/2024/' } });
  assert.equal(window.goatcounter.path(), '404: /talks/2024/');

  // GitHub Pages serves this page at whatever address was missing, so every local address must start at the root.
  for (const el of doc.querySelectorAll('[href], [src]')) {
    const ref = el.getAttribute('href') ?? el.getAttribute('src');
    if (/^(https?:|mailto:)/.test(ref)) continue;
    assert.match(ref, /^\//, `${el.localName} ${ref} works from any path`);
    assert.ok(existsSync(join(ROOT, target('404.html', ref))), `${ref} exists`);
  }
  assert.equal(textOf(doc.querySelector('h1')), 'Page not found');
  assert.equal(doc.querySelector('main a').href, '/');
});

test('/admin/ stays unlisted, links to the dashboard and the switch, and lists every click event the pages send', () => {
  const admin = page('admin/index.html');
  assert.match(admin.querySelector('meta[name="robots"]').getAttribute('content'), /noindex/);
  assert.equal(admin.querySelectorAll('script[data-goatcounter]').length, 0, '/admin/ is never counted');
  for (const file of PAGES) {
    for (const a of page(file).querySelectorAll('a[href]')) {
      if (file !== 'admin/index.html') assert.notEqual(target(file, a.href), 'admin/index.html', `${file} must not link to /admin/`);
    }
  }
  const links = admin.querySelectorAll('a[href]');
  assert.ok(links.some((a) => a.href === 'https://shayanzafar.goatcounter.com/' && /dashboard/i.test(textOf(a))), 'links to the dashboard');
  const toggle = admin.querySelector('[data-gc-toggle]');
  // The switch must open the live site, where count.js reads #toggle-goatcounter for that site's storage.
  assert.equal(toggle.href, 'https://shayanzafar.github.io/#toggle-goatcounter');
  assert.equal(target('admin/index.html', toggle.href), 'index.html');
  assert.equal(page('index.html').querySelectorAll('script[data-goatcounter]').length, 1, 'the page it opens loads GoatCounter');

  const listed = admin.querySelectorAll('dt code').map(textOf).sort();
  const sent = [...new Set(PUBLIC_PAGES.flatMap((file) => page(file).querySelectorAll('[data-goatcounter-click]')
    .map((el) => el.getAttribute('data-goatcounter-click'))))].sort();
  assert.deepEqual(listed, sent, 'the "What\'s counted" list matches the click events the pages send');
});
