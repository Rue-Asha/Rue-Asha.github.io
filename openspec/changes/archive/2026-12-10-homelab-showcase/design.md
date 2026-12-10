## Context

The site is a hand-written TypeScript build (`bin/build.ts` → `src/site-builder.ts`) that loads `content/posts/*` and `content/projects/*` one level deep, validates every field (all errors at once, nothing written on failure), renders in memory and writes `dist/`. Three blocking checks (`npm run check`) re-run the build and test page coverage and internal links. CSP forbids inline style and script. The homelab page is one frozen text; the five apps have no pages. Scope, decisions and Done criteria come from `scope.md` (approved at Gate 0, 2026-12-09); fact leads are in `facts.md` and are re-verified against each repo's `origin/main` by the content units.

## Goals / Non-Goals

**Goals:** nested project sub-pages with validated frontmatter, section nav, ADR index, `verified` + staleness warnings, `related` lists and readable tables (S1–S7); a committed, validated, leak-scanned homelab snapshot (S8–S10); the homelab hub, sub-pages, ADRs, catalog and measured metrics (S11–S17); five app pages, a rewritten "This site" page and related links on two posts (S18–S21); a declared harness (S22).

**Non-Goals:** as in proposal.md — no new posts, no dark mode / Mermaid / raw HTML / client JS, no live fetching or Homelab-side sync PRs, no change to other repos or rulesets, no Design-System page, no concrete topology, no post tags/series/search or nested posts, no reuse of the old homelab text.

## Decisions

- **Sub-pages are a third content kind.** `ContentKind` gains `"subpage"`; `ContentSource` walks project directories up to two levels below the project and emits a `ContentFile` with `segments` for every directory holding an `index.md`. Because listings, the header count, the "Next unit" rail and the feed all select `itemsOfKind(…, "project" | "post")`, sub-pages stay out of them without new filters. Alternative — a `parent` field on `project` items — would have made every listing filter by hand.
- **Assets belong to the nearest directory with an `index.md`.** `collectAssets` stops descending at a nested directory that has its own `index.md`; that directory's files are the sub-page's assets. Posts keep today's behaviour (a nested `index.md` in a post stays an asset), because nested posts are a non-goal.
- **`layout` marks the two special sub-pages.** `layout: decisions` makes a page list its children as ADR cards and makes its children ADR pages (`status`, `date`, optional `supersededBy` required as specified); `layout: catalog` makes the build load the snapshot and render the catalog table. A frontmatter key is needed because S4 ("no ADR children → build error") and S10 ("missing snapshot is an error only if a page uses it") both have to know which page is which before rendering. Alternative — hard-coding `homelab/decisions` and `homelab/catalog` — would tie the build to one project.
- **Warnings are a second channel beside field errors.** `BuildWarning` has the `FieldError` shape; catalogs and the snapshot loader return `warnings` next to `errors`; the manifest and the check report carry them; `bin/build.ts` and `bin/check.ts` print them and keep exit code 0. Staleness is "more than 90 days before the build date" (`ageInDays > 90`).
- **`related` is resolved after all catalogs, before render.** Every entry must equal the site path (leading and trailing slash) of a page in the same build; external URLs, duplicates and self-references are errors. Titles come from the target's catalog entry (post `title`, project `name`, sub-page `title`).
- **Tables without inline styles.** markdown-it emits `style="text-align:…"` for aligned columns, which the CSP blocks; `MarkupRenderer` rewrites alignment to `class="num"` (right), `class="center"` and wraps each table in `<div class="table-scroll">`.
- **Snapshot via sync script, committed.** `scripts/sync-homelab.ts` (thin CLI) calls `src/homelab-sync.ts` (testable, inside the coverage scope). Sources: a local checkout (`--repo <path>` or `HOMELAB_REPO`; `git -C <path> show <ref>:<file>`, ref default `origin/main`, SHA from `git rev-parse <ref>`), else the public GitHub contents/commits API (ref default `main`, unauthenticated, `fetch` injectable for tests). Guests come from the keys of `lxc_hosts` in `terraform/environments/homelab/hosts.auto.tfvars`; versions from `ansible/inventory/host_vars/<guest>/vars.yml`. The curated map in `src/homelab-sync.ts` is keyed by guest key and gives display name, category, purpose, and for apps repo URL and pin variable. The script writes to a temp file and renames it only on success, so any failure leaves the old snapshot untouched. The guest keys themselves (`*01` hostnames) never reach the snapshot.
- **Leak scan scans values, not keys.** `src/leak-scan.ts` applies the patterns below to every string value of the snapshot (numbers flagged outright) and to the text of every `.html`, `.xml` and `.svg` file of a built tree, after stripping `data:` URI payloads. Allowed hits are an explicit list of `(output path, value, reason)`: the Tailscale post's documented example ranges `192.168.10.0/24` and `100.64.0.0/10` on `writing/tailscale-subnet-router/index.html` and `writing/tailscale-subnet-router/vpn.svg` only. The real-site test builds the real tree into a temporary output root (not `dist/`), so `npm test` doesn't depend on a prior `npm run check`.
- **Real-tree builds in tests use today's date.** Content carries `verified` and `syncedAt` dates from December 2026; the existing `tests/u5/integration.test.ts` builds the real tree with `TEST_BUILD_DATE` (2026-09-23), which would turn those into "future date" errors. Real-tree builds use `todayIso()` (the Berlin day, see Post-verification decisions); fixture builds keep fixed dates.
- **Content tests assert structure, reviewers assert facts.** Unit tests on the built real site check headings, lists, images, links and frontmatter shape; whether the facts are true is a `manual` scenario for the reviewer, because the facts live in other repos at a moving ref.
- **Metrics measured once in their own unit.** U2 runs read-only `gh` calls and records each value with date, method and exact command in `openspec/changes/homelab-showcase/metrics.md`; content units copy values from there.
- **Smaller design chosen for the catalog link.** An app row links to the project whose `repo` equals the row's repo URL, else renders as plain text (a content test asserts all five apps link). The bigger option — a build error for an unmatched app row — would catch a missing app page at build time; Rue kept the smaller design at Gate 1 (A5).
- **Sub-pages reuse the post contents rail.** The post page's `.toc` block moves into a shared `renderContents(headings)` in `sections.ts`; `renderPost` and `renderSubPage` both call it, and `renderSubPage` derives its headings with `extractHeadings(bodyHtml)`, so the contract and the build loop stay unchanged. Shown only when the body has more than one `h2`, the post's own threshold. Long sub-pages (Architecture, Delivery, Security, ADRs) get in-page navigation without a second component.

