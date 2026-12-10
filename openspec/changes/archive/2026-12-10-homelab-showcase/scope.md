# Scope: homelab-showcase

Triage: feature — new homelab section with nested pages, build extension (nested project pages, `verified`, `related`, warnings, data snapshot), generated service catalog, five app pages plus a refreshed "This site" page. Appetite: 3–4 sessions.

## Problem
Recruiters and engineers who land on the site can't see what the homelab actually is today: the only homelab page is a single long text frozen at 2026-10-04 that contradicts the current setup (no CD, GitHub-hosted runner, two services). The apps the homelab runs have no pages at all, and nothing stops the content from going stale again.

## Flows
- Recruiter skim: Home → featured Homelab card → hub (pitch, result numbers, container diagram, stack table) → one sub-page or one decision card → repo link. Understood in ~2 minutes.
- Engineer deep dive: hub → Architecture → Delivery → Security → Decisions index → an ADR page → Catalog → an app page → the app repo.
- App first: Projects index → an app page → "runs on" link → the homelab catalog row / Delivery page.
- Post reader: Tailscale or AI-workflow post → "Related" links → the matching ADR / sub-page.
- Maintenance (Rue): `npm run sync:homelab` → review the snapshot diff → commit; build prints a warning when a page's `verified` date or the snapshot is older than 90 days → re-check the page, bump `verified`.

## Entity model (confirm at Gate 0)
- A **project** is a top-level page under `/projects/<slug>/`. It may contain **sub-pages** (`/projects/<slug>/<sub>/`), and a sub-page may contain sub-pages one level further (max depth 2 below the project, e.g. `/projects/homelab/decisions/<adr>/`).
- The **Decisions** sub-page lists its child **ADR pages** as cards; each ADR is its own page.
- The **Catalog** sub-page is drawn from the committed **homelab snapshot** (`data/homelab.json`), not from Markdown.
- Each **app project** links to its catalog row and to the homelab; each catalog app row links to its app project page.
- Any project, sub-page or post may list **related** pages (site-internal paths).

## In scope

