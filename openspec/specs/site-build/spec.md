# site-build Specification

## Purpose
TBD - created by archiving change homelab-showcase. Update Purpose after archive.
## Requirements
### Requirement: Project sub-pages build to nested URLs

The build SHALL treat `content/projects/<slug>/<sub>/index.md` and `content/projects/<slug>/<sub>/<subsub>/index.md` as sub-pages of project `<slug>`, render them to `projects/<slug>/<sub>/index.html` and `projects/<slug>/<sub>/<subsub>/index.html`, copy each directory's other files beside the page that owns them, and record each sub-page in the build manifest so page coverage and the link check run over it. A nested `index.md` SHALL NOT be copied as a raw asset. (S1)

#### Scenario: Sub-page builds beside its project
- **WHEN** a fixture tree has `content/projects/alpha/index.md` and `content/projects/alpha/notes/index.md` and the site is built
- **THEN** `projects/alpha/notes/index.html` exists in the output
- **AND** the manifest has a `sourceToOutput` row from `content/projects/alpha/notes/index.md` to `projects/alpha/notes/index.html`
- **AND** `npm run check`'s page coverage and internal-link checks pass over it
- **proof:** unit

#### Scenario: Second-level sub-page builds
- **WHEN** a fixture tree has `content/projects/alpha/decisions/first/index.md`
- **THEN** `projects/alpha/decisions/first/index.html` exists in the output
- **proof:** unit

#### Scenario: Assets are copied beside the page that owns them
- **WHEN** `content/projects/alpha/notes/diagram.svg` exists beside `content/projects/alpha/notes/index.md`
- **THEN** the output has `projects/alpha/notes/diagram.svg`
- **AND** the output has no `projects/alpha/notes/index.md`
- **proof:** unit

#### Scenario: Directory without index.md stays the parent's assets
- **WHEN** `content/projects/alpha/img/photo.png` exists and `content/projects/alpha/img/` has no `index.md`
- **THEN** the output has `projects/alpha/img/photo.png` and no page for `img`
- **proof:** unit

#### Scenario: Depth three below a project fails the build
- **WHEN** `content/projects/alpha/a/b/c/index.md` exists
- **THEN** the build fails with a field error naming `content/projects/alpha/a/b/c/index.md`
- **AND** nothing is written to the output
- **proof:** unit

#### Scenario: Sub-page without a parent page fails the build
- **WHEN** `content/projects/alpha/img/deep/index.md` exists and `content/projects/alpha/img/index.md` does not
- **THEN** the build fails with a `parent` field error naming `content/projects/alpha/img/deep/index.md` and saying the sub-page has no parent page
- **proof:** unit

#### Scenario: Non-kebab sub-page segment fails the build
- **WHEN** `content/projects/alpha/Bad_Notes/index.md` exists
- **THEN** the build fails with a field error naming `content/projects/alpha/Bad_Notes` and the field `slug`
- **proof:** unit

#### Scenario: Asset colliding with a page path fails the build
- **WHEN** `content/projects/alpha/notes/index.md` exists and the same directory also holds a file `index.html`
- **THEN** the build fails with a field error naming `content/projects/alpha/notes/index.html` and the page output path it would overwrite
- **proof:** unit

#### Scenario: Post directories stay flat
- **WHEN** `content/posts/a-post/extra/index.md` exists beside `content/posts/a-post/index.md`
- **THEN** no page is built for `extra`, and `writing/a-post/extra/index.md` is copied as an asset exactly as before this change
- **proof:** unit

#### Scenario: Sub-pages stay out of listings and the feed
- **WHEN** a fixture tree has two projects, one with three sub-pages, and one post
- **THEN** the Projects index, Home's project section, the project count in the header readout and the "Next unit" link list only the two projects
- **AND** the feed lists only the post
- **AND** the sitemap lists every sub-page URL
- **proof:** unit

### Requirement: Sub-page frontmatter is validated

