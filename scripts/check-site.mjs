#!/usr/bin/env node
// Checks for shayanzafar.github.io. No dependencies, so it runs the same locally and in GitHub Actions.
//
//   node scripts/check-site.mjs                  structure, links between pages, copy and privacy rules, site search, core flows,
//                                                what isn't deployed, that the tests run, Claude's instruction files
//   node scripts/check-site.mjs --external       ...plus every external link
//   node scripts/check-site.mjs --external-only  only external links
//   --root <dir>                                 check a different folder (used to test the checks)
//
// Exits with code 1 if anything fails. In GitHub Actions, problems show up as annotations on the run.

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { agentReport, instructionReport } from './instruction-files.mjs';
import { PAGE as DIAGRAM_PAGE, diagramProblems } from './drawio.mjs';

const argv = process.argv.slice(2);
const ROOT = resolve(argv.includes('--root') ? argv[argv.indexOf('--root') + 1] : join(dirname(fileURLToPath(import.meta.url)), '..'));
const CHECK_EXTERNAL = argv.includes('--external') || argv.includes('--external-only');
const CHECK_INTERNAL = !argv.includes('--external-only');

const SITE_ORIGIN = 'https://shayanzafar.github.io/';
const PAGES = ['index.html', 'how-i-work/index.html', 'system-design/index.html', 'resume/index.html', '404.html', 'admin/index.html'];
const PAGES_NEEDING_DESCRIPTION = ['index.html', 'how-i-work/index.html', 'system-design/index.html', 'resume/index.html'];
// Site search: every page with content has the search in its header and loads search.js, which indexes it (SEARCH_PAGES).
const SEARCH_SCRIPT = 'assets/js/search.js';
const SEARCHABLE_PAGES = ['index.html', 'how-i-work/index.html', 'system-design/index.html'];
const SEARCH_MARKUP = ['data-search-toggle', 'id="site-search"', 'role="combobox"', 'role="listbox"', 'data-search-status'];
const RESUME_PDF = 'assets/Shayan_Zafar_Ahmad_Resume.pdf';
// The résumé as SVG, one file per PDF page, made from the PDF by scripts/resume-svg.mjs (the Site workflow reruns it
// after each PDF render). The viewer page shows every page and offers each for download.
const RESUME_VIEWER = 'resume/index.html';
const RESUME_SVG_STEP = 'run: node scripts/resume-svg.mjs';
const OG_IMAGE = { path: 'assets/img/og-image.png', width: 1200, height: 627 };

// Visit statistics: GoatCounter runs on every public page. The owner's page is unlisted and never counted.
const ANALYTICS = {
  endpoint: 'https://shayanzafar.goatcounter.com/count',
  script: 'https://gc.zgo.at/count.js',
  privacyPolicy: 'https://www.goatcounter.com/help/privacy',
};
const UNLISTED_PAGES = ['admin/index.html'];
// Link fragments that count.js handles itself (its opt-out switch), so they don't need a matching id.
const SCRIPT_FRAGMENTS = ['toggle-goatcounter'];

// Editorial rules for profile text: keep it professional, with no placeholders.
const BANNED_PHRASES = ['boring', 'heroics', 'day job', 'on the side', 'tour of the architecture',
  'management in miniature', 'no description yet', 'lorem ipsum', 'todo', 'tbd'];

// The copy states facts, not availability: no public text (page source, structured data or llms.txt) advertises it.
const AVAILABILITY_PHRASES = ['open to work', 'open to remote', 'open to roles', 'open to new', 'open to opportunities',
  'open to hybrid', 'looking for a new', 'job search', 'available for hire', 'actively looking'];
const availabilityHit = (s) => AVAILABILITY_PHRASES.find((phrase) => new RegExp(`\\b${phrase.replace(/ /g, '\\s+')}\\b`, 'i').test(s));

// The owner's rules on figures (.claude/rules/profile-content.md): no counts of pull requests, commits, lines of
// code, stars or agents; and the peak team size is stated once, in the MitraTech highlights, across all public text.
const VANITY_METRIC = /\b\d[\d,]*\+?\s+(?:merged\s+)?(?:pull\s+requests|PRs|commits|lines\s+of\s+code|GitHub\s+stars|stars|(?:Claude\s+Code\s+|AI\s+)?agents)\b/i;
const PEAK_TEAM = /\b12\s+engineers\b/gi;

// Privacy rules: the phone number and street address stay off the public site.
const PRIVACY_PATTERNS = [
  { name: 'phone number', re: /\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/ },
  { name: 'postal code', re: /\b[A-Z]\d[A-Z] ?\d[A-Z]\d\b/ },
];