### Build
- **S1** Nested pages: `content/projects/<slug>/<sub>/index.md` (and one level deeper) builds to `/projects/<slug>/<sub>/index.html`; co-located assets are copied beside the page that owns them; nested `index.md` files are no longer copied as raw assets.
  - edges: depth 3 → build error naming the file; non-kebab segment → build error; sub-page without `index.md` but with assets → assets belong to the parent (today's behaviour); sub-page slug colliding with an asset path → build error; nested pages never appear in the Projects index, home top-3, or as separate project cards.
- **S2** Sub-page frontmatter: required `title`, `summary`; optional `order` (integer, sorts siblings; ties by slug), `verified`, `related`, and for ADR pages `status` (`accepted` | `superseded`) and `date`. Missing/invalid fields are build errors listed with file and field, like today.
  - edges: unknown keys ignored (today's behaviour); `status: superseded` without `supersededBy` → build error.
- **S3** Section nav: every page of a project that has sub-pages shows a nav of the project's direct children (Overview first, then by `order`), with the current page marked (`aria-current`); on narrow screens it scrolls horizontally instead of wrapping. Pages of projects without sub-pages render as today.
  - edges: on an ADR page (depth 2) the nav marks its parent (Decisions) as current; a project with one sub-page still shows the nav.
- **S4** Decisions index: lists its child ADR pages as cards (title, one-sentence decision = `summary`, status, date), ordered by `order` then date; superseded ADRs are labelled and link to their successor.
  - edges: no ADR children → build error (the page exists to list them).
- **S5** `verified: YYYY-MM-DD` (projects, sub-pages): rendered as "Verified <date>" in the page rail. When older than 90 days relative to the build date, the build prints a non-fatal warning naming the file and age; `npm run check` shows the same warnings without failing.
  - edges: malformed date or a date in the future → build error; absent → no badge, no warning.
- **S6** `related:` (projects, sub-pages, posts): list of site-internal paths, rendered as a "Related" list with each target's title. A path that does not resolve to a built page → build error naming file and path.
  - edges: external URL → build error (related is internal only); duplicate entries → build error; self-reference → build error.
- **S7** Prose tables are styled (`.prose table`): readable at 375 px (horizontal scroll inside the table, not the page), header row distinct, numbers right-aligned where a column is numeric.
  - edges: a wide catalog table at 375 px scrolls within its container; the page body never overflows horizontally.

### Data
- **S8** `npm run sync:homelab` reads the public `Rue-Asha/Homelab-Managment` at a given ref (default: `origin/main` of a local checkout path, or the GitHub API), and writes `data/homelab.json` with: source commit SHA, sync date, and one row per guest — display name, category (app / network / delivery), purpose (one line), repo URL (apps), pinned version (apps, from the `*_version` pins).
  - edges: a guest without an entry in the script's curated purpose map → sync fails naming the guest (no silent row); a version pin missing for an app → sync fails; Homelab unreachable → sync fails, existing snapshot untouched.
- **S9** The snapshot never contains IP addresses, vmids, MAC addresses, internal hostnames (`*01`, `*.home.arpa`), tailnet names or ports; a unit test scans `data/homelab.json` and the built `dist/` for these patterns and fails on a hit.
  - edges: a new field added to the snapshot later is covered because the test scans values, not known keys.
- **S10** Build loads `data/homelab.json`, validates it (shape, SHA, date), errors on a malformed snapshot, and prints a non-fatal warning when the sync date is older than 90 days.
  - edges: snapshot missing → build error only if a page uses it (the catalog page does).

### Homelab content (English, abstracted topology)
- **S11** Hub `/projects/homelab/`: one-sentence pitch; 3–4 result bullets with measured numbers (each with its measurement date); C4 container diagram (SVG); stack table (tool → one-line purpose); links to every sub-page; evidence links (Homelab repo, Rue-Asha/ci, key workflow files); `verified`.
- **S12** Architecture: goals and constraints (solo, LAN-only, no cloud, everything as code), C4 context diagram (SVG), solution strategy in ≤6 bullets, building blocks (container diagram reference), deployment view (abstract host/guest roles, network: Pi-hole, Tailscale subnet router, Tailscale HTTPS + LAN lockdown), crosscutting (backups, security, agent gates), known risks and technical debt.
- **S13** Delivery: check runner vs deploy runner split; PR → required checks → merge → deploy with plan/apply behind approval; release tag → bump-pin → pin PR → auto-merge → deploy → smoke check → rollback, as a flow diagram (SVG); the CI test overhaul with Creative-Archive as pilot (before/after, what changed, what is still pending) and the other apps on the old layout; known gaps.
- **S14** Security: shared security baseline repo (workflow lint, secret scan, dependency review) and how repos pin it; rulesets with required checks and no bypass; egress firewall on the deploy runner; where secrets live (abstract); Tailscale HTTPS and the LAN lockdown; agent hooks and gates (commit gate, apply gate, `--no-verify` block) and why CI is the authority.
- **S15** Decisions: ADR pages (MADR-lite: context, options considered, decision, consequences), at minimum: LXC per app instead of VMs/Docker; Terraform provisions / Ansible configures; self-hosted runners in the LAN; Terraform apply only behind approval; version-pin PRs with auto-merge instead of "latest"; Tailscale HTTPS instead of Let's Encrypt (incl. the revert); one shared security-baseline repo; CI test overhaul (fewer e2e, component tier, nightly); agent work behind hooks instead of prose rules. Rue may add/cut at Gate 0.
- **S16** Catalog: table rendered from the snapshot (service, category, purpose, version, repo), with "Snapshot of <repo>@<short SHA>, synced <date>" above it; app rows link to the app pages.
- **S17** Metrics measured once from the GitHub API and written into the content with their date and method: deploy runs since CD started (count, median duration), time from release tag to finished deploy (median over recent releases), Creative-Archive CI duration before/after the overhaul. A number that can't be measured reliably is stated as "not measured" with the reason; the Creative post-overhaul median is "pending" until 5 PRs exist.
  - edges: rollbacks are only claimed if they can be counted from run data; otherwise the page describes the mechanism without a count.

### App pages
- **S18** Five app project pages — Life-Manager, Rues-Arcade, Rues-Cooking-Hub, Creative-Archive, Notes-Archive — on one template: problem it solves, what it does, stack, what is technically interesting, how it is tested and released, "runs on" (homelab link + catalog row), status, `verified`, `related`. Facts come from each repo's `origin/main`.
- **S19** "This site" page rewritten on the same template, including the build extension from this change.
- **S20** Existing posts get `related:` frontmatter only (Tailscale → Security / Tailscale-HTTPS ADR / Architecture; AI workflow → agent-gates ADR / Security). Post text is not touched.
- **S21** The old homelab page body is replaced entirely; nothing of it is reused. Home shows Homelab as the featured project; app pages appear in the Projects index by the existing ordering.

### Harness
- **S22** `## Harness` in AGENTS.md: proof = check + test; proof-full = proof + typecheck + lint + format:check (mirrors CI); run = build + serve `dist/` on localhost; ship: pr; release: none. A preview script serves `dist/` for Rue's localhost review.

## Non-goals
- New posts or build-log entries — Rue writes posts themselves; we only add `related:` to existing ones.
- Dark mode, Mermaid, raw HTML in Markdown, client-side JS — the site's CSP and single theme stay.
- Live fetching at build time, or Homelab CI opening sync PRs — snapshot + manual sync is the chosen model (Split off).
- Any change to Homelab-Managment, the app repos, rulesets or the `ci` repo.
- A Design-System page — the repo is private.
- Concrete topology: no IPs, vmids, hostnames, tailnet names, ports anywhere on the site.
- Tags/series/search for posts; nested pages for posts.
- Reusing or migrating the old homelab page text.

## Codebase touchpoints
- `src/content-source.ts` — walk nested item dirs, path slugs, `collectAssets` skips nested items (explorer: content loading)
- `src/types.ts` — `ContentFile` path/parent, `verified`, `related`, warnings on `BuildManifest` (explorer)
- `src/project-catalog.ts`, `src/post-catalog.ts`, new sub-page catalog — field validation, keep nested pages out of listings (explorer)
- `src/content-transforms.ts` — ordering, 90-day age helper, sitemap/feed handling of nested pages (explorer)
- `src/errors.ts`, `src/site-builder.ts`, `bin/build.ts`, `src/check-runner.ts` — non-fatal warnings channel; nested render loop; manifest rows; asset destinations (explorer)
- `src/page-renderer/shell.ts`, `src/page-renderer/pages.ts` — nested routes, section nav, verified, related, ADR cards, catalog table, contents rail on project pages (explorer)
- `src/assets/styles/site.css` (+ `tests/u5/stylesheet.test.ts`) — `.prose table`, section nav, cards, related list, diagram figure (explorer)
- `data/homelab.json`, `scripts/sync-homelab.ts`, `package.json` — snapshot + sync + preview scripts (explorer)
- `content/projects/homelab/**`, five new `content/projects/<app>/`, `content/projects/rue-asha-github-io/`, two posts' frontmatter — content
- `tests/u6/**` — new tests and fixtures; coverage threshold 80 % on `src/**` (explorer)
- `AGENTS.md` — `## Harness` (explorer)

## Risks
- R1 Nested pages break page coverage, link check, sitemap or feed → resolved: S1/S6 scenarios plus the existing three blocking checks run over the new pages.
- R2 Topology leaks into the public site → resolved: S9 pattern scan over snapshot and `dist/`, plus the reviewer.
- R3 Metrics can't be measured honestly (e.g. rollbacks) → accepted: S17 states method and date, "not measured" where needed.
- R4 Content goes stale again → resolved: S5/S10 warnings and the snapshot SHA.
- R5 Creative overhaul not finished (median pending, last push run on main red) → accepted: Delivery presents it as a pilot with pending numbers.
- R6 Facts drift while the change is built → resolved: content cites the repos' state on the build date; snapshot pinned to a SHA.
- R7 Content volume blows the appetite → accepted at Gate 0; the ADR list is the cut lever.

## Decisions
- Topology is abstracted — Rue's choice; also reads better for recruiters.
- Catalog from a committed snapshot written by a sync script — reproducible build, no network in CI (Rue).
- Metrics measured once, dated — Rue.
- ADRs: index with cards + one page each — directly linkable (Rue).
- Section nav at the top of every homelab page — Rue.
- Posts: frontmatter `related:` only — Rue; posts are Rue's voice.
- "This site" page is in scope — Rue.
- All five public apps get pages; Design-System excluded (private).
- Structure: C4 L1/L2 diagrams, arc42-lite skeleton, MADR-lite ADRs, Diátaxis split (reference = Catalog, explanation = the rest), case-study framing on the hub.
- Diagrams are hand-made SVGs in the style of `content/posts/tailscale-subnet-router/vpn.svg` (Plex fonts embedded, site palette, white background), embedded as images — CSP forbids inline styles and scripts.
- The site's existing look wins over skill taste; UI units load `impeccable` (and `emil-design-eng` for hover/focus states) and are judged by Playwright screenshots at 375/768/1280. Motion stays at the site's existing level (no new animation).
- Pages in English, like the rest of the site.
- Branch `flow/homelab-showcase` from `origin/main`; Rue's uncommitted homelab edit and aidlc audit are stashed (`stash@{0}` "pre-homelab-showcase") — Rue.
- Ship: Rue sees the site on localhost before anything is pushed.

## Done when
- `npm run check`, `npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check` are green.
- All homelab sub-pages, ≥9 ADR pages, the catalog and six project pages build and pass the link check.
- The leak scan finds no IP, vmid, hostname or tailnet name in `dist/`.
- Rue has looked at the pages on localhost (375 / 768 / 1280) and approved the look and the content.

## Split off
- Homelab CI opens a sync PR on the site when guests or pins change.
- Build-log post series (Rue writes).
- Annual "State of my homelab" post (Rue writes).
- CI-overhaul follow-ups for the other four apps (their repos).

## Gate 1 additions (approved 2026-12-09)
- A1 leak scan allows the Tailscale post's documented example ranges (`192.168.10.0/24`, `100.64.0.0/10`) on that post's own files only.
- A2 sub-page frontmatter key `layout: decisions | catalog`.
- A3 declined: no Establish-CI unit; "ci.yml on PR + ruleset for the site repo" is Split off.
- A4 contents rail (`.toc`) on sub-pages with more than one h2.
- A5 catalog app row without a matching project page renders as plain text; a test asserts all five link.

## Decision during build (2026-12-09)
- Creative-Archive CI median after the overhaul is shown as a number with its limits (Rue): 7.5 min median over 7 runs / 5 PRs, measured on one afternoon, 2 of 7 runs red, full e2e now only in the nightly workflow so before/after cover different tests. The target is an e2e-step median ≤ 400 s over 5 merged PRs; the step is 281 s, which can't be judged yet (447 s is the whole check job, not the step). Source: metrics.md block 3b.

## Corrections found during build (2026-12-09)
- The 400 s target is an e2e-step median over 5 merged PRs (overhaul task 12.3), not the whole check job; the e2e step is 281 s after the overhaul, 447 s is the whole job. Delivery page states it that way.
- No repo or global hook blocks `--no-verify` today (added 2026-10-04 in Homelab 1368aab, removed the same evening in 2ac5ed9 because CI is the authority). The Security page and the agent-hooks ADR must not claim a live block.
- Playwright MCP can't start here (Chrome missing at /opt/google/chrome). Screenshots use a playwright-core script with Creative-Archive's node_modules and the chromium in ~/.cache/ms-playwright.
- Creative-Archive's latest push run on main (run 48392801803, merge of #18) is red: one e2e test (`home-states` phone scenario, strict-mode locator matching two "Settings" elements). Outside this change; not published on the site; Rue is told at Gate 2.