Every sub-page SHALL carry a non-empty one-line `title` and `summary`; MAY carry `order` (integer), `verified`, `related` and `layout` (`decisions` or `catalog`); and a child of a `layout: decisions` page (an ADR page) SHALL carry `status` (`accepted` or `superseded`) and a strict `YYYY-MM-DD` `date`, plus `supersededBy` (the slug of a sibling ADR) when superseded. Every missing or invalid field SHALL be a build error naming file and field, all reported together; unknown keys SHALL be ignored. Siblings SHALL sort by `order` ascending, unordered siblings after ordered ones, ties by slug. (S2)

#### Scenario: Sub-page without title or summary fails the build
- **WHEN** a sub-page has no `title` and another sub-page has an empty `summary`
- **THEN** the build fails and reports both errors, one naming the first file and `title`, one naming the second file and `summary`
- **proof:** unit

#### Scenario: Non-integer order fails the build
- **WHEN** a sub-page has `order: 1.5` and another has `order: first`
- **THEN** the build fails with an `order` field error for each file
- **proof:** unit

#### Scenario: Siblings sort by order then slug
- **WHEN** siblings `zeta` (order 1), `beta` (order 2), `alpha` (order 2) and `gamma` (no order) exist
- **THEN** their sibling order is `zeta`, `alpha`, `beta`, `gamma`
- **proof:** unit

#### Scenario: Unknown sub-page keys are ignored
- **WHEN** a sub-page carries `mood: sunny` besides valid fields
- **THEN** the build succeeds and the key has no effect on the output
- **proof:** unit

#### Scenario: Unknown layout fails the build
- **WHEN** a sub-page has `layout: gallery`
- **THEN** the build fails with a `layout` field error naming the file
- **proof:** unit

#### Scenario: ADR status must be accepted or superseded
- **WHEN** a child of a `layout: decisions` page has `status: draft`, and another has no `status`
- **THEN** the build fails with a `status` field error for each file
- **proof:** unit

#### Scenario: ADR date must be a strict calendar date
- **WHEN** an ADR page has `date: 2026-13-01`, and another has no `date`
- **THEN** the build fails with a `date` field error for each file
- **proof:** unit

#### Scenario: Superseded ADR without supersededBy fails the build
- **WHEN** an ADR page has `status: superseded` and no `supersededBy`
- **THEN** the build fails with a `supersededBy` field error naming the file
- **proof:** unit

#### Scenario: supersededBy naming no sibling ADR fails the build
- **WHEN** an ADR page has `status: superseded` and `supersededBy: no-such-adr`
- **THEN** the build fails with a `supersededBy` field error naming the file and the missing slug
- **proof:** unit

### Requirement: Projects with sub-pages show a section nav

Every page of a project that has at least one sub-page (the project page, its sub-pages and their children) SHALL show a section nav listing "Overview" (the project page) first and then the project's direct children in sibling order, with the current entry carrying `aria-current`. On an ADR page the parent Decisions entry SHALL be the current entry. Pages of projects without sub-pages SHALL render without a section nav, exactly as before. The nav SHALL stay on one row and scroll horizontally inside itself on narrow screens. (S3)

#### Scenario: Section nav lists Overview then children in order
- **WHEN** project `alpha` has children `notes` (order 2) and `decisions` (order 1)
- **THEN** the pages `/projects/alpha/`, `/projects/alpha/notes/` and `/projects/alpha/decisions/` each contain a `nav.secnav` whose links are, in order, Overview → `/projects/alpha/`, Decisions → `/projects/alpha/decisions/`, Notes → `/projects/alpha/notes/`
- **proof:** unit

#### Scenario: Current page is marked in the section nav
- **WHEN** `/projects/alpha/notes/` is rendered
- **THEN** exactly one section-nav link carries `aria-current="page"`, the Notes link
- **proof:** unit

#### Scenario: ADR page marks Decisions as current
- **WHEN** `/projects/alpha/decisions/first/` is rendered
- **THEN** the section nav's Decisions link carries `aria-current="true"` and no link carries `aria-current="page"`
- **proof:** unit