### Post-verification decisions (2026-12-10, Rue)

- **Build and sync dates are the Europe/Berlin day.** `todayIso()` formats the instant with `Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" })` instead of taking the UTC day, and the sync's `syncedAt` uses it too. `verified` and `syncedAt` are written by hand on the Berlin clock, so between 00:00 and 01:00 CET (02:00 CEST) a UTC build date would call today's `verified` a future date. The build date stays injectable; only the default changed. Alternative — the process's local time — would give a CI runner (UTC) a different day than Rue's machine.
- **Bare `name:port` in the leak scan: considered, declined.** Only the dotted `host:port` form and `port N` (with `:`, `=` or quotes between) are flagged. A bare `pihole:8080` pattern also matches `font-weight:400` and `z-index:1000` in inline CSS, which the "ignores versions, dates and fonts" scenario pins as clean.
- **The `*01` host pattern skips commit SHAs.** The catalog prints the snapshot's SHA (full in the commit link, 7 characters as text), and a SHA that starts with a letter and ends in `0` and a digit read as a hostname, so about 1 sync in 90 would have turned the leak scan red with nothing leaked. A token that is seven or more hex digits and nothing else is no longer matched as a host (`(?![0-9a-f]{7,}(?![a-z0-9-]))` at the token start). Accepted trade-offs: a hostname made only of hex digits (`decade01`) goes unflagged; a SHA behind a hyphen in a longer word (`commit-b1c2e07`) or directly followed by one (`b1c2e07-based`) is still flagged, and so is a SHA glued to a letter prefix (`v1.2.3-4-gb1c2e07`), none of which the site renders. A hostname with a hex first label and a hyphen (`deadbeef-01`) is flagged. The other patterns need a separator or a keyword a SHA lacks (dots, `:`, `vmid`, `port`); 24 000 seeded SHA contexts produced no other finding.

### Gate 1 decisions (2026-12-09, Rue: "approved")

