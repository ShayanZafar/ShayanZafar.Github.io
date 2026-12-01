---
paths:
  - "index.html"
  - "assets/css/styles.css"
  - "assets/js/main.js"
  - "assets/js/github-activity.js"
  - ".github/workflows/site.yml"
  - "resume/index.html"
  - "scripts/resume-svg.mjs"
---

# The résumé PDF

- The print layout is the résumé: a change to `index.html`, the print styles or what `main.js` fills in
  (years of experience, the current year; Chrome runs it before printing) changes the PDF. It must
  keep the text the workflow looks for (name, section headings, dates, "T-SQL") and stay at 2 pages.
- Preview a change that touches the résumé in print preview too, besides the light, dark and phone-width
  previews in CLAUDE.md's definition of done.
- `/resume/` shows the PDF's pages as SVGs that `scripts/resume-svg.mjs` makes from the PDF; never edit them by
  hand. If the PDF's page count changes, add or remove a figure in `resume/index.html` (the script fails until then).