#### Scenario: Project with one sub-page still shows the nav
- **WHEN** project `beta` has exactly one child `notes`
- **THEN** `/projects/beta/` and `/projects/beta/notes/` both show a section nav with Overview and Notes
- **proof:** unit

#### Scenario: Project without sub-pages renders as before
- **WHEN** project `gamma` has no sub-pages
- **THEN** `/projects/gamma/` contains no `secnav`, `related` or "Verified" markup, and keeps the existing header, Spec rail and "Next unit" link
- **proof:** unit

#### Scenario: Section nav scrolls instead of wrapping
- **WHEN** the stylesheet is read
- **THEN** the `.secnav` list rule sets `flex-wrap: nowrap` and `overflow-x: auto`
- **proof:** unit

### Requirement: Decisions index lists its ADR pages as cards

A `layout: decisions` sub-page SHALL render its ADR children as cards (title linking to the ADR page, `summary` as the one-sentence decision, status, date), ordered by `order`, then `date` ascending, then slug. A superseded ADR's card SHALL say "Superseded" and link to its successor. A `layout: decisions` page without ADR children SHALL fail the build. (S4)

#### Scenario: Decisions index lists ADR children as cards
- **WHEN** `alpha/decisions` (layout decisions) has children `first` and `second`
- **THEN** `/projects/alpha/decisions/` contains one `.adr-card` per child with the child's title as a link to its page, its summary, its status and its date in a `<time datetime>` element
- **proof:** unit

#### Scenario: ADR cards order by order then date
- **WHEN** ADR children are `c` (no order, 2026-01-01), `a` (no order, 2026-03-01) and `b` (order 1, 2026-05-01)
- **THEN** the cards appear as `b`, `c`, `a`
- **proof:** unit

#### Scenario: Superseded ADR is labelled and links to its successor
- **WHEN** ADR `first` has `status: superseded` and `supersededBy: second`
- **THEN** `first`'s card shows "Superseded" and a link to `/projects/alpha/decisions/second/`
- **AND** the ADR page `first` shows the same status and successor link in its rail
- **proof:** unit

#### Scenario: Decisions page without ADR children fails the build
- **WHEN** a sub-page has `layout: decisions` and no child pages
- **THEN** the build fails with a `layout` field error naming the file and saying it lists no ADR pages
- **proof:** unit

### Requirement: Verified dates are shown and age-checked

A project or sub-page MAY carry `verified: YYYY-MM-DD`. When present it SHALL render as "Verified <date>" in the page rail. When older than 90 days before the build date, `npm run build` SHALL print a non-fatal warning naming the file and the age in days, and `npm run check` SHALL print the same warnings without failing. A malformed or future `verified` SHALL be a build error. Unless a build date is injected, the build date SHALL be the current day in Europe/Berlin, the clock `verified` is written on. (S5)

#### Scenario: Verified date shows in the rail
- **WHEN** a project has `verified: 2026-12-01`
- **THEN** its page rail contains "Verified" and `<time datetime="2026-12-01">` with the site's display date
- **proof:** unit

#### Scenario: Stale verified date warns without failing
- **WHEN** a sub-page has `verified: 2026-09-01` and the build date is 2026-12-09
- **THEN** the build succeeds and its manifest `warnings` holds one entry naming the file, the field `verified` and an age of 99 days
- **AND** `formatWarning` renders it as one line starting `warning: ` with the file, `[verified]` and `99 days`
- **proof:** unit

#### Scenario: Verified exactly 90 days old does not warn
- **WHEN** a project has `verified: 2026-09-10` and the build date is 2026-12-09
- **THEN** the build has no warnings
- **proof:** unit

#### Scenario: Check reports the same warnings and passes
- **WHEN** `runChecks` runs over the tree with the stale sub-page
- **THEN** the report carries the same warning, `blocking` is false, and `formatCheckReport` prints a warnings block naming the file
- **proof:** unit

