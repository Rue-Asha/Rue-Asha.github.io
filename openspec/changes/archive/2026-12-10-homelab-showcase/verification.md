verified-at: d6318fe

# Verification: homelab-showcase

Round 5 (final re-check after the second extra fix commit, past the usual round cap with Rue's approval), re-verified from scratch on the committed tip `d6318fe` (fixer commit d6318fe on top of the round-4 stamp `3f02c78`; the commit between them, 820c8a8, only touches the change dir). The previous table was not reused: the scenario list was derived from the five delta specs and each name looked up in this run's output.

## Layer 1: `npm run proof:full`

Green, exit 0, run once on the committed tip. Test Files  39 passed (39); Tests  439 passed (439) (round 4: 441; the fixer folded two sibling tests of `tests/u6/leak-scan.test.ts` into the scenario-named test, see Layer 2). No `.skip`, `.only` or `.todo` in `tests/`, `src/`, `bin/` or `scripts/`; the log holds no skipped test. The untracked `graphify-out/` did not turn the run red. `git status --short data/` is clean after the run (no test wrote into the real `data/homelab.json`).

```
 src/page-renderer |    98.5 |    94.15 |     100 |   99.45 |                   
  pages.ts         |   97.22 |    94.62 |     100 |      99 | 210               
  sections.ts      |     100 |    94.82 |     100 |     100 | 185,190,278       
  shell.ts         |     100 |       90 |     100 |     100 | 101,417           
-------------------|---------|----------|---------|---------|-------------------

=============================== Coverage summary ===============================
Statements   : 96.64% ( 1410/1459 )
Branches     : 91.37% ( 953/1043 )
Functions    : 99.34% ( 303/305 )
Lines        : 97.38% ( 1303/1338 )
================================================================================
npm notice run rue-asha-github-io@1.0.0 typecheck
npm notice run tsc --noEmit
npm notice run rue-asha-github-io@1.0.0 lint
npm notice run eslint .
npm notice run rue-asha-github-io@1.0.0 format:check
npm notice run prettier --check .
Checking formatting...
All matched files use Prettier code style!
```

## Layer 2: spec coverage

119 scenarios in five delta specs: 107 verified, 12 manual, 0 gaps. No scenario title appears twice across the specs; every scenario has a proof line (`unit` or `manual (<reason>)`; no `e2e`, this repo has no browser tier). Each of the 107 `unit` scenarios has a test named exactly `Scenario: <title>` in `tests/u6/` that appears as passed in the proof:full output, from the file shown. The log holds 109 `Scenario:` tests: the 107 above plus two extra tests named for manual scenarios ("Post bodies are untouched", "Wide table at 375 px scrolls inside its container"), which pass and are not counted as their proof. No `Scenario:` test exists without a scenario, and no passed `Scenario:` name appears twice.

Changes since the round-4 stamp `3f02c78`: no scenario was added, removed, renamed or downgraded (the manual set is the same 12). The delta spec of "Leak scan does not flag commit SHAs" gained one AND clause (`deadbeef-01`, `defaced-01` and `c0ffee00-01`, hostnames with a hex first label and a hyphen, are still flagged); `src/leak-scan.ts` changed one lookahead (`\b(?![0-9a-f]{7,}\b)` to `\b(?![0-9a-f]{7,}(?![a-z0-9-]))`) and its comment; `tests/u6/leak-scan.test.ts` is +20 -8 (23 `it` blocks became 21); `design.md` was reworded.

Nothing was weakened. `git diff 3f02c78 HEAD -- tests/u6/leak-scan.test.ts` shows the two removed tests were folded into the test named `Scenario: Leak scan does not flag commit SHAs`, which now carries every clause of the scenario, so the lookup evidence pins the THEN and both AND clauses:
- "flags no 7 or 40 character hex string, whatever its first and last characters": the body moved verbatim (2000 seeded strings at 7 and at 40 characters, the guard that the generator produces more than 20 strings of the risky shape, `hits` equal to `[]` per length). Every assertion survives.
- "still flags a hostname, also beside a SHA": the five-host loop (`runner01`, `k3s01`, `pve2-01`, `pihole01`, `a01`) moved verbatim; `"runner01 was at b1c2e07"` is now the `${host} was at b1c2e07` loop, identical for `runner01` and extended to the other three hosts. The one changed input is `"pve2-01@a000000000000000000000e01"` (a 25-character hex token), now `${host}@${full}` with the 40-character SHA; same shape (a hex token of seven or more characters ending `e01` after `@`), and the old literal run against the new regex still reports only `pve2-01`. No assertion was lost.
- Added on top: each host also before a SHA (`Rue-Asha/Homelab-Managment@b1c2e07 ${host}`), the new AND clause (`deadbeef-01`, `defaced-01`, `c0ffee00-01`, `decade-01`) and `abcdef0-pve01`.

| Capability | verified | manual | gap |
|---|---|---|---|
| harness | 10 | 0 | 0 |
| site-build | 53 | 2 | 0 |
| homelab-snapshot | 23 | 0 | 0 |
| homelab-showcase-content | 16 | 7 | 0 |
| project-pages | 5 | 3 | 0 |

| Scenario | proof | Evidence |
|---|---|---|
| **harness** | | |
| Harness section names the five keys | unit | `tests/u6/harness.test.ts` › "Scenario: Harness section names the five keys" ✓ |
| Proof scripts chain check, tests and the CI checks | unit | `tests/u6/harness.test.ts` › "Scenario: Proof scripts chain check, tests and the CI checks" ✓ |
| Unit suite prints every passed test name | unit | `tests/u6/harness.test.ts` › "Scenario: Unit suite prints every passed test name" ✓ |
| Planning and graph files are outside the formatter | unit | `tests/u6/harness.test.ts` › "Scenario: Planning and graph files are outside the formatter" ✓ |
| Preview serves a built page | unit | `tests/u6/harness.test.ts` › "Scenario: Preview serves a built page" ✓ |
| Preview redirects a directory path to its trailing slash | unit | `tests/u6/harness.test.ts` › "Scenario: Preview redirects a directory path to its trailing slash" ✓ |
| Preview serves co-located assets with their type | unit | `tests/u6/harness.test.ts` › "Scenario: Preview serves co-located assets with their type" ✓ |
| Preview answers a missing path with the 404 page | unit | `tests/u6/harness.test.ts` › "Scenario: Preview answers a missing path with the 404 page" ✓ |
| Preview answers an unparseable request target with 400 and keeps serving | unit | `tests/u6/harness.test.ts` › "Scenario: Preview answers an unparseable request target with 400 and keeps serving" ✓ |
| Preview listens on localhost at PORT | unit | `tests/u6/harness.test.ts` › "Scenario: Preview listens on localhost at PORT" ✓ |
| **homelab-showcase-content** | | |
| Hub opens with a pitch and dated results | unit | `tests/u6/content-hub.test.ts` › "Scenario: Hub opens with a pitch and dated results" ✓ |
| Hub shows the container diagram and stack table | unit | `tests/u6/content-hub.test.ts` › "Scenario: Hub shows the container diagram and stack table" ✓ |
| Hub links every sub-page and the evidence | unit | `tests/u6/content-hub.test.ts` › "Scenario: Hub links every sub-page and the evidence" ✓ |
| Hub facts match the repos | manual (facts live in other repositories at a moving ref; checked by the reviewer and Rue) | Gate 2 checklist step 1 |
| Architecture page carries the arc42-lite sections | unit | `tests/u6/content-hub.test.ts` › "Scenario: Architecture page carries the arc42-lite sections" ✓ |
| Architecture facts match the repos | manual (facts live in another repository at a moving ref) | Gate 2 checklist step 2 |
| Delivery page carries its sections and flow diagram | unit | `tests/u6/content-delivery-security.test.ts` › "Scenario: Delivery page carries its sections and flow diagram" ✓ |
| Delivery facts match the repos | manual (facts live in other repositories at a moving ref) | Gate 2 checklist step 3 |
| Security page carries its sections | unit | `tests/u6/content-delivery-security.test.ts` › "Scenario: Security page carries its sections" ✓ |
| Security facts match the repos | manual (facts live in other repositories and GitHub settings) | Gate 2 checklist step 4 |
| Nine ADR pages exist with MADR-lite sections | unit | `tests/u6/content-decisions.test.ts` › "Scenario: Nine ADR pages exist with MADR-lite sections" ✓ |
| Tailscale HTTPS ADR records the revert | unit | `tests/u6/content-decisions.test.ts` › "Scenario: Tailscale HTTPS ADR records the revert" ✓ |
| ADR facts match the repos | manual (facts live in other repositories at a moving ref) | Gate 2 checklist step 5 |
| Catalog table renders the snapshot | unit | `tests/u6/sections.test.ts` › "Scenario: Catalog table renders the snapshot" ✓ |
| App catalog rows link to their project pages | unit | `tests/u6/sections.test.ts` › "Scenario: App catalog rows link to their project pages" ✓ |
| Real catalog lists every guest with app links | unit | `tests/u6/content-projects.test.ts` › "Scenario: Real catalog lists every guest with app links" ✓ |
| Every metric names its date and method | unit | `tests/u6/content-delivery-security.test.ts` › "Scenario: Every metric names its date and method" ✓ |
| Metric values match a re-measurement | manual (needs live GitHub API data; recomputed by the reviewer) | Gate 2 checklist step 6 |
| No sentence of the old page remains | unit | `tests/u6/content-hub.test.ts` › "Scenario: No sentence of the old page remains" ✓ |
| Homelab is the featured project on Home | unit | `tests/u6/content-hub.test.ts` › "Scenario: Homelab is the featured project on Home" ✓ |
| C4 diagrams carry the reference SVG's structure | unit | `tests/u6/content-hub.test.ts` › "Scenario: C4 diagrams carry the reference SVG's structure" ✓ |
| Delivery flow diagram carries the reference SVG's structure | unit | `tests/u6/content-delivery-security.test.ts` › "Scenario: Delivery flow diagram carries the reference SVG's structure" ✓ |
| Homelab pages judged at three widths | manual (visual judgement by Rue at Gate 2) | Gate 2 checklist step 7 |
| **homelab-snapshot** | | |
| Sync writes the snapshot from a local checkout ref | unit | `tests/u6/homelab-sync.test.ts` › "Scenario: Sync writes the snapshot from a local checkout ref" ✓ |
| Sync dates the snapshot with the Berlin day | unit | `tests/u6/homelab-sync.test.ts` › "Scenario: Sync dates the snapshot with the Berlin day" ✓ |
| Sync defaults to origin/main of the local checkout | unit | `tests/u6/homelab-sync.test.ts` › "Scenario: Sync defaults to origin/main of the local checkout" ✓ |
| Sync writes to the --out file, else to data/homelab.json | unit | `tests/u6/homelab-sync.test.ts` › "Scenario: Sync writes to the --out file, else to data/homelab.json" ✓ |
| Sync reads Homelab through the GitHub API | unit | `tests/u6/homelab-sync.test.ts` › "Scenario: Sync reads Homelab through the GitHub API" ✓ |
| Unknown guest fails the sync | unit | `tests/u6/homelab-sync.test.ts` › "Scenario: Unknown guest fails the sync" ✓ |
| Unknown guest in vm_hosts fails the sync | unit | `tests/u6/homelab-sync.test.ts` › "Scenario: Unknown guest in vm_hosts fails the sync" ✓ |
| App without a version pin fails the sync | unit | `tests/u6/homelab-sync.test.ts` › "Scenario: App without a version pin fails the sync" ✓ |
| Unreachable Homelab fails the sync | unit | `tests/u6/homelab-sync.test.ts` › "Scenario: Unreachable Homelab fails the sync" ✓ |
| Leak scan flags each topology pattern | unit | `tests/u6/leak-scan.test.ts` › "Scenario: Leak scan flags each topology pattern" ✓ |
| Leak scan flags other spellings of vmid, hostname and port | unit | `tests/u6/leak-scan.test.ts` › "Scenario: Leak scan flags other spellings of vmid, hostname and port" ✓ |
| Leak scan reads the text of a built page | unit | `tests/u6/leak-scan.test.ts` › "Scenario: Leak scan reads the text of a built page" ✓ |
| Leak scan ignores versions, dates and fonts | unit | `tests/u6/leak-scan.test.ts` › "Scenario: Leak scan ignores versions, dates and fonts" ✓ |
| Leak scan does not flag commit SHAs | unit | `tests/u6/leak-scan.test.ts` › "Scenario: Leak scan does not flag commit SHAs" ✓ |
| Leak scan covers snapshot values it doesn't know | unit | `tests/u6/leak-scan.test.ts` › "Scenario: Leak scan covers snapshot values it doesn't know" ✓ |
| Tailscale post examples are allowed only on that post | unit | `tests/u6/leak-scan.test.ts` › "Scenario: Tailscale post examples are allowed only on that post" ✓ |
| Committed snapshot has no topology | unit | `tests/u6/snapshot-committed.test.ts` › "Scenario: Committed snapshot has no topology" ✓ |
| Built site has no topology | unit | `tests/u6/site-leaks.test.ts` › "Scenario: Built site has no topology" ✓ |
| Malformed snapshot fails the build | unit | `tests/u6/homelab-snapshot.test.ts` › "Scenario: Malformed snapshot fails the build" ✓ |
| Snapshot that is not JSON fails the build | unit | `tests/u6/homelab-snapshot.test.ts` › "Scenario: Snapshot that is not JSON fails the build" ✓ |
| Future sync date fails the build | unit | `tests/u6/homelab-snapshot.test.ts` › "Scenario: Future sync date fails the build" ✓ |
| Stale snapshot warns without failing | unit | `tests/u6/homelab-snapshot.test.ts` › "Scenario: Stale snapshot warns without failing" ✓ |
| Missing snapshot fails only with a catalog page | unit | `tests/u6/homelab-snapshot.test.ts` › "Scenario: Missing snapshot fails only with a catalog page" ✓ |
| **project-pages** | | |
| Five app pages carry the template headings | unit | `tests/u6/content-projects.test.ts` › "Scenario: Five app pages carry the template headings" ✓ |
| Runs on links the homelab and the catalog row | unit | `tests/u6/content-projects.test.ts` › "Scenario: Runs on links the homelab and the catalog row" ✓ |
| App page facts match the app repo | manual (facts live in other repositories at a moving ref) | Gate 2 checklist step 8 |
| This site page carries the template and the build extension | unit | `tests/u6/content-projects.test.ts` › "Scenario: This site page carries the template and the build extension" ✓ |
| Posts link their related homelab pages | unit | `tests/u6/content-projects.test.ts` › "Scenario: Posts link their related homelab pages" ✓ |
| Post bodies are untouched | manual (diff review by the reviewer; the base content lives in git history, not in the test tree) | Gate 2 checklist step 9; also `tests/u6/content-projects.test.ts` › "Scenario: Post bodies are untouched" ✓ (extra, not the proof) |
| Projects index orders the seven projects | unit | `tests/u6/content-projects.test.ts` › "Scenario: Projects index orders the seven projects" ✓ |
| Project pages judged at three widths | manual (visual judgement by Rue at Gate 2) | Gate 2 checklist step 10 |
| **site-build** | | |
| Sub-page builds beside its project | unit | `tests/u6/nested-pages.test.ts` › "Scenario: Sub-page builds beside its project" ✓ |
| Second-level sub-page builds | unit | `tests/u6/nested-pages.test.ts` › "Scenario: Second-level sub-page builds" ✓ |
| Assets are copied beside the page that owns them | unit | `tests/u6/nested-pages.test.ts` › "Scenario: Assets are copied beside the page that owns them" ✓ |
| Directory without index.md stays the parent's assets | unit | `tests/u6/nested-pages.test.ts` › "Scenario: Directory without index.md stays the parent's assets" ✓ |
| Depth three below a project fails the build | unit | `tests/u6/nested-pages.test.ts` › "Scenario: Depth three below a project fails the build" ✓ |
| Sub-page without a parent page fails the build | unit | `tests/u6/frontmatter.test.ts` › "Scenario: Sub-page without a parent page fails the build" ✓ |
| Non-kebab sub-page segment fails the build | unit | `tests/u6/nested-pages.test.ts` › "Scenario: Non-kebab sub-page segment fails the build" ✓ |
| Asset colliding with a page path fails the build | unit | `tests/u6/nested-pages.test.ts` › "Scenario: Asset colliding with a page path fails the build" ✓ |
| Post directories stay flat | unit | `tests/u6/nested-pages.test.ts` › "Scenario: Post directories stay flat" ✓ |
| Sub-pages stay out of listings and the feed | unit | `tests/u6/nested-pages.test.ts` › "Scenario: Sub-pages stay out of listings and the feed" ✓ |
| Sub-page without title or summary fails the build | unit | `tests/u6/frontmatter.test.ts` › "Scenario: Sub-page without title or summary fails the build" ✓ |
| Non-integer order fails the build | unit | `tests/u6/frontmatter.test.ts` › "Scenario: Non-integer order fails the build" ✓ |
| Siblings sort by order then slug | unit | `tests/u6/frontmatter.test.ts` › "Scenario: Siblings sort by order then slug" ✓ |
| Unknown sub-page keys are ignored | unit | `tests/u6/frontmatter.test.ts` › "Scenario: Unknown sub-page keys are ignored" ✓ |
| Unknown layout fails the build | unit | `tests/u6/frontmatter.test.ts` › "Scenario: Unknown layout fails the build" ✓ |
| ADR status must be accepted or superseded | unit | `tests/u6/frontmatter.test.ts` › "Scenario: ADR status must be accepted or superseded" ✓ |
| ADR date must be a strict calendar date | unit | `tests/u6/frontmatter.test.ts` › "Scenario: ADR date must be a strict calendar date" ✓ |
| Superseded ADR without supersededBy fails the build | unit | `tests/u6/frontmatter.test.ts` › "Scenario: Superseded ADR without supersededBy fails the build" ✓ |
| supersededBy naming no sibling ADR fails the build | unit | `tests/u6/frontmatter.test.ts` › "Scenario: supersededBy naming no sibling ADR fails the build" ✓ |
| Section nav lists Overview then children in order | unit | `tests/u6/sections.test.ts` › "Scenario: Section nav lists Overview then children in order" ✓ |
| Current page is marked in the section nav | unit | `tests/u6/sections.test.ts` › "Scenario: Current page is marked in the section nav" ✓ |
| ADR page marks Decisions as current | unit | `tests/u6/sections.test.ts` › "Scenario: ADR page marks Decisions as current" ✓ |
| Project with one sub-page still shows the nav | unit | `tests/u6/sections.test.ts` › "Scenario: Project with one sub-page still shows the nav" ✓ |
| Project without sub-pages renders as before | unit | `tests/u6/sections.test.ts` › "Scenario: Project without sub-pages renders as before" ✓ |
| Section nav scrolls instead of wrapping | unit | `tests/u6/stylesheet.test.ts` › "Scenario: Section nav scrolls instead of wrapping" ✓ |
| Decisions index lists ADR children as cards | unit | `tests/u6/sections.test.ts` › "Scenario: Decisions index lists ADR children as cards" ✓ |
| ADR cards order by order then date | unit | `tests/u6/sections.test.ts` › "Scenario: ADR cards order by order then date" ✓ |
| Superseded ADR is labelled and links to its successor | unit | `tests/u6/sections.test.ts` › "Scenario: Superseded ADR is labelled and links to its successor" ✓ |
| Decisions page without ADR children fails the build | unit | `tests/u6/frontmatter.test.ts` › "Scenario: Decisions page without ADR children fails the build" ✓ |
| Verified date shows in the rail | unit | `tests/u6/sections.test.ts` › "Scenario: Verified date shows in the rail" ✓ |
| Stale verified date warns without failing | unit | `tests/u6/verified.test.ts` › "Scenario: Stale verified date warns without failing" ✓ |
| Verified exactly 90 days old does not warn | unit | `tests/u6/verified.test.ts` › "Scenario: Verified exactly 90 days old does not warn" ✓ |
| Check reports the same warnings and passes | unit | `tests/u6/verified.test.ts` › "Scenario: Check reports the same warnings and passes" ✓ |
| Malformed verified date fails the build | unit | `tests/u6/verified.test.ts` › "Scenario: Malformed verified date fails the build" ✓ |
| Future verified date fails the build | unit | `tests/u6/verified.test.ts` › "Scenario: Future verified date fails the build" ✓ |
| Build date is the Europe/Berlin day | unit | `tests/u6/verified.test.ts` › "Scenario: Build date is the Europe/Berlin day" ✓ |
| Verified on the Berlin day is not a future date | unit | `tests/u6/verified.test.ts` › "Scenario: Verified on the Berlin day is not a future date" ✓ |
| Absent verified shows no badge and no warning | unit | `tests/u6/sections.test.ts` › "Scenario: Absent verified shows no badge and no warning" ✓ |
| Related list shows each target's title | unit | `tests/u6/sections.test.ts` › "Scenario: Related list shows each target's title" ✓ |
| Post renders its related list | unit | `tests/u6/sections.test.ts` › "Scenario: Post renders its related list" ✓ |
| Unresolved related path fails the build | unit | `tests/u6/related.test.ts` › "Scenario: Unresolved related path fails the build" ✓ |
| External related URL fails the build | unit | `tests/u6/related.test.ts` › "Scenario: External related URL fails the build" ✓ |
| Duplicate related entry fails the build | unit | `tests/u6/related.test.ts` › "Scenario: Duplicate related entry fails the build" ✓ |
| Self-referencing related entry fails the build | unit | `tests/u6/related.test.ts` › "Scenario: Self-referencing related entry fails the build" ✓ |
| Related entry naming a page that failed its own checks adds no second error | unit | `tests/u6/related.test.ts` › "Scenario: Related entry naming a page that failed its own checks adds no second error" ✓ |
| Sub-page with several sections shows a contents rail | unit | `tests/u6/sections.test.ts` › "Scenario: Sub-page with several sections shows a contents rail" ✓ |
| Sub-page with one section shows no contents rail | unit | `tests/u6/sections.test.ts` › "Scenario: Sub-page with one section shows no contents rail" ✓ |
| Post contents rail is unchanged | unit | `tests/u6/sections.test.ts` › "Scenario: Post contents rail is unchanged" ✓ |
| Prose table is wrapped in a scroll container | unit | `tests/u6/tables.test.ts` › "Scenario: Prose table is wrapped in a scroll container" ✓ |
| Prose table scroll container is keyboard-reachable and named | unit | `tests/u6/tables.test.ts` › "Scenario: Prose table scroll container is keyboard-reachable and named" ✓ |
| Numeric columns right-align without inline styles | unit | `tests/u6/tables.test.ts` › "Scenario: Numeric columns right-align without inline styles" ✓ |
| Table container, header and numeric cells are styled | unit | `tests/u6/stylesheet.test.ts` › "Scenario: Table container, header and numeric cells are styled" ✓ |
| Wide table at 375 px scrolls inside its container | manual (no browser test tier in this repo; the UI unit measures it with Playwright at 375 px and Rue judges the screenshots at Gate 2) | Gate 2 checklist step 11; also `tests/u6/stylesheet.test.ts` › "Scenario: Wide table at 375 px scrolls inside its container" ✓ (extra, not the proof) |
| New UI pieces judged at three widths | manual (visual judgement by Rue at Gate 2) | Gate 2 checklist step 12 |
| New rules use only existing tokens | unit | `tests/u6/stylesheet.test.ts` › "Scenario: New rules use only existing tokens" ✓ |

## Manual checklist for Gate 2

Start: `npm run build && npm run preview`, then http://localhost:4173. Each step is a spot-check of under a minute; the full comparison of facts against the repos is the Layer 3 reviewer's.

1. Hub facts: open `/projects/homelab/`, pick three claims or numbers and compare each with `openspec/changes/homelab-showcase/metrics.md` or the repo at `origin/main`.
2. Architecture facts: open `/projects/homelab/architecture/`, pick three roles or tools it names and find each in Homelab-Managment at `origin/main`; confirm the page and its diagrams show no IP address, ID or host name.
3. Delivery facts: open `/projects/homelab/delivery/`, compare the before/after PR-check figures (15.4 min to 7.5 min) with `metrics.md` block 3 and one named workflow with `Rue-Asha/ci`; confirm the 400 s target is stated as an e2e-step median (281 s now, 447 s is the whole check job).
4. Security facts: open `/projects/homelab/security/`, pick two controls and confirm each with `gh api repos/Rue-Asha/<repo>/rulesets` or the workflow file; confirm no secret location is more specific than its role, and that the `--no-verify` block is told as added and removed on 2026-10-04, not as live.
5. ADR facts: open `/projects/homelab/decisions/` and two ADR pages (for example `lxc-per-app`, `tailscale-https`); follow every evidence link and confirm it is a public GitHub URL that loads while logged out.
6. Metric values: re-run one command from `metrics.md` (block 1, the deploy-run count for `deploy.yml`) and compare with the hub (84 runs, 71 success).
7. Homelab pages at three widths: in browser dev tools at 375, 768 and 1280 px open the hub, the architecture, delivery, security, decisions and catalog pages and two ADR pages; diagrams legible, on-palette, no horizontal page scroll.
8. App page facts: open two of `/projects/{creative-archive,life-manager,notes-archive,rues-arcade,rues-cooking-hub}/` and compare stack, tests and release path with that repo's README and workflows at `origin/main`.
9. Post bodies untouched: run `git diff origin/main...flow/homelab-showcase -- content/posts`; only `related:` lines inside the frontmatter block differ (this run saw 2 files, 7 insertions, all `related:` entries).
10. Project pages at three widths: the six project pages and `/projects/` at 375, 768 and 1280 px; they read as one family with the homelab pages, nothing overflows the page.
11. Wide table at 375 px: open `/projects/homelab/catalog/` at 375 px, scroll the table sideways inside its container, and run `document.documentElement.scrollWidth <= document.documentElement.clientWidth` in the console (expect `true`); press Tab until the table container takes focus and scroll it with the arrow keys.
12. New UI pieces at three widths: on `/projects/homelab/`, a sub-page and `/projects/homelab/decisions/` look at the section nav, verified badge, related list, contents rail, ADR cards and catalog table at 375, 768 and 1280 px; Tab through and confirm a visible focus ring on each.

Screenshots: this repo has no browser test tier, so the run wrote no `test-results/shots/`; the judged-at-three-widths scenarios (steps 7, 10, 12) rest on the design pass's contact sheets or on Rue's own captures. `openspec/changes/homelab-showcase/screens/` is untracked and was left untouched.

## Diffstat against origin/main

```
 244 files changed, 14179 insertions(+), 258 deletions(-)

files by area: src/ 19, tests/ 176 (153 of them under fixtures/), content/ 26, openspec/ 15, other 8 (.prettierignore, AGENTS.md, bin/build.ts, bin/preview.ts, data/homelab.json, package.json, scripts/sync-homelab.ts, tsconfig.json)
```

## Review

Fresh-context reviews (no briefing, whole diff against `origin/main`) ran in three rounds. Each round's findings went to a fixer. The round cap is reached; what is still open is listed under round 3.

### Round 1

Fixed in d87a845, 35cf9ae, 05f8490, 58db0f5 and 9ab65d6: leak scan reading page text, `vm_hosts` guests, preview slash redirect, weak tests and unnamed table scroll regions, the Dependabot claim, stale spec and scope text, decisions row copy, status column, catalog service cell, ADR title balance, and spec scenarios for the round-1 behaviour.

### Round 2 (tip 9ab65d6), fixed in 832eea7, bc1ccf6, f121600, d7f595a, 1d07077, ce0895c

| Finding | Resolution |
|---|---|
| Weakened tests | none |
| `metricProblem` test rejected `pending` with a reason, which the scenario allows | fixed (bc1ccf6): pending-with-reason accepted, bare `pending` still rejected |
| "Sync defaults to origin/main" passed with a `main` default | fixed (f121600): fixture moves local `main` and `work` to different commits, both mutants go red |
| `prose()` helper included the Related section | fixed (d7f595a): stops at `<section class="related">`, red on reworded body |
| Hub `verified` checked only in frontmatter | fixed (d7f595a): built rail row compared to frontmatter |
| Tailscale `vpn.svg` allowance not exercised | fixed (832eea7): fixture holds `100.64.0.0/10`, dropping the allowance goes red |
| Asset-collision message not pinned to the output path | fixed (d7f595a) |
| Stylesheet token test missed four new selectors | fixed (d7f595a): colour literal injected into each goes red |
| Decisions cards asserted on one of three | fixed (d7f595a): all three cards, all fields |
| vmid spellings `vm_id = 104`, `vmid = "104"`, `"vmid": "104"` | fixed (832eea7) |
| `*01` hostnames `k3s01`, `pve2-01` | fixed (832eea7); this pattern is the round-3 SHA finding below |
| `port: 8080`, `port = 8080` | fixed (832eea7) |
| bare `pihole:8080` | rejected: Rue declined it on 2026-12-10, recorded in design.md |
| false second `related` error for a page that failed its own checks | fixed (1d07077) |
| `todayIso` UTC day vs Berlin | Rue chose the Europe/Berlin day on 2026-12-10, fixed (ce0895c), design.md and spec updated |
| preview server dies on `//[` and similar targets | reproduced with raw sockets, fixed (1d07077): 400 and keeps serving |
| `--out` flag not in the spec | kept, added to the spec (f121600) |

### Round 3 (tip ce0895c), open

No weakened tests and no spec mismatches. `tests/u5/integration.test.ts` taking `todayIso()` instead of the fixed build date is justified by S5 (a future `verified` is a build error).

| Finding | State |
|---|---|
| [correctness] `src/leak-scan.ts:30`: the `*01` hostname pattern matches commit SHAs that start with a-f and end in a letter, `0`, digit (`b1c2e07`, a full SHA ending `e01`). The catalog renders the short SHA as text and the sync never runs the scan, so about 1 in 90 future syncs turns "Committed snapshot has no topology" and "Built site has no topology" red with nothing leaked. The committed SHA does not match. Introduced by the round-2 pattern change (832eea7). | open, needs your call at Gate 2 |
| [correctness] `src/leak-scan.ts:29`: the vmid pattern misses `vmids 104, 105`, `VM ID 104`, `vmid104`, `CT 105`; no test covers them. | open; spec says "any vmid/ctid number", widening adds false-positive risk |
| [correctness] `src/leak-scan.ts:35`: bare `pihole:8080` not flagged | not reopened: declined by Rue on 2026-12-10 |
| [weak test, minor] `tests/u6/content-projects.test.ts:224`: "This site page carries the template and the build extension" checks "Runs on" for GitHub Pages, not the "instead of the homelab" part. Content is correct. | open |
| [weak test, minor] `tests/u6/sections.test.ts:634`: "Catalog table renders the snapshot" asserts `Snapshot of Rue-Asha/Harbor@…` on a fixture; nothing checks the literal `Rue-Asha/Homelab-Managment@` line on the real catalog page. | open |

### After round 3 (Rue approved one extra fix round at Gate 2, 2026-12-10)

This supersedes the round-3 state of the SHA row above.

| Finding | Resolution |
|---|---|
| SHA false positive in the `*01` hostname pattern | fixed (3f02c78): the pattern skips hex-only tokens of 7+ characters; scenario "Leak scan does not flag commit SHAs", with 2000 seeded SHAs at 7 and 40 characters; mutation check red |
| Scoped fresh review of 3f02c78: the guard ended at `-`, so `deadbeef-01`, `defaced-01`, `c0ffee00-01` were no longer flagged | fixed (d6318fe): the guard ends on any hostname character; reverting it turns the scenario test red |
| Scoped review, weak test: `k3s01` and `pihole01` never tested beside a SHA | fixed (d6318fe); the two sibling tests are folded into the scenario-named test, no assertion dropped (checked by the verifier) |
| Scoped review, informational: a SHA glued to a letter prefix (`v1.2.3-4-gb1c2e07`) is still flagged | accepted: nothing renders it, recorded in design.md |

Left open, Rue chose to ship with these: the vmid forms `VM ID 104`, `vmids 104, 105`, `vmid104`, `CT 105`; the minor weak test in `tests/u6/content-projects.test.ts:224` ("Runs on" checked for GitHub Pages only); the minor weak test in `tests/u6/sections.test.ts:634` (no check of the literal `Rue-Asha/Homelab-Managment@` line on the real catalog page).

Accepted trade-offs (design.md): an all-hex hostname of 7+ characters (`decade01`) is not flagged; a SHA directly followed by a hyphen (`b1c2e07-based`) or behind a hyphen in a longer word (`commit-b1c2e07`) is still flagged. The site renders none of these.
