---
name: This site
summary: A personal portfolio and blog with a hand-written build that fails loudly and a leak scan that keeps the homelab pages free of topology.
year: 2026
type: Static site
tools:
  - TypeScript
  - Node.js
  - markdown-it
  - Shiki
  - Vitest
repo: https://github.com/Rue-Asha/Rue-Asha.github.io
verified: 2026-12-09
related:
  - /projects/homelab/
  - /projects/homelab/security/
---

## Problem

I want to publish by writing a file, committing it and pushing. Content is
files, there is no authoring interface and there won't be one, and a broken file
must never replace a working site with a partial one. The homelab pages added a
second need: they describe a real network, and nothing concrete about it may
reach the site.

## What it does

- Builds `content/` into static HTML, an Atom feed and a sitemap: Markdown posts
  and project pages with validated front matter, code highlighted at build time.
- Validates every file first and reports every fault with its file and field.
  On any fault it writes nothing. Three blocking checks follow: it builds, every
  content file produced a page, every internal link resolves.
- Nests project pages up to two levels, with a section nav, a contents rail and
  a Decisions index that lists decision records as cards.
- Shows a `verified` date in the rail of a project or sub-page, and warns
  without failing when it is older than 90 days.
- Renders `related:` lists on projects, sub-pages and posts, resolved against
  the built pages. An entry that doesn't resolve fails the build.
- Renders the homelab catalog from a committed snapshot, and styles prose tables
  so a wide one scrolls inside its container instead of widening the page.

## Stack

| Tool | Why |
| --- | --- |
| TypeScript on Node 22, run with tsx | The build is plain functions in `src/`, with no framework or bundler and no compile step. |
| markdown-it | Markdown to HTML, with table alignment rewritten to classes because inline style is blocked. |
| Shiki | Highlights code while building, so no page needs a script. |
| gray-matter and js-yaml | Read the front matter that the build validates. |
| Vitest | Unit tests with an 80 % line-coverage floor on `src/`. |
| GitHub Actions and Pages | Build, check and deploy `dist/` after a push to `main`. |

## Technically interesting

- **Validate, render, then write.** The build collects every fault from every
  file before it renders anything, renders in memory, and only then writes
  `dist/`. The build date is passed in rather than read from a clock, which is
  what makes the 90-day rules testable.
- **A strict content security policy shapes the markup.** With no inline style
  and no script allowed, tables get classes instead of `style` attributes and
  diagrams are images with their fonts embedded.
- **A leak scan keeps topology out.** The snapshot is synced from the public
  Homelab repo at a commit, and `npm test` builds the real content into a
  temporary directory and scans every HTML, XML and SVG file and every string in
  the snapshot for IP addresses, MAC addresses, vmids, internal hostnames,
  tailnet names and ports. It scans values, not keys, so a field added later is
  covered, and only two documented example ranges in one post are allowed.

## Testing and releases

`npm run proof` is the three blocking checks and then the unit suite;
`npm run proof:full` adds typecheck, lint and the format check, which is what CI
runs. There are no tags and no release step: a push to `main` is the release.

In CI the five checks run in `publish.yml` on a push to `main`, and the deploy
job only starts when they pass. `security.yml` calls the shared security
baseline on pull requests and pushes. There is no pull-request workflow for the
five checks yet and no git hook that runs them before a push, so a pull request
shows only the security baseline and the rest runs after the merge, before the
deploy. Every action is pinned to a commit SHA.

## Runs on

GitHub Pages, not the homelab. The publish workflow uploads `dist/` and deploys
it from a GitHub-hosted runner.

## Status

Live, with no versions to quote. What is missing:

- Pull-request CI, and a ruleset that would make it required. Both are left
  for a change of their own.
- Enforcement. A stale `verified` date or snapshot only prints a warning.
- Automation. I sync the snapshot by hand with `npm run sync:homelab` and
  review the diff; nothing opens a pull request when the Homelab repo changes.