- **A1 yes** — the leak scan allows exactly `192.168.10.0/24` and `100.64.0.0/10` on `writing/tailscale-subnet-router/index.html` and `writing/tailscale-subnet-router/vpn.svg`; any other hit fails.
- **A2 yes** — `layout: decisions | catalog` is a sub-page frontmatter key.
- **A3 declined** — no "Establish CI" unit in this change; a PR-time `ci.yml` (proof:full on PR and push, plus the ruleset) is split off as its own change. Until then the ship PR shows only the security baseline, and the full checks run in `publish.yml` after merge.
- **A4 yes** — a contents rail on sub-pages (requirement "Sub-pages show a contents rail" in `site-build`), built in U9 and styled in U14.
- **A5 smaller design kept** — an unmatched app row renders as plain text; "Real catalog lists every guest with app links" asserts all five link.

## Contracts

Created by U3 (types + stubs that typecheck and keep the current suite green); each later unit owns the body of the functions listed for it and nothing else in these files.

**`src/types.ts`** (U3)
```ts
export type ContentKind = "post" | "project" | "subpage";
// ContentFile gains:
readonly segments: readonly string[]; // dirs below the kind root: ["homelab"], ["homelab","decisions","lxc-per-app"]
export interface BuildWarning { readonly path: string; readonly field: string; readonly message: string }
// BuildManifest gains: readonly warnings: readonly BuildWarning[];
// CheckReport gains:   readonly warnings: readonly BuildWarning[];
// Project gains: readonly verified?: string; readonly related: readonly string[];
// Post gains:    readonly related: readonly string[];
export type SubPageLayout = "decisions" | "catalog";
export type AdrStatus = "accepted" | "superseded";
export interface SubPage {
  readonly projectSlug: string;
  readonly segments: readonly string[]; // below the project: [sub] or [sub, child]
  readonly slug: string;                // last segment
  readonly title: string; readonly summary: string;
  readonly order?: number; readonly verified?: string; readonly related: readonly string[];
  readonly layout?: SubPageLayout;
  readonly status?: AdrStatus; readonly date?: string; readonly supersededBy?: string;
  readonly body: string; readonly sourcePath: string;
}
export interface RelatedLink { readonly path: string; readonly title: string }
export type HomelabCategory = "app" | "network" | "delivery";
export interface HomelabService { readonly name: string; readonly category: HomelabCategory; readonly purpose: string; readonly repo?: string; readonly version?: string }
export interface HomelabSnapshot {
  readonly source: { readonly repo: string; readonly url: string; readonly sha: string };
  readonly syncedAt: string; // YYYY-MM-DD
  readonly services: readonly HomelabService[]; // sorted app → network → delivery, then name
}
```

**`src/errors.ts`** (U3, final): `fieldWarning(path, field, message): BuildWarning`, `formatWarning(w): string` (`warning: <path> [<field>] <message>`).

**`src/page-renderer/shell.ts`** (U3, final): `subPagePath(projectSlug, segments)` → `/projects/<slug>/<seg…>/`; `subPageOutputPath(projectSlug, segments)` → `projects/<slug>/<seg…>/index.html`.

**`src/content-transforms.ts`** (U3 stub → U5): `STALE_AFTER_DAYS = 90`; `ageInDays(date, buildDate): number`; `sortSiblings<T extends {slug; order?}>(items): T[]` (order asc, unordered last, then slug); `sortAdrs<T extends {slug; order?; date?}>(items): T[]` (order asc, unordered last, then date asc, then slug).

**`src/subpage-catalog.ts`** (U3 stub → U5): `buildSubPageCatalog(files: readonly ContentFile[], projects: readonly Project[], options: { buildDate: string }): { pages: readonly SubPage[]; errors: FieldError[]; warnings: BuildWarning[] }`; `childrenOf(pages, projectSlug, parentSegments: readonly string[]): SubPage[]` (sibling order). Stub: maps `title`/`summary`/`layout`/`status`/`date`/`supersededBy` loosely from frontmatter, no errors.

**`src/project-catalog.ts`, `src/post-catalog.ts`** (U5): results gain `warnings: BuildWarning[]` (U3 adds the empty array); parse `verified` (projects) and `related` (both).