#### Scenario: Malformed verified date fails the build
- **WHEN** a project has `verified: 2026-12-1`
- **THEN** the build fails with a `verified` field error naming the file
- **proof:** unit

#### Scenario: Future verified date fails the build
- **WHEN** a sub-page has `verified: 2026-12-10` and the build date is 2026-12-09
- **THEN** the build fails with a `verified` field error naming the file
- **proof:** unit

#### Scenario: Build date is the Europe/Berlin day
- **WHEN** the build date is taken from the instants 2026-12-09T22:59:59Z, 2026-12-09T23:30:00Z, 2026-06-30T21:59:59Z, 2026-06-30T22:30:00Z and 2026-12-31T23:30:00Z
- **THEN** it is 2026-12-09, 2026-12-10, 2026-06-30, 2026-07-01 and 2027-01-01
- **proof:** unit

#### Scenario: Verified on the Berlin day is not a future date
- **WHEN** a sub-page has `verified: 2026-12-10` and the build starts at 2026-12-09T23:30:00Z without an injected build date
- **THEN** the build succeeds with no warning
- **AND** the same build started at 2026-12-09T22:30:00Z fails with a `verified` field error naming the file
- **proof:** unit

#### Scenario: Absent verified shows no badge and no warning
- **WHEN** a project has no `verified`
- **THEN** its rail has no "Verified" row and the build has no warning for it
- **proof:** unit

### Requirement: Related lists link site-internal pages

Projects, sub-pages and posts MAY carry `related:`, a list of site paths. Each entry SHALL resolve to a page of the same build and render, in declared order, as a "Related" list showing each target's title. An entry that resolves to no built page, an external URL, a duplicate entry or a reference to the page itself SHALL be a build error naming file and path. (S6)

#### Scenario: Related list shows each target's title
- **WHEN** project `alpha` has `related: [/projects/alpha/notes/, /writing/a-post/]`
- **THEN** its page contains a `.related` list with two links in that order, labelled with the sub-page's `title` and the post's `title`
- **proof:** unit

#### Scenario: Post renders its related list
- **WHEN** post `a-post` has `related: [/projects/alpha/]`
- **THEN** the post page contains a `.related` list linking `/projects/alpha/` labelled with the project's name
- **proof:** unit

#### Scenario: Unresolved related path fails the build
- **WHEN** a sub-page has `related: [/projects/alpha/missing/]`
- **THEN** the build fails with a `related` field error naming the file and `/projects/alpha/missing/`
- **proof:** unit

#### Scenario: External related URL fails the build
- **WHEN** a post has `related: [https://example.com/]`
- **THEN** the build fails with a `related` field error naming the file and saying related is internal only
- **proof:** unit

#### Scenario: Duplicate related entry fails the build
- **WHEN** a project lists `/writing/a-post/` twice under `related`
- **THEN** the build fails with a `related` field error naming the file and the duplicated path
- **proof:** unit

#### Scenario: Self-referencing related entry fails the build
- **WHEN** sub-page `/projects/alpha/notes/` lists `/projects/alpha/notes/` under `related`
- **THEN** the build fails with a `related` field error naming the file
- **proof:** unit

#### Scenario: Related entry naming a page that failed its own checks adds no second error
- **WHEN** project `alpha` has `related: [/projects/alpha/notes/]` and sub-page `alpha/notes` has `order: 1.5`
- **THEN** the build fails with one field error, naming `content/projects/alpha/notes/index.md` and `order`, and none for `related`
- **proof:** unit

### Requirement: Sub-pages show a contents rail

A sub-page whose rendered body has more than one `h2` SHALL show a contents rail that reuses the post page's `.toc` markup (`aside.toc[aria-label="Contents"]`, a `.toc__panel` headed "Contents" with the heading count, and an `ol.toc__list` of numbered `a.toc__link` entries to each `h2` anchor in document order). A sub-page with zero or one `h2` SHALL show no contents rail. The post page's contents rail SHALL render exactly as before. (Gate 1 addition A4; no S-item)