// Sites that refuse automated requests (LinkedIn answers 999); they are skipped, not failed.
const SKIP_EXTERNAL = [/^https:\/\/(www\.)?linkedin\.com\//];

// GitHub activity under Projects: the Site workflow writes this snapshot on each deploy, and github-activity.js shows it,
// calling GitHub's API only when it's stale or missing. It isn't committed; a local copy is checked when present.
const GITHUB_SNAPSHOT = 'assets/data/github.json';
const GITHUB_SCRIPT = 'assets/js/github-activity.js';
const SNAPSHOT_READER_AND_WRITER = [GITHUB_SCRIPT, '.github/workflows/site.yml'];
const isText = (v) => typeof v === 'string';
const isDate = (v) => isText(v) && /^\d{4}-\d{2}-\d{2}T/.test(v) && !Number.isNaN(Date.parse(v));
const orNull = (test) => (v) => v === null || test(v);
// The fields github-activity.js reads from each commit and repo, and what each must hold.
const SNAPSHOT_FIELDS = {
  commits: {
    html_url: (v) => isText(v) && v.startsWith('https://github.com/'),
    parents: Array.isArray,
    'commit.author.date': isDate,
    'commit.message': isText,
  },
  repos: {
    name: isText,
    html_url: isText,
    description: orNull(isText),
    fork: (v) => typeof v === 'boolean',
    archived: (v) => typeof v === 'boolean',
    pushed_at: isDate,
    topics: orNull((v) => Array.isArray(v) && v.every(isText)),
    language: orNull(isText),
    stargazers_count: Number.isInteger,
    homepage: orNull(isText),
  },
};

// What search engines and AI assistants read besides the pages: robots.txt lets every crawler in and names the
// sitemap; the sitemap lists every indexable page (its canonical address) and the résumé PDF; llms.txt is a short
// Markdown summary whose links must lead somewhere. Structured data (JSON-LD) must parse.
const ROBOTS = 'robots.txt';
const SITEMAP = 'sitemap.xml';
const LLMS_TXT = 'llms.txt';
// Google Search Console keeps the site verified only while this tag stays on the home page.
const SEARCH_CONSOLE_TAG = /<meta name="google-site-verification" content="[\w-]+">/;

// The core flows and the tests that cover each at every level; see checkCoreFlows().
const CORE_FLOWS = 'docs/core-flows.md';
const CORE_FLOW_COLUMNS = ['Flow', 'Unit', 'Integration', 'UI'];

// What the Site workflow leaves out of the deployed site (its rsync --exclude list): Claude's instructions, the
// documentation, scripts and tests. Visitors get only the pages and their assets.
const SITE_WORKFLOW = '.github/workflows/site.yml';
const NOT_DEPLOYED = ['.git', '.github', '.claude', 'scripts', 'docs', 'tests', '.gitignore', 'CLAUDE.md'];

// The tests of docs/core-flows.md run on every push and pull request, and the site deploys only when they pass: the
// Site workflow runs the unit and integration tests (`node --test`) and the UI tests (tests/ui/run.sh, Playwright at a
// pinned version through npx), and its build job needs both jobs. No npm package is ever added to the repo.
const UI_TESTS = 'tests/ui/run.sh';
const BUILD_NEEDS = ['check', 'ui'];
const NO_PACKAGES = ['package.json', 'package-lock.json', 'npm-shrinkwrap.json', 'yarn.lock', 'pnpm-lock.yaml', 'node_modules'];

// Claude's instructions: CLAUDE.md, loaded with every request, and the .claude/rules/ files, each loaded only when
// Claude touches a file its `paths` globs match. These budgets keep them from growing unnoticed: raise one only
// with the owner's OK.
const CLAUDE_MD = 'CLAUDE.md';
const CLAUDE_MD_MAX_WORDS = 600;
const RULES_DIR = '.claude/rules';
const RULE_MAX_WORDS = 500; // each rules file, not counting its frontmatter
// The subagents in .claude/agents/ (reviewers the site-audit skill runs), each with a name, a description and a budget.
const AGENTS_DIR = '.claude/agents';
const AGENT_MAX_WORDS = 500;

const IN_ACTIONS = process.env.GITHUB_ACTIONS === 'true';
const problems = [];
const report = (level, file, message) => problems.push({ level, file, message });
const error = (file, message) => report('error', file, message);

const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const exists = (rel) => existsSync(join(ROOT, rel));
const htmlCache = new Map();
const html = (rel) => {
  if (!htmlCache.has(rel)) htmlCache.set(rel, read(rel));
  return htmlCache.get(rel);
};

/** Removes HTML comments the way a browser reads them: one pass, a comment ends at the first `-->` or `--!>`,
 * and an unclosed one runs to the end of the file. Scanned by index rather than a regex replace. */
const stripComments = (s) => {
  let out = '';
  let i = 0;
  for (;;) {
    const start = s.indexOf('<!--', i);
    if (start === -1) return out + s.slice(i);
    out += s.slice(i, start);
    const close = /--!?>/g;
    close.lastIndex = start + 4;
    const end = close.exec(s);
    if (!end) return out;
    i = end.index + end[0].length;
  }
};
const idsIn = (s) => [...stripComments(s).matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
const attrs = (s, name) => [...stripComments(s).matchAll(new RegExp(`\\s${name}="([^"]*)"`, 'g'))].map((m) => m[1]);
const tags = (s, name) => stripComments(s).match(new RegExp(`<${name}\\b[^>]*>`, 'gi')) || [];

/** The visible copy of a page: text content plus user-facing attributes, without code or markup. */
const visibleText = (s) => {
  const withoutCode = stripComments(s)
    .replace(/<script\b[\s\S]*?<\/script\b[^>]*>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style\b[^>]*>/gi, ' ')
    .replace(/<svg\b[\s\S]*?<\/svg\b[^>]*>/gi, ' ');
  const userAttrs = [...withoutCode.matchAll(/\s(?:alt|aria-label|title|content)="([^"]*)"/g)].map((m) => m[1]);
  const text = withoutCode.replace(/<[^>]+>/g, ' ');
  return `${text} ${userAttrs.join(' ')}`.replace(/&amp;/g, '&').replace(/&[a-z]+;|&#\d+;/g, ' ').replace(/\s+/g, ' ');
};

/** Resolves a link on `page` to a repo file and fragment, or null for external / non-file links. */
const resolveLocal = (page, href) => {
  let url = href;
  if (url.startsWith(SITE_ORIGIN)) url = `/${url.slice(SITE_ORIGIN.length)}`;
  if (/^(https?:|mailto:|tel:|data:|javascript:)/i.test(url)) return null;
  const [beforeHash, fragment = ''] = url.split('#');
  const path = beforeHash.split('?')[0];
  if (!path) return { file: page, fragment };
  let file = path.startsWith('/') ? path.slice(1) : posix.join(posix.dirname(page), path);
  file = posix.normalize(file);
  if (file === '.' || file === '') file = 'index.html';
  if (file.endsWith('/')) file += 'index.html';
  else if (exists(file) && statSync(join(ROOT, file)).isDirectory()) file += '/index.html';
  return { file, fragment };
};

function checkPages() {
  const versions = new Set();
  const peakTeam = []; // each public page (or llms.txt) where the peak team size appears
  const eventTitles = new Map(); // click-event name -> title, across pages

  for (const page of PAGES) {
    if (!exists(page)) { error(page, 'page is missing'); continue; }
    const s = html(page);

    if (!/<html\s[^>]*lang="[^"]+"/.test(s)) error(page, 'the <html> element needs a lang attribute');
    if (!/<title>[^<]+<\/title>/.test(s)) error(page, 'missing <title>');
    if (PAGES_NEEDING_DESCRIPTION.includes(page) && !/<meta name="description" content="[^"]+"/.test(s)) {
      error(page, 'missing meta description');
    }
    const h1s = tags(s, 'h1').length;
    if (h1s !== 1) error(page, `expected exactly one <h1>, found ${h1s}`);

    const ids = idsIn(s);
    const dupes = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
    if (dupes.length) error(page, `duplicate ids: ${dupes.join(', ')}`);

    for (const name of ['aria-controls', 'aria-labelledby', 'aria-describedby']) {
      for (const value of attrs(s, name)) {
        for (const id of value.split(/\s+/)) if (!ids.includes(id)) error(page, `${name}="${id}" points to a missing id`);
      }
    }

    for (const img of tags(s, 'img')) if (!/\salt="/.test(img)) error(page, `image without alt text: ${img.slice(0, 80)}`);
    for (const a of tags(s, 'a')) {
      if (/target="_blank"/.test(a) && !/rel="[^"]*noopener/.test(a)) error(page, `link opens a new tab without rel="noopener": ${a.slice(0, 90)}`);
    }
    // Every link to another site opens in a new tab and says so to screen readers; links within the site don't.
    for (const [link, open, host] of s.matchAll(/(<a\s[^>]*href="https?:\/\/([^/"]+)[^"]*"[^>]*>)[\s\S]*?<\/a>/g)) {
      if (host === new URL(SITE_ORIGIN).host) continue;
      if (!/target="_blank"/.test(open) || !link.includes('<span class="new-tab"> (opens in new tab)</span>')) {
        error(page, `a link to another site must open in a new tab (target="_blank" rel="noopener") and end with <span class="new-tab"> (opens in new tab)</span>: ${open.slice(0, 90)}`);
      }
    }

    // Every local link, image, stylesheet, script and in-page anchor must resolve.
    const refs = [...attrs(s, 'href'), ...attrs(s, 'src'), ...attrs(s, 'srcset').flatMap((v) => v.split(',').map((p) => p.trim().split(/\s+/)[0]))];
    for (const ref of refs) {
      const target = resolveLocal(page, ref);
      if (!target) continue;
      if (!exists(target.file)) { error(page, `broken link: ${ref} (no file ${target.file})`); continue; }
      if (UNLISTED_PAGES.includes(target.file) && target.file !== page) error(page, `links to the unlisted page ${target.file}`);
      if (target.fragment && !SCRIPT_FRAGMENTS.includes(target.fragment) && target.file.endsWith('.html')
        && !idsIn(html(target.file)).includes(target.fragment)) {
        error(page, `broken anchor: ${ref} (no id "${target.fragment}" in ${target.file})`);
      }
    }

    // Visit statistics: one GoatCounter script and a notice on public pages; none on unlisted pages. allow_local
    // would count local previews and the résumé PDF build, which renders the page from 127.0.0.1.
    const counters = tags(s, 'script').filter((t) => /\sdata-goatcounter=/.test(t));
    if (UNLISTED_PAGES.includes(page)) {
      if (counters.length) error(page, 'unlisted pages must not load the GoatCounter script');
      if (!/<meta name="robots" content="noindex/.test(s)) error(page, 'unlisted pages need <meta name="robots" content="noindex">');
    } else {
      if (counters.length !== 1) error(page, `expected the GoatCounter script once, found ${counters.length}`);
      for (const t of counters) {
        if (!t.includes(`data-goatcounter="${ANALYTICS.endpoint}"`) || !t.includes(`src="${ANALYTICS.script}"`)) {
          error(page, `the GoatCounter script must send to ${ANALYTICS.endpoint} and load ${ANALYTICS.script}`);
        }
      }
      if (!attrs(s, 'href').includes(ANALYTICS.privacyPolicy)) error(page, `missing the visit statistics notice (link to ${ANALYTICS.privacyPolicy})`);
    }
    if (/allow_local/.test(stripComments(s))) error(page, 'GoatCounter must not use allow_local');

    // Click events: names GoatCounter accepts, and one title per name (the dashboard shows only one).
    for (const el of stripComments(s).match(/<[a-z][^>]*\sdata-goatcounter-click="[^"]*"[^>]*>/gi) || []) {
      const name = el.match(/\sdata-goatcounter-click="([^"]*)"/)[1];
      const title = (el.match(/\sdata-goatcounter-title="([^"]*)"/) || [])[1];
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) error(page, `click event "${name}" should be lowercase words joined by hyphens`);
      if (!title) error(page, `click event "${name}" needs a data-goatcounter-title`);
      else if (!eventTitles.has(name)) eventTitles.set(name, title);
      else if (eventTitles.get(name) !== title) {
        error(page, `click event "${name}" has two titles ("${eventTitles.get(name)}" and "${title}")`);
        eventTitles.set(name, title);
      }
    }

    for (const m of s.matchAll(/\?v=([\w.-]+)"/g)) versions.add(m[1]);

    // Copy and privacy rules apply to everything a visitor can read.
    const text = visibleText(s);
    for (const phrase of BANNED_PHRASES) {
      if (new RegExp(`\\b${phrase.replace(/ /g, '\\s+')}\\b`, 'i').test(text)) error(page, `unprofessional or placeholder wording: "${phrase}"`);
    }
    for (const { name, re } of PRIVACY_PATTERNS) {
      const hit = s.match(re);
      if (hit) error(page, `possible ${name} on a public page: "${hit[0]}"`);
    }
    const availability = availabilityHit(s);
    if (availability) error(page, `availability wording ("${availability}"): the copy states facts only`);
    const vanity = s.match(VANITY_METRIC) || text.match(VANITY_METRIC);
    if (vanity) error(page, `vanity metric "${vanity[0]}": no counts of pull requests, commits, lines of code, stars or agents`);
    peakTeam.push(...[...s.matchAll(PEAK_TEAM)].map(() => page));
  }
  if (exists(LLMS_TXT)) {
    const llms = read(LLMS_TXT);
    const vanity = llms.match(VANITY_METRIC);
    if (vanity) error(LLMS_TXT, `vanity metric "${vanity[0]}": no counts of pull requests, commits, lines of code, stars or agents`);
    peakTeam.push(...[...llms.matchAll(PEAK_TEAM)].map(() => LLMS_TXT));
  }
  if (peakTeam.length > 1) error(peakTeam[1], `"12 engineers" appears ${peakTeam.length} times (${peakTeam.join(', ')}); state the peak team size once, in the MitraTech highlights`);

  if (versions.size > 1) error('index.html', `asset versions differ between pages (${[...versions].join(', ')}); bump them together`);
}

function checkAssets() {
  if (!exists(RESUME_PDF)) error(RESUME_PDF, 'résumé PDF is missing');
  else if (statSync(join(ROOT, RESUME_PDF)).size < 20_000) error(RESUME_PDF, 'résumé PDF looks too small to be complete');

  checkResumeSvg();

  if (!exists(OG_IMAGE.path)) {
    error(OG_IMAGE.path, 'link-preview image is missing');
  } else {
    const png = readFileSync(join(ROOT, OG_IMAGE.path));
    const width = png.readUInt32BE(16);
    const height = png.readUInt32BE(20);
    if (width !== OG_IMAGE.width || height !== OG_IMAGE.height) {
      error(OG_IMAGE.path, `link-preview image is ${width}×${height}; LinkedIn expects ${OG_IMAGE.width}×${OG_IMAGE.height}`);
    }
  }

  for (const file of ['assets/js/main.js', GITHUB_SCRIPT, SEARCH_SCRIPT, 'README.md', GITHUB_SNAPSHOT, LLMS_TXT]) {
    if (!exists(file)) continue;
    for (const { name, re } of PRIVACY_PATTERNS) {
      const hit = read(file).match(re);
      if (hit) error(file, `possible ${name}: "${hit[0]}"`);
    }
  }
}

/** robots.txt, sitemap.xml, llms.txt, canonical addresses and structured data; see ROBOTS above. */
function checkDiscovery() {
  const indexable = PAGES.filter((page) => exists(page) && !/<meta name="robots" content="[^"]*noindex/.test(html(page)));
  const canonicalOf = (page) => SITE_ORIGIN + page.replace(/(^|\/)index\.html$/, '$1');

  for (const page of PAGES.filter(exists)) {
    const s = stripComments(html(page));
    const canonical = (s.match(/<link rel="canonical" href="([^"]*)"/) || [])[1];
    if (indexable.includes(page) && canonical !== canonicalOf(page)) error(page, `needs <link rel="canonical" href="${canonicalOf(page)}">`);
    for (const m of s.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      try { JSON.parse(m[1]); } catch (e) { error(page, `structured data (JSON-LD) is not valid JSON: ${e.message}`); }
    }
  }

  if (exists('index.html') && !SEARCH_CONSOLE_TAG.test(stripComments(html('index.html')))) {
    error('index.html', 'needs its <meta name="google-site-verification"> tag, or Google Search Console unverifies the site');
  }

  if (!exists(ROBOTS)) error(ROBOTS, 'is missing: it lets crawlers in and names the sitemap');
  else {
    const robots = read(ROBOTS);
    const blocked = robots.match(/^\s*Disallow:\s*\S.*$/im);
    if (blocked) error(ROBOTS, `blocks crawlers ("${blocked[0].trim()}"); keep pages out of search with <meta name="robots" content="noindex"> instead`);
    if (!robots.split(/\r?\n/).some((line) => line.trim() === `Sitemap: ${SITE_ORIGIN}${SITEMAP}`)) error(ROBOTS, `needs the line "Sitemap: ${SITE_ORIGIN}${SITEMAP}"`);
  }

  if (!exists(SITEMAP)) error(SITEMAP, 'is missing: it lists the pages for search engines');
  else {
    const listed = [...stripComments(read(SITEMAP)).matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
    const expected = [...indexable.map(canonicalOf), SITE_ORIGIN + RESUME_PDF];
    for (const url of expected) if (!listed.includes(url)) error(SITEMAP, `is missing ${url}`);
    for (const url of listed) if (!expected.includes(url)) error(SITEMAP, `lists ${url}, which is not an indexable page or the résumé PDF`);
  }

  if (!exists(LLMS_TXT)) error(LLMS_TXT, 'is missing: it summarizes the site for AI assistants');
  else {
    const text = read(LLMS_TXT);
    if (!/^# \S/.test(text)) error(LLMS_TXT, 'must start with a "# Name" heading');
    if (!/^> \S/m.test(text)) error(LLMS_TXT, 'needs a one-paragraph "> " summary under the heading');
    const availability = availabilityHit(text);
    if (availability) error(LLMS_TXT, `availability wording ("${availability}"): the copy states facts only`);
    for (const [, url] of text.matchAll(/\]\((https?:[^)\s]+)\)/g)) {
      const target = resolveLocal('index.html', url);
      if (target && !exists(target.file)) error(LLMS_TXT, `broken link: ${url} (no file ${target.file})`);
    }
  }
}

/** Each page the résumé viewer shows is a letter-size SVG on a white sheet, linked for download; the workflow remakes them. */
function checkResumeSvg() {
  if (!exists(RESUME_VIEWER)) return;
  const s = stripComments(html(RESUME_VIEWER));
  const shown = [...s.matchAll(/<img\b[^>]*\ssrc="([^"]*Resume-page-(\d+)\.svg)"/g)];
  if (!shown.length) error(RESUME_VIEWER, 'shows no résumé pages (img src="…Resume-page-N.svg")');
  shown.forEach(([, src, n], i) => {
    if (Number(n) !== i + 1) error(RESUME_VIEWER, `the résumé pages must be shown in order: image ${i + 1} is page ${n}`);
    const file = resolveLocal(RESUME_VIEWER, src)?.file;
    if (!file || !exists(file)) return; // reported as a broken link
    const svg = read(file);
    if (!/^(<\?xml[^>]*>\s*)?<svg\b[^>]*viewBox="0 0 612 792"/.test(svg)) error(file, 'should be a letter-size SVG page (viewBox="0 0 612 792"): remake it with node scripts/resume-svg.mjs');
    else if (!/<rect x="0" y="0" width="612" height="792" fill="#ffffff"\/>/.test(svg)) error(file, 'needs its white sheet, so it reads on dark screens: remake it with node scripts/resume-svg.mjs');
  });
  // The PDF is the one download (owner, 2026-11-30): the SVG pages are for reading in the browser, not for saving.
  const downloads = tags(s, 'a').filter((a) => /\sdownload[\s>]/.test(a)).map((a) => a.match(/href="([^"]*)"/)?.[1]);
  if (!downloads.includes(`/${RESUME_PDF}`)) error(RESUME_VIEWER, `must offer the PDF as a download (/${RESUME_PDF})`);
  for (const href of downloads) if (href !== `/${RESUME_PDF}`) error(RESUME_VIEWER, `offers ${href} as a download; the PDF is the only one`);
  if (exists(SITE_WORKFLOW) && !withoutLineComments(read(SITE_WORKFLOW)).includes(RESUME_SVG_STEP)) {
    error(SITE_WORKFLOW, `must remake the résumé SVGs after rendering the PDF (${RESUME_SVG_STEP})`);
  }
}

/** The first item in `list` with a field that doesn't hold what github-activity.js expects, as "[3].pushed_at", or null. */
const badField = (list, fields) => {
  for (const [i, item] of list.entries()) {
    for (const [path, ok] of Object.entries(fields)) {
      const value = path.split('.').reduce((v, key) => (v && typeof v === 'object' ? v[key] : undefined), item);
      if (!ok(value)) return `[${i}].${path}`;
    }
  }
  return null;
};

/** A file's text without its whole-line comments (// in JavaScript, # in YAML and shell). */
const withoutLineComments = (s) => s.split('\n').filter((line) => !/^\s*(\/\/|#)/.test(line)).join('\n');

/** Whether `page` loads `script` with a <script src>, after main.js (deferred scripts run in order). */
const loadsScript = (page, script) => {
  const srcs = tags(html(page), 'script').map((tag) => (tag.match(/\ssrc="\/?([^"?]+)/) || [])[1]).filter(Boolean);
  return srcs.includes(script) && srcs.indexOf('assets/js/main.js') < srcs.indexOf(script);
};

/** The address a page is served at: "how-i-work/index.html" is "/how-i-work/". */
const servedPath = (page) => `/${page.replace(/index\.html$/, '')}`;

function checkSearch() {
  const main = SEARCH_SCRIPT;
  if (!exists(main)) { error(main, 'is missing: it runs the site search'); return; }
  const list = withoutLineComments(read(main)).match(/const SEARCH_PAGES = \[([\s\S]*?)\];/);
  if (!list) { error(main, 'must list the pages search indexes in SEARCH_PAGES'); return; }
  const paths = [...list[1].matchAll(/path: '([^']+)'/g)].map((m) => m[1]);
  for (const page of SEARCHABLE_PAGES) {
    if (!paths.includes(servedPath(page))) error(main, `SEARCH_PAGES must include ${servedPath(page)} (${page}) so search finds its content`);
    if (!exists(page)) continue;
    for (const part of SEARCH_MARKUP) if (!html(page).includes(part)) error(page, `the header's site search is missing ${part}`);
    if (!loadsScript(page, SEARCH_SCRIPT)) error(page, `has the site search but doesn't load ${SEARCH_SCRIPT}`);
  }
  for (const path of paths) {
    if (!SEARCHABLE_PAGES.some((page) => servedPath(page) === path)) error(main, `SEARCH_PAGES lists ${path}, which isn't a page with content`);
  }
}

// System design diagrams: each one's "Open in draw.io" link must open the same boxes, in the same order, as the list on
// the page, in a new tab. node scripts/drawio.mjs rebuilds the links after a diagram changes.
function checkDiagrams() {
  if (!exists(DIAGRAM_PAGE)) { error(DIAGRAM_PAGE, 'is missing'); return; }
  for (const problem of diagramProblems(read(DIAGRAM_PAGE))) error(DIAGRAM_PAGE, problem);
}

function checkGitHubSnapshot() {
  // A page with GitHub activity loads the script that fills it.
  for (const page of PAGES) {
    if (exists(page) && /data-gh-(commits|repos)/.test(html(page)) && !loadsScript(page, GITHUB_SCRIPT)) {
      error(page, `shows GitHub activity but doesn't load ${GITHUB_SCRIPT}`);
    }
  }
  // github-activity.js reads the snapshot from where the Site workflow writes it; a mention in a comment doesn't count.
  for (const file of SNAPSHOT_READER_AND_WRITER) {
    if (exists(file) && !withoutLineComments(read(file)).includes(GITHUB_SNAPSHOT)) {
      error(file, `must use ${GITHUB_SNAPSHOT}: the Site workflow writes the GitHub snapshot there and github-activity.js reads it`);
    }
  }
  if (!exists(GITHUB_SNAPSHOT)) return;

  let snapshot;
  try {
    snapshot = JSON.parse(read(GITHUB_SNAPSHOT));
  } catch (e) {
    error(GITHUB_SNAPSHOT, `is not valid JSON: ${e.message}`);
    return;
  }
  const { generatedAt, commits, repos } = snapshot ?? {};
  if (!isDate(generatedAt)) error(GITHUB_SNAPSHOT, '"generatedAt" must be an ISO date and time');

  if (!commits || typeof commits !== 'object' || Array.isArray(commits)) {
    error(GITHUB_SNAPSHOT, '"commits" must be an object of lists, keyed by "owner/repo"');
  } else {
    for (const [repo, list] of Object.entries(commits)) {
      if (!Array.isArray(list)) { error(GITHUB_SNAPSHOT, `commits["${repo}"] must be a list`); continue; }
      const bad = badField(list, SNAPSHOT_FIELDS.commits);
      if (bad) error(GITHUB_SNAPSHOT, `commits["${repo}"]${bad} is missing or not what github-activity.js expects`);
    }
    // A list for every repo whose commits the home page shows.
    for (const repo of exists('index.html') ? attrs(html('index.html'), 'data-gh-commits') : []) {
      if (!Array.isArray(commits[repo])) error(GITHUB_SNAPSHOT, `has no commits for ${repo}, which index.html shows`);
    }
  }

  if (!Array.isArray(repos)) {
    error(GITHUB_SNAPSHOT, '"repos" must be a list');
  } else {
    const bad = badField(repos, SNAPSHOT_FIELDS.repos);
    if (bad) error(GITHUB_SNAPSHOT, `repos${bad} is missing or not what github-activity.js expects`);
  }
}

/**
 * docs/core-flows.md: each flow names a test at every level (`file` › exact title), or — for a gap. Every named
 * test must exist under that title, and the gap count must equal "Gaps allowed:", which only ever goes down.
 * Returns the summary line, or null when the file is missing.
 */
function checkCoreFlows() {
  if (!exists(CORE_FLOWS)) { error(CORE_FLOWS, 'is missing: list the core flows and their unit, integration and UI tests'); return null; }
  const lines = read(CORE_FLOWS).split(/\r?\n/).map((line) => line.trim());
  const allowedMatch = lines.map((line) => line.match(/^Gaps allowed: *(\d+)$/)).find(Boolean);
  if (!allowedMatch) error(CORE_FLOWS, 'needs a "Gaps allowed: N" line');
  const allowed = allowedMatch ? Number(allowedMatch[1]) : 0;

  // Table rows without the |---| line, split into cells on unescaped pipes. The first row is the header.
  const [header, ...flows] = lines.filter((line) => line.startsWith('|') && !/^[|:\s-]+$/.test(line))
    .map((line) => line.replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, '|')));
  if (header?.join() !== CORE_FLOW_COLUMNS.join()) error(CORE_FLOWS, `the table's columns must be ${CORE_FLOW_COLUMNS.join(' | ')}`);
  if (!flows.length) error(CORE_FLOWS, 'lists no flows');

  let tests = 0;
  let gaps = 0;
  for (const [flow, ...levels] of flows) {
    if (!flow || levels.length !== 3) { error(CORE_FLOWS, `row "${flow}" needs a flow and three cells (— for a missing test)`); continue; }
    for (const [i, cell] of levels.entries()) {
      if (cell === '—') { gaps++; continue; }
      if (!cell) { error(CORE_FLOWS, `"${flow}" has an empty ${CORE_FLOW_COLUMNS[i + 1]} cell: name a test, or — for a gap`); continue; }
      for (const ref of cell.split(/\s*<br>\s*/)) {
        const m = ref.match(/^`([^`]+)` › (.+)$/);
        if (!m) { error(CORE_FLOWS, `"${flow}" (${CORE_FLOW_COLUMNS[i + 1]}): "${ref}" should be \`file\` › test title, or —`); continue; }
        const [, file, title] = m;
        tests++;
        if (!exists(file) || !statSync(join(ROOT, file)).isFile()) { error(CORE_FLOWS, `"${flow}" names ${file}, which doesn't exist`); continue; }
        const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const declared = new RegExp(`(?<![\\w.$])(?:test|it|test\\.describe)\\(\\s*(['"\`])${escaped}\\1`);
        if (!withoutLineComments(read(file)).split('\n').some((line) => declared.test(line))) error(CORE_FLOWS, `"${flow}" names "${title}", which ${file} doesn't declare with test(, it( or test.describe(`);
      }
    }
  }
  if (allowedMatch && gaps < allowed) error(CORE_FLOWS, `close the gap count: set Gaps allowed: ${gaps}`);
  if (allowedMatch && gaps > allowed) error(CORE_FLOWS, `a core flow lost a test: ${gaps} gaps, but Gaps allowed: ${allowed}`);
  return `Core flows: ${flows.length} flows, ${tests} tests named, ${gaps} gaps (allowed ${allowed})`;
}

