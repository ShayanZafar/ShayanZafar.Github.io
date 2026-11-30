---
name: site-audit
description: Run the site's three reviewers (profile-curator, system-design-reviewer, discovery) in parallel and merge their findings into one prioritized list. Use when asked for a site audit or review of the site's content, after a large content change, or before updating LinkedIn.
---

# Site audit

1. Make sure the working tree is the latest `master` (or the branch being reviewed) and that
   `node scripts/check-site.mjs` passes; a failing check is the first finding.
2. Launch the three agents in `.claude/agents/` in one message so they run in parallel: `profile-curator`,
   `system-design-reviewer` and `discovery`. Pass a LinkedIn draft to profile-curator only if the owner gave one. If the owner keeps private notes outside
   the repo (names to avoid, audience), pass them to profile-curator and discovery in the prompt; never commit them.
3. Merge their reports into one table, most important first: high (a rule in `.claude/rules/profile-content.md`
   broken, something sensitive, or a false impression), then medium, then low. Drop duplicates and settle
   conflicts between agents yourself, saying which way and why.
4. Split the list in two:
   - **Clear fixes**: low-risk, factual or mechanical, and inside the owner's rules. Make them on one branch, run
     the checks, and open one pull request (only if no other pull request is open).
   - **Owner to decide**: anything that changes a claim, a figure, the title, positioning, or needs knowledge only
     the owner has. Give each a recommendation and the main argument against it.
5. Report the table and the pull request link. Don't file issues unless asked; the `backlog` skill does that.

Run it when content changes, not on a schedule: reviewers always find something, and churn has a cost.
