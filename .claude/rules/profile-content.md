---
paths:
  - "index.html"
  - "*/index.html"
  - "llms.txt"
  - "sitemap.xml"
---

# What the site may say about Shayan

The owner's standing rules for anything a visitor, recruiter, search engine or AI assistant can read: the pages,
the résumé PDF (the print layout of `index.html`), structured data, `llms.txt`, and the LinkedIn text drafted
for the owner to paste in. The agents in `.claude/agents/` check against this file.

## Facts and claims

- Title stays **Senior Engineering Manager** (Senior Software Engineering Manager in long form). No other title,
  and no "Director" anywhere as a title. Director-level searches are reached through leadership keywords only
  (engineering strategy, budget ownership, hiring, distributed teams, delivery).
- Shayan has owned a budget and set engineering strategy, but has **not managed managers**: never say or imply it
  (no "managed managers", "leader of leaders", "managed team leads" as reports, "org of N teams under me").
- **12 engineers** is the peak team size. Mention it once, in the MitraTech highlights, and nowhere else.
- No vanity metrics: no counts of pull requests, commits, lines of code, stars or agents.
- Every figure or outcome must be one the owner has stated. Flag anything that can't be traced to them.

## Privacy and confidentiality

- The job search is **confidential**: nothing public says or hints at a job search (no "open to work",
  availability, notice period or "next role" wording). Target locations (the GTA and remote in Canada, the US and
  Europe) shape keywords and structured data, never a stated wish to move.
- No client names, internal system or project codenames, hostnames, endpoints, keys, or customer data. Public
  product names already on the page are fine. When unsure whether a name is internal, flag it; don't publish it.
- The product repos are private: describe what they do and how they're built, with no links to code or apps.
- No phone number or postal code (also enforced by `scripts/check-site.mjs`).

## Writing

- Plain and specific. No AI-sounding phrasing ("leverage", "spearhead", "passionate", "cutting-edge", "seamless",
  "delve", rule-of-three lists for rhythm, em-dash chains). Say what was done and what changed.
- Don't repeat a fact or phrasing across sections of the same page; say it once where it fits best.
- Links to other sites open in a new tab; links within the site don't (enforced by the checks).

## How changes ship

- Only one open pull request at a time in this repo. Check before opening one.
- Agents report findings with file, line and a suggested fix; the owner decides. They don't rewrite pages.