function checkNotDeployed() {
  if (!exists(SITE_WORKFLOW)) { error(SITE_WORKFLOW, 'is missing: it checks, builds and deploys the site'); return; }
  const rsync = withoutLineComments(read(SITE_WORKFLOW)).split('\n').find((line) => /\brsync\b/.test(line)) ?? '';
  for (const path of NOT_DEPLOYED) {
    if (!rsync.includes(`--exclude '${path}'`)) error(SITE_WORKFLOW, `the Assemble site step must leave ${path} out of the deployed site (rsync --exclude '${path}')`);
  }
}

/** The workflow runs every level of tests and deploys only after them; the repo holds no npm package. */
function checkTestsRun(files) {
  if (exists(SITE_WORKFLOW)) {
    const workflow = withoutLineComments(read(SITE_WORKFLOW));
    if (!/^\s+(?:- )?run: node --test\b/m.test(workflow)) error(SITE_WORKFLOW, 'must run the unit and integration tests (run: node --test)');
    if (!new RegExp(`^\\s+(?:- )?run: ${UI_TESTS}\\s*$`, 'm').test(workflow)) error(SITE_WORKFLOW, `must run the UI tests (run: ${UI_TESTS})`);
    if (!/^on:[\s\S]*^\s+pull_request:/m.test(workflow)) error(SITE_WORKFLOW, 'must run on every pull request');
    const build = workflow.match(/^ {2}build:\n((?: {4}.*\n|\s*\n)*)/m)?.[1] ?? '';
    const needs = (build.match(/^ {4}needs: *\[([^\]]*)\]/m)?.[1] ?? build.match(/^ {4}needs: *(\S+)/m)?.[1] ?? '').split(',').map((n) => n.trim());
    for (const job of BUILD_NEEDS) if (!needs.includes(job)) error(SITE_WORKFLOW, `the build job must need the ${job} job, so the site deploys only after its tests pass`);
  }
  if (!exists(UI_TESTS)) error(UI_TESTS, 'is missing: it runs the UI tests');
  else if (!/^version="\$\{PLAYWRIGHT_VERSION:-\d+\.\d+\.\d+\}"$/m.test(read(UI_TESTS))) error(UI_TESTS, 'must pin an exact Playwright version (version="${PLAYWRIGHT_VERSION:-X.Y.Z}")');
  for (const file of files) {
    const name = file.split('/');
    if (name.some((part) => NO_PACKAGES.includes(part))) error(file, 'no npm packages in the repo: the site has no build step or dependencies, and Playwright runs through npx');
  }
}

