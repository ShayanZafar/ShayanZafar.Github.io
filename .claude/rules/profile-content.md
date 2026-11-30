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

- Title stays **Senior Engineering Manager** (Senior Software Engineering Manager in long form). No other title.
- Describe scope exactly as the owner has stated it: team sizes, reporting lines, budget and strategy. Wording
  must never widen it.
- The peak team size is stated once, in the MitraTech highlights, and nowhere else.
- No vanity metrics: no counts of pull requests, commits, lines of code, stars or agents.
- Every figure or outcome must be one the owner has stated. Flag anything that can't be traced to them.

## Privacy

- The copy states facts, not availability: no "open to work", notice period or "next role" wording, and no
  stated wish to move.
- The owner may pass private notes (names to avoid, audience) in the prompt; use them, and never write them into
  the repo, a commit message or a pull request.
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