**`src/related.ts`** (U3 stub → U5): `resolveRelated(sources: readonly { sourcePath: string; sitePath: string; related: readonly string[] }[], pages: ReadonlyMap<string, string> /* site path → title */): { links: ReadonlyMap<string /* sourcePath */, readonly RelatedLink[]>; errors: FieldError[] }`. Stub: empty map, no errors.

**`src/homelab-snapshot.ts`** (U3 stub → U6): `SNAPSHOT_PATH = "data/homelab.json"`; `loadHomelabSnapshot(repoRoot, options: { buildDate: string }): Promise<{ snapshot?: HomelabSnapshot; errors: FieldError[]; warnings: BuildWarning[] }>`; `validateHomelabSnapshot(raw: unknown, buildDate: string)` (same result, sync); `catalogRowId(name): string` → `service-<generateSlug(name)>`. Stub loader: no snapshot, no errors.

**`src/page-renderer/sections.ts`** (U3 stub → U7):
```ts
export interface SectionNavData { readonly overview: { title: string; path: string }; readonly children: readonly { title: string; path: string }[]; readonly currentPath: string; readonly mode: "page" | "ancestor" }
export function renderSectionNav(nav: SectionNavData | undefined): string;          // "" when undefined
export function renderRelated(links: readonly RelatedLink[]): string;               // "" when empty
export function renderVerifiedRow(date: string | undefined, indent: string): string; // "" when undefined
export interface SubPageExtras {
  readonly project: Project; readonly sectionNav?: SectionNavData; readonly related: readonly RelatedLink[];
  readonly adrCards?: readonly { page: SubPage; path: string; successor?: { title: string; path: string } }[];
  readonly successor?: { title: string; path: string };
  readonly catalog?: { snapshot: HomelabSnapshot; appPaths: ReadonlyMap<string /* repo URL */, string /* project path */> };
}
export function renderSubPage(page: SubPage, bodyHtml: string, extras: SubPageExtras): PageDefinition;
```
Stub `renderSubPage` returns a minimal article (h1 title, summary, body) with `current: "projects"`.

**`src/page-renderer/pages.ts`** (U3 signature → U7 body): `renderProject(project, bodyHtml, index, next, extras?: { sectionNav?: SectionNavData; related?: readonly RelatedLink[] })`; `renderPost(post, html, headings, neighbours, related?: readonly RelatedLink[])`.

**Wiring in `src/site-builder.ts`** — U3: validate phase calls `buildSubPageCatalog(itemsOfKind(items, "subpage"), …)`, `resolveRelated` over projects, posts and sub-pages, and `loadHomelabSnapshot` when any sub-page has `layout: catalog`; merges every `errors` into the abort and every `warnings` into `manifest.warnings`; `runChecks` copies them to the report; `formatCheckReport`, `bin/build.ts` and `bin/check.ts` print them. U4: the sub-page render loop (assembling `SectionNavData`, ADR cards, successor, catalog extras), sub-page asset destinations and manifest rows, and passing `sectionNav`/`related` to `renderProject` and `related` to `renderPost`.

**Markup classes** (U7 emits, U8 emits tables, U14 styles): `nav.secnav[aria-label="Sections"] > ul.secnav__list > li > a.secnav__link[aria-current]`; `ul.adr-list > li > article.adr-card` with `.adr-card__title > a`, `p.adr-card__summary`, `span.adr-card__status` (+ `.adr-card__status--superseded`), `time.adr-card__date`, `a.adr-card__successor`; `section.related > h2.lbl` "Related" + `ul.related__list > li > a`; rail row "Verified" through the existing `dl.spec` `specItem` with `<time datetime>`; `p.catalog__source`, `div.table-scroll > table.catalog`, `tr#service-<slug>`; tables `div.table-scroll > table`, `th.num`/`td.num`, `th.center`/`td.center`. Contents rail on sub-pages reuses the post markup unchanged: `aside.toc[aria-label="Contents"] > .toc__panel.panel > .panel__head` + `ol.toc__list > li > a.toc__link > span.toc__num`. Diagrams stay Markdown images (`.prose img`).

**Snapshot file** `data/homelab.json`: `JSON.stringify(snapshot, null, 2) + "\n"` (prettier-stable), `source.repo = "Rue-Asha/Homelab-Managment"`, `source.url = "https://github.com/Rue-Asha/Homelab-Managment"`.

**Sync CLI**: `npm run sync:homelab -- [--repo <path>] [--ref <ref>] [--out <file>]` (`--out` default `data/homelab.json`, used by tests).