/** Every file under `dir` (relative to ROOT, with forward slashes), leaving out .git and node_modules. */
const walk = (dir) => readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
  const rel = dir ? `${dir}/${entry.name}` : entry.name;
  if (entry.isDirectory()) return ['.git', 'node_modules'].includes(entry.name) ? [] : walk(rel);
  return entry.isFile() ? [rel] : [];
});

/**
 * The repo's files as git sees them: tracked, plus new files it isn't told to ignore. Without git (or outside a
 * repo), every file on disk with `git: false`, as ignored files can't be told apart then.
 */
function repoFiles() {
  try {
    const out = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return { files: [...new Set(out.split('\0').filter(Boolean))], git: true };
  } catch {
    return { files: walk(''), git: false };
  }
}

/** CLAUDE.md's word budget, every .claude/rules/ file's paths and size, and every .claude/agents/ file's name and size. Returns the summary line. */
function checkInstructionFiles() {
  const { files, git } = repoFiles();
  const ruleFiles = exists(RULES_DIR) ? walk(RULES_DIR).filter((file) => file.endsWith('.md')) : [];
  for (const file of ruleFiles) {
    if (git && !files.includes(file)) error(file, 'is ignored by git, so it never reaches the repo: un-ignore .claude/rules/ in .gitignore');
  }
  const { problems: found, claudeMdWords, ruleWords } = instructionReport({
    claudeMd: exists(CLAUDE_MD) ? read(CLAUDE_MD) : null,
    rules: ruleFiles.map((file) => ({ file, text: read(file) })),
    files,
    limits: { claudeMd: CLAUDE_MD_MAX_WORDS, rule: RULE_MAX_WORDS },
  });
  for (const { file, message } of found) error(file, message);
  const agentFiles = exists(AGENTS_DIR) ? walk(AGENTS_DIR).filter((file) => file.endsWith('.md')) : [];
  for (const file of agentFiles) {
    if (git && !files.includes(file)) error(file, 'is ignored by git, so it never reaches the repo: un-ignore .claude/agents/ in .gitignore');
  }
  const { problems: agentProblems } = agentReport({ agents: agentFiles.map((file) => ({ file, text: read(file) })), limit: AGENT_MAX_WORDS });
  for (const { file, message } of agentProblems) error(file, message);
  const rules = ruleFiles.length ? `, largest ${Math.max(...ruleWords)} of ${RULE_MAX_WORDS} words` : '';
  return `Instructions for Claude: ${CLAUDE_MD} ${claudeMdWords} of ${CLAUDE_MD_MAX_WORDS} words; ${ruleFiles.length} rules file(s) in ${RULES_DIR}/${rules}; ${agentFiles.length} agent(s) in ${AGENTS_DIR}/`;
}

