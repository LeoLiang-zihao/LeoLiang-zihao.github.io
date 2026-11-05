# AGENTS.md: personal website

Zihao (Leo) Liang's academic site, read by PhD admissions committees and employers.
Live at https://leoliang-zihao.github.io. Astro static site; every push to `main` deploys via `.github/workflows/deploy.yml`.

## Style

- English only. Plain, accurate, no hype, no emojis. Minimal design: one column, no images unless the content needs one.
- Don't change the layout or CSS unless asked. Content changes go in the files below.

## Where content lives

| What | File | How to add |
|---|---|---|
| Home page bio and links | `src/pages/index.astro` | Edit the paragraphs |
| News (home page) | `src/data/news.yaml` | Add `{date: "YYYY-MM", text}` at the top; keep 3–6 items |
| Research, projects, experience | `src/data/research.yaml` | `title, org, when, section, summary, links` |
| Kaggle and other competitions | `src/data/competitions.yaml` | `name, year, result, status (done/ongoing), summary, links` |
| Talks and slide decks | `src/data/talks.yaml` + `public/files/talks/<name>.pdf` | Put the PDF in `public/files/talks/`, link it as `/files/talks/<name>.pdf` |
| Notes | `src/content/notes/<slug>.md` | Frontmatter: `title, date, summary, topic`; body headings start at `##`; KaTeX math with `$…$` |

Note topics are defined in `src/content.config.ts` (enum) and labelled in `src/lib/data.ts` (`topics`). To add a topic, change both.
All `links` are `{ label, url }`. Internal files start with `/`.

## Course slides

Use the version actually presented in the Duke course. For the MAPPO project that is the BIOSTAT 732 deck
(`public/files/talks/biostat732-mappo-overcooked.pdf`, from `alpha/courses/732/end Project/732_project.pdf`).
Don't post material from other courses' versions of the same project.

Before adding any deck: export to PDF; remove student IDs, phone numbers, and anything marked internal; credit co-presenters in `org` or `summary`.

## What must not go on the site

- **InterSpatial**: one line in `research.yaml` only, until the paper is public and Prof. Jichun Xie agrees. No manuscript text, figures, results, reviewer comments, meeting reports, or evaluation designs.
- **CASMI 2026 (Kaggle)**: until the competition ends (Dec 2026), only the task and that it's in progress. No methods, scores, code or findings. Competition data is CC BY-NC.
- **Employer material** (Boehringer Ingelheim): nothing beyond the CV description.
- Full translations of other people's papers; raw transcripts; competition data; MIMIC-IV row-level data.
- Phone number, home address, student IDs.
- Politics: economics notes only, in a neutral register. No partisan or ideological pieces.
- Kaggle claims: state only what the Kaggle profile shows (medal, upvotes). Credit notebooks a submission was forked from.

## Commands

```bash
npm install
npm run dev       # http://localhost:4321
npm run build     # output in dist/
```

Run `npm run build` before pushing; a broken build means the live site doesn't update.
