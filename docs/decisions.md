# Decisions

Choices the owner made, or that took their default after 7 days without an answer, newest first, one line each: the date, the decision, why, and its issue. Decisions still waiting are GitHub issues labelled `decision`; debt is labelled `debt` (the `backlog` skill says how to file and close both). A decision that is a standing rule also goes into CLAUDE.md, or into the `.claude/rules/` file for its area. Never ask again about something recorded here.

Decisions made before Oct 12, 2026 are recorded inline in CLAUDE.md and `.claude/rules/` with their dates.

<!-- Format: - YYYY-MM-DD — <decision>. Why: <reason>. (#n) -->
- 2026-11-30 — The product repos are private, so Projects describes them by hand with descriptions only, with no links to the code or the apps (owner, 2026-11-30), and the live commit list follows this site's own public repo. Why: a private repo's links 404 for visitors and its commits can't be fetched by the deploy or the browser. (thread request, 2026-11-30)
- 2026-11-30 — The résumé is also shown at /resume/ as SVG pages made from the PDF with pdftocairo on each deploy, not redrawn from the HTML. Why: one source (the PDF) means the SVG can't drift from it; the trade-off is that SVG text is outlines, so the PDF stays the copy with selectable text. (thread request, 2026-11-30)
- 2026-11-30 — The site is open to every crawler, AI assistants included, with a sitemap, an llms.txt summary and Person structured data listing the Greater Toronto Area cities and remote work in Canada, the US and Europe; the cities appear once in the visible copy. Why: the owner wants to be found for engineering leadership roles in the GTA or remote, by search engines and chatbots; naming the cities more than once would read as keyword stuffing. (thread request, 2026-11-30)
- 2026-11-30 — On phones and tablets (below 832px) the section links get a second row in the header, and the name beside the logo stays hidden below 432px on pages with search (owner, 2026-11-30). Why: the home page is about 13,500px tall on a phone with no other way to jump to a section, and the name is the first heading right under the header. (thread request, 2026-11-30)