async function checkExternalLinks() {
  const links = new Map(); // url -> first page it appears on
  for (const page of PAGES.filter(exists)) {
    for (const a of tags(html(page), 'a')) {
      const href = (a.match(/\shref="([^"]+)"/) || [])[1];
      if (!href || !/^https?:\/\//.test(href) || href.startsWith(SITE_ORIGIN)) continue;
      if (!links.has(href)) links.set(href, page);
    }
  }

  const headers = { 'user-agent': 'Mozilla/5.0 (compatible; site-link-check; +https://shayanzafar.github.io/)' };
  for (const [url, page] of links) {
    if (SKIP_EXTERNAL.some((re) => re.test(url))) continue;
    let status = 0;
    let detail = '';
    for (let attempt = 1; attempt <= 3 && !(status >= 200 && status < 400); attempt++) {
      try {
        let res = await fetch(url, { method: 'HEAD', redirect: 'follow', headers, signal: AbortSignal.timeout(20_000) });
        if (res.status >= 400) res = await fetch(url, { method: 'GET', redirect: 'follow', headers, signal: AbortSignal.timeout(20_000) });
        status = res.status;
      } catch (e) {
        detail = e.cause?.code || e.name || String(e);
      }
      if (!(status >= 200 && status < 400) && attempt < 3) await new Promise((r) => setTimeout(r, 2_000 * attempt));
    }
    if (!(status >= 200 && status < 400)) error(page, `external link failed (${status || detail}): ${url}`);
  }
  return links.size;
}

const started = Date.now();
const summaries = [];
// Commit messages and pull request text are public too, and history keeps them. In CI the Site workflow passes the
// pull request's title and description as PR_TITLE and PR_BODY; locally, the commits not yet on origin/master are read.
function checkPublicHistoryText() {
  const texts = [['pull request title', process.env.PR_TITLE], ['pull request description', process.env.PR_BODY]];
  try {
    const log = execFileSync('git', ['log', '--format=%h%n%B%x00', 'origin/master..HEAD'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    for (const entry of log.split('\0')) {
      const [hash, ...message] = entry.trim().split('\n');
      if (hash) texts.push([`commit ${hash}`, message.join('\n')]);
    }
  } catch { /* no git or no origin/master (a shallow CI checkout): the pull request text is still checked */ }
  for (const [where, text] of texts) {
    const hit = text && availabilityHit(text);
    if (hit) error(where, `availability wording ("${hit}"): commit messages and pull request text stay neutral`);
  }
}

if (CHECK_INTERNAL) {
  checkPublicHistoryText();
  checkPages(); checkAssets(); checkDiscovery(); checkSearch(); checkDiagrams(); checkGitHubSnapshot(); checkNotDeployed(); checkTestsRun(repoFiles().files);
  summaries.push(checkCoreFlows(), checkInstructionFiles());
}
const externalCount = CHECK_EXTERNAL ? await checkExternalLinks() : 0;

for (const { level, file, message } of problems) {
  if (IN_ACTIONS) console.log(`::${level} file=${file}::${message}`);
  else console.log(`${level === 'error' ? '✗' : '!'} ${file}: ${message}`);
}
for (const line of summaries.filter(Boolean)) console.log(line);
const errorCount = problems.filter((p) => p.level === 'error').length;
const scope = [CHECK_INTERNAL && `${PAGES.length} pages`, CHECK_EXTERNAL && `${externalCount} external links`].filter(Boolean).join(' and ');
console.log(errorCount
  ? `\n${errorCount} problem(s) found while checking ${scope}.`
  : `\nAll checks passed for ${scope} (${((Date.now() - started) / 1000).toFixed(1)}s).`);
process.exit(errorCount ? 1 : 0);
