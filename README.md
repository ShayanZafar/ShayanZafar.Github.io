# shayanzafar.github.io

Personal website of **Shayan Zafar Ahmad**, Senior Software Engineering Manager, live at
**https://shayanzafar.github.io/**.

A fast, dependency-free static site (HTML, CSS, and a little JavaScript) hosted free on GitHub Pages.
No build step: what's in this repo is exactly what gets served.

It's meant to complement LinkedIn, not repeat it: how I lead, what I build (pulled from GitHub), and a compact
career summary. The full résumé lives in the downloadable PDF, which `/resume/` also shows in the browser as SVG pages.

## How the repo is set up

A static site needs little tooling. Most of what's here keeps it correct as it changes, and uses the same way of
working I use on larger products:

- No framework, npm package or build step: one stylesheet and three small scripts in `assets/js/`.
- Every push runs `scripts/check-site.mjs` (links, structure, accessibility basics, privacy and copy rules), unit
  and integration tests on Node's built-in runner, and Playwright UI tests. The site deploys only when all pass.
- Claude Code reviews each pull request. Its instruction files (`CLAUDE.md`, `.claude/`) are checked like code.
- `docs/core-flows.md` maps each flow a visitor relies on to its tests, and `docs/decisions.md` logs decisions,
  one line each.

The rest of this README is the guide for keeping the site up to date.

## License

The code (HTML structure, CSS, JavaScript, scripts, tests and workflows) is under the MIT license in `LICENSE`.
The written content, photos, images and résumé are © Shayan Zafar Ahmad, all rights reserved.

## What's here