**Leak patterns** (case-insensitive): IPv4 `\b(?:\d{1,3}\.){3}\d{1,3}(?:\/\d{1,2})?\b`; MAC `\b[0-9a-f]{2}(?:[:-][0-9a-f]{2}){5}\b`; vmid `\b(?:[a-z]+_)*(?:vm_?id|ct_?id)\b\D{0,6}\d{2,6}`; `*01` host `\b(?![0-9a-f]{7,}(?![a-z0-9-]))[a-z](?:[a-z0-9-]*[a-z-])?0\d\b`; `[a-z0-9-]+\.home\.arpa\b`; `[a-z0-9-]+\.ts\.net\b`; host:port `\b(?:localhost|[a-z0-9-]+(?:\.[a-z0-9-]+)+):\d{2,5}\b`; port `\bports?[\s:="'()[\]]+\d{2,5}\b`.

**Content contract**
- Homelab sub-pages (slug, order, layout): `architecture` 1, `delivery` 2, `security` 3, `decisions` 4 `layout: decisions`, `catalog` 5 `layout: catalog`.
- Hub headings: "Results", "How it fits together" (`c4-container.svg`), "Stack" (table Tool | Purpose), "Read more" (links to the five sub-pages), "Evidence".
- Architecture headings: "Goals and constraints", "Context" (`c4-context.svg`), "Solution strategy", "Building blocks", "Deployment view", "Crosscutting concepts", "Risks and technical debt".
- Delivery headings: "Two runners", "From pull request to deploy", "From release to running app" (`delivery-flow.svg`), "CI test overhaul", "Numbers", "Known gaps".
- Security headings: "Shared security baseline", "Rulesets", "Deploy runner egress", "Secrets", "Network access", "Agent hooks and gates".
- ADR slugs: `lxc-per-app`, `terraform-provisions-ansible-configures`, `self-hosted-runners`, `apply-behind-approval`, `version-pin-prs`, `tailscale-https`, `shared-security-baseline`, `ci-test-overhaul`, `agent-hooks-over-prose`; headings "Context", "Options considered", "Decision", "Consequences".
- App page slugs: `life-manager`, `rues-arcade`, `rues-cooking-hub`, `creative-archive`, `notes-archive` (+ `rue-asha-github-io`); headings "Problem", "What it does", "Stack", "Technically interesting", "Testing and releases", "Runs on", "Status".
- Diagrams: hand-made SVG like `content/posts/tailscale-subnet-router/vpn.svg` — fonts embedded as `data:font/woff2`, site palette, white background, `role="img"` + first-child `<title>`.

**Test helpers** `tests/u6/helpers.ts` (U3): `buildFixture(name, { buildDate? })` → `{ outputRoot, manifest }` over `tests/u6/fixtures/<name>`; `buildRealSite()` → memoised per file, real tree with `todayIso()` into a temporary output root; `readPage(outputRoot, sitePath)`. Each unit uses its own fixture directories and test files (see tasks.md `files=`).

## Risks / Trade-offs

- [Nested pages break page coverage, link check, sitemap or feed (R1)] → S1 scenarios plus the three blocking checks over every new page.
- [Topology leaks into the public site (R2)] → S9 scan over snapshot and built site in `npm test`; reviewer pass.
- [Metrics can't be measured honestly (R3)] → date + method per number, "not measured" / "pending" where needed.
- [Content goes stale (R4)] → `verified` and snapshot staleness warnings; snapshot pinned to a SHA.
- [Creative overhaul unfinished (R5)] → Delivery presents it as a pilot with pending numbers.
- [Facts drift during the build (R6)] → content cites repos at `origin/main` on the build date; reviewer re-checks.
- [Content volume blows the appetite (R7)] → the ADR list is the cut lever.
- [Leak patterns false-positive on prose (e.g. a "*01" word)] → the scan reports file + match; fix the text, never widen the allowlist without Rue.
- [Seven waves for a solo build] → units are cut by file ownership; the content waves run three builders each.

## Migration Plan

None. Nothing is published during the build; Ship opens a PR (`ship: pr`), and the publish workflow deploys on merge after Rue has reviewed on localhost.

## Open Questions

None — A1 to A5 were decided at Gate 1 (see Decisions).
