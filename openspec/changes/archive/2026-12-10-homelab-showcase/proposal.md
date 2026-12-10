## Why

Recruiters and engineers who land on the site can't see what the homelab actually is today: the only homelab page is a single long text frozen at 2026-10-04 that contradicts the current setup (no CD, GitHub-hosted runner, two services). The apps the homelab runs have no pages at all, and nothing stops the content from going stale again.

## What Changes

- **Build:** project pages may carry nested sub-pages (`/projects/<slug>/<sub>/` and one level deeper) with their own validated frontmatter (`title`, `summary`, `order`, `verified`, `related`, `layout`, and for ADR pages `status`, `date`, `supersededBy`); a section nav on every page of a project with sub-pages; a Decisions index that lists its ADR children as cards; a `verified` date shown in the rail with a non-fatal 90-day staleness warning in `build` and `check`; `related:` lists on projects, sub-pages and posts resolved against built pages; a contents rail on sub-pages with more than one section (reusing the post's); styled prose tables that scroll inside their container and align columns without inline styles.
- **Data:** `npm run sync:homelab` writes a committed snapshot `data/homelab.json` of the public Homelab repo (source SHA, sync date, one row per guest); the build validates and renders it as the service catalog and warns when it is older than 90 days; a leak scan in `npm test` fails on any IP, vmid, MAC, internal hostname, tailnet name or port in the snapshot or the built site.
- **Homelab content (English, abstracted topology):** the old homelab page body is replaced entirely by a hub (pitch, dated results, C4 container diagram, stack table, evidence) with sub-pages Architecture, Delivery, Security, Decisions (≥9 ADR pages) and Catalog; metrics measured once from the GitHub API with date and method.
- **Project pages:** five app pages (Life-Manager, Rues-Arcade, Rues-Cooking-Hub, Creative-Archive, Notes-Archive) on one template, the "This site" page rewritten on it, and `related:` frontmatter on the Tailscale and AI-workflow posts (post text untouched).
- **Harness:** `## Harness` in AGENTS.md (proof, proof-full, run, ship: pr, release: none), a verbose unit-test reporter and a localhost preview script for `dist/`.

## Non-Goals

- New posts or build-log entries — Rue writes posts themselves; we only add `related:` to existing ones.
- Dark mode, Mermaid, raw HTML in Markdown, client-side JS — the site's CSP and single theme stay.
- Live fetching at build time, or Homelab CI opening sync PRs — snapshot + manual sync is the chosen model (Split off).
- Any change to Homelab-Managment, the app repos, rulesets or the `ci` repo.
- A Design-System page — the repo is private.
- Concrete topology: no IPs, vmids, hostnames, tailnet names, ports anywhere on the site.
- Tags/series/search for posts; nested pages for posts.
- Reusing or migrating the old homelab page text.

## Done criteria

- [ ] `npm run check`, `npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check` are green.
- [ ] All homelab sub-pages, ≥9 ADR pages, the catalog and six project pages build and pass the link check.
- [ ] The leak scan finds no IP, vmid, hostname or tailnet name in `dist/`.
- [ ] Rue has looked at the pages on localhost (375 / 768 / 1280) and approved the look and the content.

## Appetite

3–4 sessions; the ADR list is the cut lever if content volume exceeds it.

## Capabilities

### New Capabilities

- `harness`: the declared proof / proof-full / run commands, verbose test output and the localhost preview server (S22).
- `site-build`: nested project sub-pages, sub-page frontmatter, section nav, Decisions index, `verified` with staleness warnings, `related` lists, prose tables (S1–S7), and the sub-page contents rail (Gate 1 addition A4).
- `homelab-snapshot`: the sync script, the committed snapshot, its validation and staleness warning in the build, and the topology leak scan (S8–S10).
- `homelab-showcase-content`: the homelab hub, Architecture, Delivery, Security, Decisions/ADRs, Catalog, the measured metrics and the replacement of the old page (S11–S17, S21).
- `project-pages`: the five app pages, the rewritten "This site" page, `related:` on the two posts and the projects ordering (S18–S21).

### Modified Capabilities

(none — `openspec/specs/` is empty)

## Impact

- Code: `src/content-source.ts`, `src/types.ts`, `src/errors.ts`, `src/project-catalog.ts`, `src/post-catalog.ts`, `src/content-transforms.ts`, `src/site-builder.ts`, `src/check-runner.ts`, `src/markup-renderer.ts`, `src/page-renderer/shell.ts`, `src/page-renderer/pages.ts`, `src/assets/styles/site.css`, `bin/build.ts`, `bin/check.ts`; new `src/subpage-catalog.ts`, `src/related.ts`, `src/homelab-snapshot.ts`, `src/homelab-sync.ts`, `src/leak-scan.ts`, `src/preview-server.ts`, `src/page-renderer/sections.ts`, `scripts/sync-homelab.ts`, `bin/preview.ts`.
- Data: new committed `data/homelab.json`.
- Content: `content/projects/homelab/**` (replaced), five new `content/projects/<app>/`, `content/projects/rue-asha-github-io/index.md`, frontmatter of two posts.
- Tests: new `tests/u6/**`; `tests/u5/integration.test.ts` and `tests/u5/stylesheet.test.ts` adjusted; coverage floor 80 % on `src/**` stays.
- Tooling: `package.json` scripts (`test` verbose, `proof`, `proof:full`, `preview`, `sync:homelab`), `tsconfig.json` include `scripts/**`, `.prettierignore` (`openspec/`, `graphify-out/`, `tests/u6/fixtures/`), `AGENTS.md` `## Harness`.
- No new runtime dependency; no network at build time; the sync reads a local checkout or the public GitHub API (read-only).