#### Scenario: Sub-page with several sections shows a contents rail
- **WHEN** a sub-page body has the three `h2` headings "One", "Two" and "Three"
- **THEN** its page contains one `aside.toc[aria-label="Contents"]` whose `.toc__link` entries link `#one`, `#two` and `#three` in that order, numbered `01`, `02` and `03`, with `03` as the count in the panel head
- **proof:** unit

#### Scenario: Sub-page with one section shows no contents rail
- **WHEN** a sub-page body has exactly one `h2`, and another sub-page has none
- **THEN** neither page contains `aside class="toc"`
- **proof:** unit

#### Scenario: Post contents rail is unchanged
- **WHEN** a post with two `h2` headings is rendered after the contents markup is shared with sub-pages
- **THEN** its `aside.toc` HTML is identical to the markup `renderPost` produced before the change (recorded as a fixed string in the test)
- **proof:** unit

### Requirement: Prose tables are readable on small screens

Markdown tables in prose SHALL render inside a horizontally scrollable container that is a named, focusable region (so a keyboard reader can scroll it), with a distinct header row, and SHALL express column alignment as classes (never inline `style`, which the CSP blocks), right-aligning columns marked `---:`. The page body SHALL never overflow horizontally because of a table. (S7)

#### Scenario: Prose table is wrapped in a scroll container
- **WHEN** a body contains a Markdown table
- **THEN** the rendered HTML wraps the `<table>` in a `div` with class `table-scroll`
- **proof:** unit

#### Scenario: Prose table scroll container is keyboard-reachable and named
- **WHEN** a body contains a Markdown table with no heading above it
- **THEN** the container is `<div class="table-scroll" role="region" aria-label="Table" tabindex="0">`
- **AND** when a heading precedes the table, `aria-label` is the text of the nearest heading above it, without its inline markup and HTML-escaped (a heading written with inline code and emphasis that reads Last week & more gives `Last week &amp; more`), and a heading below the table is ignored
- **proof:** unit

#### Scenario: Numeric columns right-align without inline styles
- **WHEN** a Markdown table marks a column `---:` and another `:---:`
- **THEN** the first column's `<th>` and `<td>` cells carry `class="num"`, the second's `class="center"`, and no `style` attribute appears anywhere in the rendered table
- **proof:** unit

#### Scenario: Table container, header and numeric cells are styled
- **WHEN** the stylesheet is read
- **THEN** `.prose .table-scroll` has `overflow-x: auto`, `.prose th` has a rule distinct from `.prose td`, and `.prose .num` sets `text-align: right`
- **proof:** unit

#### Scenario: Wide table at 375 px scrolls inside its container
- **WHEN** a page with a table wider than the viewport is opened at 375 px
- **THEN** the table scrolls inside its container and `document.documentElement.scrollWidth <= clientWidth`
- **proof:** manual (no browser test tier in this repo; the UI unit measures it with Playwright at 375 px and Rue judges the screenshots at Gate 2)

### Requirement: New build UI matches the site's look

The section nav, ADR cards, related list, verified row, sub-page contents rail, prose tables, catalog table and diagram figures SHALL use the site's existing tokens (`src/assets/styles/site.css`), IBM Plex, the single light theme and the existing transitions only, with visible focus states and no inline style or script. (S3, S4, S5, S6, S7, S16, A4)

#### Scenario: New UI pieces judged at three widths
- **WHEN** a fixture page with every new piece is built, served and captured at 375, 768 and 1280 px
- **THEN** each piece reads as part of the existing site, nothing overflows the page, and focus states are visible
- **proof:** manual (visual judgement by Rue at Gate 2)

#### Scenario: New rules use only existing tokens
- **WHEN** the stylesheet is read
- **THEN** the rules for `.secnav`, `.adr-card`, `.related`, `.table-scroll`, `.catalog`, the sub-page `.toc` placement and `.prose figure`/`.prose img` use no colour literal outside `:root`, no new `@keyframes` is added, and any `transition` on them reuses a duration and easing already used in the stylesheet
- **proof:** unit