| Path | Purpose |
| --- | --- |
| `index.html` | All page content: about and *Now*, how I lead (principles, then the people and delivery changes made in each role), career (with the systems I’ve worked on), projects, contact. Skills and education are print-only (they appear in the PDF) |
| `how-i-work/index.html` | "How I work": long-form engineering and management style, each point backed by an example (served at `/how-i-work/`) |
| `system-design/index.html` | "System design": the architecture and trade-offs of the four private products, each with a flow diagram drawn as an HTML list and an "Open in draw.io" link to an editable copy (served at `/system-design/`) |
| `resume/index.html` | The résumé in the browser: each PDF page as an SVG image that scales to the screen and can be zoomed or opened on its own, with the PDF as the one download (served at `/resume/`) |
| `assets/css/styles.css` | Styles, including automatic dark mode and the print/PDF résumé layout |
| `assets/js/main.js` | Small enhancements on every page: auto-updating "years of experience", career highlight toggles, active nav link |
| `assets/js/github-activity.js` | The GitHub commits and repo list under Projects, from the deploy's snapshot, or GitHub's API when that's stale (home page only) |
| `assets/js/search.js` | Site search in the header (pages with content). Each script is self-contained and loads after `main.js` |
| `assets/data/github.json` | Snapshot of the GitHub commits and repos shown under Projects, written by the Site workflow on every deploy and never committed (git-ignored); `github-activity.js` calls GitHub's API only when it's over 12 hours old or missing |
| `assets/img/shayan-zafar-ahmad.jpg` | Portrait used in the hero (600×600, face-centred crop, metadata stripped) |
| `assets/img/og-image.png` | Link-preview image shown when the URL is shared on LinkedIn, Slack, etc. (1200×627) |
| `assets/Shayan_Zafar_Ahmad_Resume.pdf` | Downloadable résumé, rebuilt from the page's print layout on every deploy |
| `assets/Shayan_Zafar_Ahmad_Resume-page-N.svg` | One SVG per PDF page, made from the PDF by `scripts/resume-svg.mjs` on every deploy, on a white sheet so they read the same in dark mode |
| `scripts/resume-svg.mjs` | Makes the SVG pages from the résumé PDF with `pdftocairo` (poppler-utils), and fails if `/resume/` shows a different number of pages than the PDF has (not deployed) |
| `CLAUDE.md` | Claude Code's standing instructions for the site (rules, the definition of done, commands), loaded with every request and kept within 600 words (not deployed; see [Instructions for Claude](#instructions-for-claude)) |
| `.claude/rules/` | Claude's rules for one area each, loaded only when Claude touches the files they're for: `profile-content.md`, `resume-print.md` and `visit-statistics.md` (not deployed) |
| `.claude/agents/` | Three reviewers Claude can run, each reporting findings without editing: `profile-curator` (what the site says about you, the résumé and a LinkedIn draft), `system-design-reviewer` (the System design page and its diagrams) and `discovery` (search engines and AI assistants) (not deployed; see [Instructions for Claude](#instructions-for-claude)) |
| `scripts/preview.cmd`, `scripts/preview.command`, `scripts/preview.sh` | Double-click (Windows, macOS) or run (Linux) to preview the site at http://localhost:4173 (not deployed) |
| `scripts/check-site.mjs` | Site checks (links, structure, copy and privacy rules, robots.txt, the sitemap, llms.txt and structured data, site search, the GitHub snapshot, the core-flows map, what isn't deployed, that the tests run, Claude's instruction files), run locally and on every push |
| `scripts/drawio.mjs` | Keeps each System design diagram and its "Open in draw.io" link in step: run `node scripts/drawio.mjs` after editing a diagram's boxes to rebuild its link; `check-site.mjs` fails while a link opens different boxes (not deployed) |
| `scripts/instruction-files.mjs` | The pure parts of the check of Claude's instruction files (word counts, `paths` globs), used by `check-site.mjs` and unit-tested (not deployed) |
| `tests/unit/` | Unit tests: one module each (`main.js`, its site search in `search.test.mjs`, a page's own script, the print layout, the checks' `instruction-files.mjs`), with no network. Run with `node --test` (Node's built-in test runner, no packages) locally and on every push and pull request (not deployed) |
| `tests/integration/` | Integration tests: `main.js` on the real pages, the pages with the stylesheet, the résumé PDF and each other, GitHub's API and the snapshot played by stand-ins. Run with `node --test` like the unit tests (not deployed) |
| `tests/ui/` | UI tests: Playwright drives Chromium against the site served by `python3 -m http.server`, with GitHub, GoatCounter, Google Fonts and the linked sites played by the stand-ins in `stand-ins.js`. `run.sh` runs them with Playwright fetched by `npx` at a pinned version, so nothing is installed in the repo; CI runs them on every push and pull request (not deployed) |
| `tests/support/` | What the unit and integration tests run the pages' scripts with: `mini-dom.mjs`, a small stand-in for the browser's DOM (with focus and events that bubble), and `browser.mjs`, a fixed clock and stand-ins for fetch (including the other pages, for search), DOMParser, location and localStorage (not deployed) |
| `docs/core-flows.md` | The core flows a visitor or you rely on, each with the unit, integration and UI tests that cover it, and how many gaps are still allowed (not deployed) |
| `docs/decisions.md` | Decisions you made, one line each (date, decision, why, issue); pending decisions and debt are GitHub issues labelled `decision` and `debt` (not deployed) |
| `.github/ISSUE_TEMPLATE/` | The forms for a new `debt` or `decision` issue |
| `.github/workflows/site.yml` | Checks every change and runs the unit, integration and UI tests, snapshots the GitHub activity, rebuilds the résumé PDF, and deploys only when the checks and tests pass; redeploys daily to keep the snapshot fresh |
| `.github/workflows/claude-code-review.yml` | Claude reviews each pull request once and comments inline, on Sonnet 5.5 (a different model from the one that usually writes the code) |
| `.github/workflows/claude-backlog.yml` | When you comment on a `decision` or `debt` issue, Claude records your answer in `docs/decisions.md`, does the work it calls for and opens a pull request (the `backlog` skill; not deployed) |
| `.github/workflows/auto-merge.yml` | Merges a bot's pull request (Dependabot's minor and patch updates) once every check on it has passed; yours are never touched |
| `.github/workflows/codeql.yml` | CodeQL scans the JavaScript for security problems on every push and weekly |
| `.github/dependabot.yml` | Monthly update pull requests for the GitHub Actions the workflows use |
| `.github/pull_request_template.md` | The checklist every pull request starts from |
| `.claude/skills/verify/SKILL.md` | The `verify` skill: Claude runs `scripts/check-site.mjs` before each commit (not deployed) |
| `.claude/skills/site-audit/SKILL.md` | The `site-audit` skill: runs the three reviewers in `.claude/agents/` together and merges their findings into one prioritized list, with clear fixes in one pull request (not deployed) |
| `.claude/skills/backlog/SKILL.md` | The `backlog` skill: how Claude files, triages and works the `debt` and `decision` issues (not deployed) |
| `robots.txt` | Lets every crawler in, search engines and AI assistants alike, and points them to the sitemap |
| `sitemap.xml` | The public pages and the résumé PDF, for search engines |
| `llms.txt` | A short Markdown summary of who you are, where you work and the main pages, for AI assistants ([llmstxt.org](https://llmstxt.org/)) |
| `favicon.svg`, `apple-touch-icon.png` | Browser tab and home-screen icons |
| `404.html` | Custom "page not found" page; counts the missing address so broken inbound links show up in the statistics |
| `admin/index.html` | Unlisted "Site statistics" page for you: a link to the GoatCounter dashboard and the switch that stops counting your own visits (not linked from the site, `noindex`, never counted) |
| `.nojekyll` | Tells GitHub Pages to serve files as-is (skip Jekyll) |

## Editing

All content lives in `index.html`. The "14 years" / "7 years" figures update themselves each year via
`data-years-since="YYYY-MM"`, so they don't need manual edits.

The résumé PDF rebuilds itself on every deploy, so the download always matches the page, and the SVG pages on `/resume/` are remade from that PDF right after.

**Booking link:** "Request an intro call" points to the Cal.com event `cal.com/shayan-zafar-ahmad/intro-call` (Google Meet, every booking needs your approval) in four places: the hero, the contact panel, the How I work page and the System design page.

**Now section:** update the two lines and the "Updated" month in the About section when your focus changes.

**GitHub activity:** the Projects section lists this site's own latest commits (`data-gh-commits="owner/repo"`, merge
commits skipped) and your other repos (below). Each deploy writes a snapshot of both to `assets/data/github.json`, and
`github-activity.js` shows it. It calls the public GitHub API from the visitor's browser only when the snapshot is over 12 hours
old or missing, so visitors seldom meet GitHub's limit of 60 anonymous requests an hour, and if that call fails, what's
on screen stays. A label beside each list says where it came from: "Synced 3 hours ago" for the snapshot, "Live" for
the API. The commits written into `index.html` are the last resort, shown without JavaScript or when neither the
snapshot nor the API answers, so refresh them occasionally. To feature another repo, copy the project card and change
the `data-gh-*` attributes; the next deploy adds it to the snapshot.

**New repos appear automatically:** under Projects, "More on GitHub" lists your own public repos, so a new repo shows
up within a day of your first push to it (the site redeploys daily), or sooner when this site is pushed. The rules:

- Forks and archived repos are never shown. Neither is anything in `data-gh-exclude` (this site,
  ThirteenF, and CImg, which is a copy of an open-source library).
- The product repos (ThirteenF, and Corpus, Cookery and Proximity in their own organizations) are private, so
  their cards are descriptions written by hand in `index.html`, with no links to the code or the apps: refresh the figures on the AI-native SDLC card (products) when they change. Only a public repo can feed `data-gh-commits`; a private one makes the
  deploy's snapshot step fail.
- A repo appears if it was pushed to in the last 12 months (`data-gh-days`), up to six (`data-gh-max`).
- Add the GitHub topic `portfolio` to show an older repo, or `hide-from-site` to keep one off. Topics are under
  **About ⚙** on the repo's GitHub page.
- A repo's description, language, stars and homepage ("Live site") come straight from GitHub, so fill those in.

The section stays hidden while no repo qualifies. The project card's "In active development" label switches to
"Personal project" automatically after 90 days without commits to this site.

**Site search:** the **Search** button in the header (or the `/` key) opens a field that suggests matching sections
from every page as you type. Up and down arrows move through the suggestions, Enter or a click goes to one, and
Escape closes the list and then the search. Opened again, it shows the last search with the text selected, so typing
starts a new one. It follows the WAI-ARIA combobox pattern. There's no server: the first
time search opens, `search.js` builds an index in the browser from the page itself and fetches the other pages once.
After a jump, the words that matched are highlighted in that section for 4 seconds, then fade (no fade with reduced
motion); on another page the highlight follows through `sessionStorage`. It uses the CSS Custom Highlight API, or
`<mark class="search-mark">` where that's missing, and never changes the text or hides anything.

- An entry is any element in `<main>` with an `id` and an `h1`–`h3` of its own (a section, a role, a principle, a
  project, a trait on How I work), so a suggestion links straight to it. Text in a part without its own heading
  counts towards the section around it. Give a new section an `id` and a heading and it's searchable, with nothing
  else to update.
- Left out: `nav`, `.print-only`, `hidden` and `aria-hidden` elements, section numbers, and anything marked
  `data-search-skip` (the commit and repo lists filled in from GitHub), and the "(opens in new tab)" notes.
- A new page with content goes in `SEARCH_PAGES` in `search.js`, loads `search.js` after `main.js`, and needs the
  header's search markup (copy it from `index.html`); the checks fail otherwise.
- **Résumé** in every page's header, and beside "Request an intro call" in the home page's hero, opens `/resume/`,
  which has the one "Download PDF" link. Below 640px wide the hero's intro call takes the full width and the other
  buttons go two to a row under it, Résumé first. On phones it and the
  Search button show only their icons, and the name beside the logo is hidden below 496px wide so the header stays
  on one line.
- Below 832px wide the section links (About, How I lead, Career, Projects, Systems) move to a second row of the
  header, which scrolls sideways if they don't fit. Systems goes to "Systems I've worked on" in Career.

**Search engines and AI assistants:** what they read besides the visible text is in four places. Keep them in step
with the page when your title, employer or location changes:

- Each page's `<title>`, meta description and Open Graph tags.
- The structured data (JSON-LD) in the `<head>` of `index.html`: a `ProfilePage` about a `Person` with your title,
  employer, location, where you work (`hasOccupation` › `occupationLocation`), skills and profiles.
  The other public pages each have a short one (`Article` for How I work and System design, `WebPage` for the
  résumé) whose author or subject points to that `Person`, so search engines tie them together.
- `llms.txt`, written in the first person like the site, with no year counts so it doesn't go stale.
- `sitemap.xml`: a new public page goes in it (the checks fail otherwise).

The copy states facts, not availability: no "open to roles" lines in the copy, the structured data or `llms.txt`
(the checks fail on the phrases in `AVAILABILITY_PHRASES`). The site is found by what it states as fact: your title, Richmond Hill and the Greater Toronto Area, and the remote teams you lead. What helps most
happens off the site: Google Search Console and Bing Webmaster Tools with the sitemap submitted, and a LinkedIn
location and headline that match the site, since search engines and AI assistants weigh LinkedIn heavily.

The `google-site-verification` meta tag in `index.html` proves to Google Search Console that the site is yours. Leave
it in: without it Search Console stops showing the site's data (the checks fail if it's missing).

**Caching:** GitHub Pages lets browsers cache files for 10 minutes. When you change `styles.css` or a script in `assets/js/`,
bump the `?v=` date on all their links in every page so returning visitors don't get new HTML with old CSS. The checks
fail if the versions differ between pages.

## Visit statistics

Visits are counted with [GoatCounter](https://www.goatcounter.com/): anonymous and cookie-free, with a one-line notice
in each page's footer. The dashboard is at **https://shayanzafar.goatcounter.com** (sign-in required), and the unlisted
page **https://shayanzafar.github.io/admin/** links to it.

- **Page views:** the home page, How I work, System design, the résumé viewer and the 404 page. A missing page is recorded as `404: /the-path`; open it
  in the dashboard to see which site linked to it.
- **Clicks**, listed in the dashboard as events: `request-intro-call` (hero, contact panel, How I work, System design), `email`,
  `linkedin`, `github`, `resume-pdf` (the download on `/resume/`) and `site-repo`. Each link carries `data-goatcounter-click` (the event name)
  and `data-goatcounter-title`. To count a new link, add both, reusing an existing name and title where it fits.
- **Tagged links:** add `?ref=name` to any page address, e.g. `https://shayanzafar.github.io/?ref=acme`. Visits through
  it are listed under Referrers as "acme". Add `&campaign=name` as well to group links in the Campaigns panel. No
  dashboard setting is needed.
- **Your own visits:** open `/admin/` and use "Stop counting this browser" once per browser and device (GoatCounter's
  `#toggle-goatcounter` switch; using it again turns counting back on). On a fixed IP address you can instead add it
  under Settings → Tracking → Ignore IPs in the dashboard.
- **Never counted:** local previews and the résumé PDF build, because GoatCounter ignores `localhost` and `127.0.0.1`.
  The checks fail if `allow_local` is ever turned on.

## Preview locally

```bash
py -3 -m http.server 4173
```

Then open http://localhost:4173.

The snapshot of GitHub activity is written only at deploy time, so a local preview gets the GitHub cards from the API.
To test the page with a snapshot, save one as `assets/data/github.json` (git-ignored); `check-site.mjs` checks its shape.

## Checks and deployment

The **Site** workflow (`.github/workflows/site.yml`) runs on every push to `master`, on every pull request (steps 1
and 2 only) and daily at 7:47 Toronto time (EDT):

1. **Checks** (`scripts/check-site.mjs`): every local link, image and anchor resolves; one `<h1>` per page; no
   duplicate ids; images have alt text; every link to another site opens in a new tab with `rel="noopener"` and
   ends with `<span class="new-tab"> (opens in new tab)</span>` for screen readers (`github-activity.js` adds the same to the
   GitHub links it builds), while links within the site, `mailto:` and the PDF stay as they are; `?v=` asset versions match across pages; and the
   site's own rules: no phone number or postal code, no casual or placeholder wording, no availability wording (in pull request titles, descriptions and new commit messages too), no counts of pull requests, commits, lines of code, stars or agents, and "12 engineers" stated only once across the pages and `llms.txt`. Visit statistics: every
   public page loads GoatCounter once and shows the footer notice, click events are named consistently, and
   `/admin/` stays unlisted (no GoatCounter, `noindex`, and no page links to it). Search engines and AI assistants:
   each indexable page has its canonical address, structured data parses as JSON, `robots.txt` blocks nothing and
   names the sitemap, `sitemap.xml` lists exactly the indexable pages and the résumé PDF, and `llms.txt` has its
   heading, its summary and no broken links to the site. Site search: each page with
   content has the search in its header, loads `search.js` and is listed in its `SEARCH_PAGES`. GitHub snapshot: a page
   with GitHub activity loads `github-activity.js`, it and the workflow use the same path, and a snapshot, when there is one, has the fields it reads, a list for every
   `data-gh-commits` repo, and no phone number or postal code. Core flows: every flow in `docs/core-flows.md` names
   a unit, an integration and a UI test (`file` › exact test title) or marks the gap with `—`; each named test must
   exist under that title, and the number of gaps must equal `Gaps allowed:`, which only ever goes down. Unit tests
   use Node's built-in test runner (`node:test`) and UI tests use Playwright, run with `npx` in CI only, so neither
   adds anything to the served files. Not deployed: the workflow's Assemble site step leaves out `.git`, `.github`,
   `.claude`, `scripts`, `docs`, `tests`, `.gitignore` and `CLAUDE.md`. Instructions for Claude: `CLAUDE.md` stays
   within 600 words, and each `.claude/rules/` file lists the files it's for under `paths` (every glob must match a
   file in the repo), stays within 500 words, not counting that list, and isn't ignored by git; each `.claude/agents/` file has a `name` matching its file name and a `description`, stays within 500 words and isn't ignored by git. Then the unit
   tests (`tests/unit/`) and the integration tests (`tests/integration/`) run with `node --test`.
   Tests run: the workflow runs `node --test` and `tests/ui/run.sh` on every pull request, its build job needs both
   test jobs, `run.sh` pins an exact Playwright version, and the repo holds no npm package (`package.json`, lockfiles,
   `node_modules`).
2. **UI tests** (`tests/ui/`, a job of its own): `tests/ui/run.sh install --with-deps` fetches Playwright's Chromium,
   then `tests/ui/run.sh` runs every UI test against the site served by `python3 -m http.server`. Nothing outside the
   site is called: GitHub, GoatCounter and the linked sites are stand-ins. Playwright (Apache-2.0) comes through `npx`
   at the version pinned in `run.sh`; Dependabot doesn't see it, so bump it there by hand.
3. **GitHub snapshot:** fetches what the Projects section shows (the commits of each `data-gh-commits` repo and the
   repos of the `data-gh-repos` user, both read from `index.html`) with the workflow's own token, keeps only the
   fields `github-activity.js` uses and writes `assets/data/github.json`. The checks then run again with it in place. If a fetch
   or a check fails, the run shows a warning and the site deploys without the file, so browsers call the API instead.
4. **Résumé PDF:** rebuilt from the page's print layout with headless Chrome, then verified: the name, section
   headings, dates and "T-SQL" must survive in the text layer, there must be no phone number, and it warns if the
   PDF runs past 2 pages. `scripts/resume-svg.mjs` then turns each page into an SVG for `/resume/`, and stops the
   deploy if that page shows a different number of pages than the PDF has (add or remove a figure there).
5. **Deploy:** publishes to GitHub Pages only if the checks and all three levels of tests pass.

The daily run keeps the snapshot under a day old without a push. GitHub turns off scheduled runs in a repo that has
had no pushes for 60 days; turn them back on under **Actions → Site → Enable workflow**. Until then the page falls
back to the API.

External links are checked on every push and every Monday (not on the daily run). A broken one fails the run, and
GitHub emails you, but it doesn't block the deploy.

Run the checks before pushing (add `--external` to include external links), and the unit and integration tests
(they take a second, with no network):

```bash
node scripts/check-site.mjs
node --test
```

CI runs the UI tests. To run them yourself (bash, or Git Bash on Windows, with Node and Python 3), download
Playwright's Chromium once, then run them; any other arguments go to `playwright test`, such as `-g "404"` for one test:

```bash
tests/ui/run.sh install
tests/ui/run.sh
```

**Setup:** GitHub Pages is set to deploy from **GitHub Actions** (Settings → Pages → Build and deployment → Source), so
this workflow is the only way the site is published. If that setting ever reverts to a branch, the workflow skips
deploying and leaves a notice on the run.

The PDF committed in the repo is only used for local preview. To refresh it locally, print the page from Chrome
(**Save as PDF**, Letter, margins *Default*, headers and footers off) or run:

```bash
"/c/Program Files (x86)/Google/Chrome/Application/chrome.exe" --headless=new --no-pdf-header-footer --print-to-pdf=assets/Shayan_Zafar_Ahmad_Resume.pdf http://localhost:4173/
```

Then remake the SVG pages from it with `node scripts/resume-svg.mjs` (needs poppler-utils: `pdftocairo` and `pdfinfo`).

## Instructions for Claude

Claude Code reads this repo's Markdown in two ways. Its instructions load by themselves: `CLAUDE.md` with every
request, and each file in `.claude/rules/` only when Claude reads or edits a file its `paths` globs match.
Documentation (this README and `docs/`) is read when a task needs it. The skills in `.claude/skills/` are
procedures Claude follows when one is called for.

| Rules file | Loads when Claude touches |
| --- | --- |
| `.claude/rules/profile-content.md` (what the site may say about you: title, figures, privacy, wording; the agents check against it) | `index.html`, any page in a folder (`*/index.html`), `llms.txt`, `sitemap.xml` |
| `.claude/rules/resume-print.md` (the résumé PDF and its SVG pages) | `index.html`, `assets/css/styles.css`, `assets/js/main.js` (Chrome runs it when the PDF is made), `.github/workflows/site.yml`, `resume/index.html`, `scripts/resume-svg.mjs` |
| `.claude/rules/visit-statistics.md` (GoatCounter, `/admin/`) | any page (`**/*.html`) |

Long instructions get followed less carefully, so a rule that matters for one area goes in that area's rules file
(or a new one, with `paths`), not in `CLAUDE.md`. The checks keep both small: they fail when `CLAUDE.md` passes
600 words or a rules file passes 500, has no `paths`, or names a glob that matches no file. The two budgets are
`CLAUDE_MD_MAX_WORDS` and `RULE_MAX_WORDS` in `scripts/check-site.mjs`.

**Reviewers.** The agents in `.claude/agents/` each review one area and report findings (file, line, the problem
and a suggested fix) without editing: `profile-curator` checks the profile, the résumé and a LinkedIn draft you give
it for consistency and claims that are overstated or unbacked; `system-design-reviewer` checks the System design
write-ups and diagrams for logic gaps, mismatches and sensitive details; `discovery` checks titles, descriptions,
structured data, the sitemap, `llms.txt` and Lighthouse. Ask Claude for a site audit (or type `/site-audit`) to run
all three at once: it merges their findings, opens one pull request with the clear fixes and lists what's yours to
decide. Run it when content changes rather than on a schedule; reviewers always find something. Agents can draft
LinkedIn text but can't change your LinkedIn profile.

## Sharing on LinkedIn

LinkedIn caches link previews. After changing the title, description, or `og-image.png`, refresh the cache
with the [LinkedIn Post Inspector](https://www.linkedin.com/post-inspector/).
