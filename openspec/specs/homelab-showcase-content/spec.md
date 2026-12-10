# homelab-showcase-content Specification

## Purpose
TBD - created by archiving change homelab-showcase. Update Purpose after archive.
## Requirements
### Requirement: Homelab hub presents the case

`/projects/homelab/` SHALL open with a one-sentence pitch (the project `summary`), then carry, under the headings fixed in design.md, 3–4 result bullets each with a measured number and its measurement date, the C4 container diagram as an SVG image, a stack table (tool → one-line purpose), a link to every sub-page, evidence links to public GitHub URLs (Homelab repo, `Rue-Asha/ci`, key workflow files) and a `verified` date. Every fact SHALL match the repos' `origin/main` on the day it was written, in English, with topology abstracted. (S11)

#### Scenario: Hub opens with a pitch and dated results
- **WHEN** the real site is built
- **THEN** the hub's summary is one sentence, and its "Results" section is a list of 3 or 4 items, each containing a digit and the text `measured YYYY-MM-DD`
- **proof:** unit

#### Scenario: Hub shows the container diagram and stack table
- **WHEN** the real site is built
- **THEN** the hub has an `<img>` whose `src` is `c4-container.svg` with a non-empty `alt`, the file exists beside the page, and a "Stack" table with the header cells "Tool" and "Purpose" and at least five rows
- **proof:** unit

#### Scenario: Hub links every sub-page and the evidence
- **WHEN** the real site is built
- **THEN** the hub body links each of `/projects/homelab/architecture/`, `delivery/`, `security/`, `decisions/` and `catalog/`
- **AND** its "Evidence" section links `https://github.com/Rue-Asha/Homelab-Managment`, `https://github.com/Rue-Asha/ci` and at least one `https://github.com/Rue-Asha/…/blob/main/.github/workflows/…` file
- **AND** the hub carries a `verified` date
- **proof:** unit

#### Scenario: Hub facts match the repos
- **WHEN** a reviewer compares every claim and number on the hub with the repos' `origin/main` and `metrics.md`
- **THEN** each one holds on the build date
- **proof:** manual (facts live in other repositories at a moving ref; checked by the reviewer and Rue)

### Requirement: Architecture page follows arc42-lite

`/projects/homelab/architecture/` SHALL cover goals and constraints (solo, LAN-only, no cloud, everything as code), the C4 context diagram (SVG), a solution strategy of at most six bullets, building blocks (referring to the hub's container diagram), a deployment view with abstract host/guest roles and the network (Pi-hole, Tailscale subnet router, Tailscale HTTPS + LAN lockdown), crosscutting concepts (backups, security, agent gates) and known risks and technical debt. (S12)

#### Scenario: Architecture page carries the arc42-lite sections
- **WHEN** the real site is built
- **THEN** the Architecture page has, in order, the headings "Goals and constraints", "Context", "Solution strategy", "Building blocks", "Deployment view", "Crosscutting concepts" and "Risks and technical debt"
- **AND** "Context" contains an `<img src="c4-context.svg">` with a non-empty `alt`, and "Solution strategy" is a list of at most six items
- **proof:** unit

#### Scenario: Architecture facts match the repos
- **WHEN** a reviewer compares the page with Homelab-Managment's `origin/main`
- **THEN** every role, tool and mechanism named exists there, and no concrete address, ID or host name appears
- **proof:** manual (facts live in another repository at a moving ref)

### Requirement: Delivery page explains the path to production

`/projects/homelab/delivery/` SHALL explain the check-runner / deploy-runner split; PR → required checks → merge → deploy with plan/apply behind approval; release tag → bump-pin → pin PR → auto-merge → deploy → smoke check → rollback as a flow diagram (SVG); the CI test overhaul with Creative-Archive as pilot (before/after, what changed, what is pending) and the other apps on the old layout; and known gaps. (S13)

#### Scenario: Delivery page carries its sections and flow diagram
- **WHEN** the real site is built
- **THEN** the Delivery page has the headings "Two runners", "From pull request to deploy", "From release to running app", "CI test overhaul", "Numbers" and "Known gaps"
- **AND** "From release to running app" contains an `<img src="delivery-flow.svg">` with a non-empty `alt`
- **proof:** unit

#### Scenario: Delivery facts match the repos
- **WHEN** a reviewer compares the page with Homelab-Managment, `Rue-Asha/ci` and Creative-Archive at `origin/main`
- **THEN** every workflow, step and before/after figure named holds on the build date
- **proof:** manual (facts live in other repositories at a moving ref)

### Requirement: Security page explains the controls

`/projects/homelab/security/` SHALL explain the shared security baseline repo (workflow lint, secret scan, dependency review) and how repos pin it; rulesets with required checks and no bypass; the egress firewall on the deploy runner; where secrets live (abstract); Tailscale HTTPS and the LAN lockdown; agent hooks and gates (commit gate, apply gate, and the story of the `--no-verify` block that was added and removed on 2026-10-04, with no claim of a live block) and why CI is the authority. (S14)

#### Scenario: Security page carries its sections
- **WHEN** the real site is built
- **THEN** the Security page has the headings "Shared security baseline", "Rulesets", "Deploy runner egress", "Secrets", "Network access" and "Agent hooks and gates"
- **AND** it links `https://github.com/Rue-Asha/ci`
- **proof:** unit

#### Scenario: Security facts match the repos
- **WHEN** a reviewer compares the page with the repos and the rulesets read via `gh api`
- **THEN** every control named exists as described, and no secret location is more concrete than its role
- **proof:** manual (facts live in other repositories and GitHub settings)

### Requirement: Decisions are recorded as ADR pages

`/projects/homelab/decisions/` SHALL be a `layout: decisions` page whose children are at least the nine ADR pages listed in design.md, each in MADR-lite form (context, options considered, decision, consequences) with `status`, `date` and a one-sentence decision as `summary`. The Tailscale HTTPS ADR SHALL include the Let's Encrypt attempt and its revert. (S15)

#### Scenario: Nine ADR pages exist with MADR-lite sections
- **WHEN** the real site is built
- **THEN** the Decisions index shows a card for each slug listed in design.md § ADR slugs, and each ADR page has the headings "Context", "Options considered", "Decision" and "Consequences" in that order
- **proof:** unit

#### Scenario: Tailscale HTTPS ADR records the revert
- **WHEN** the real site is built
- **THEN** the `tailscale-https` ADR's "Options considered" names Let's Encrypt, and its body says that attempt was reverted and why
- **proof:** unit

#### Scenario: ADR facts match the repos
- **WHEN** a reviewer compares each ADR with the PRs, docs and specs it cites at `origin/main`
- **THEN** context, options and consequences hold, and every evidence link is a public GitHub URL
- **proof:** manual (facts live in other repositories at a moving ref)

### Requirement: Catalog is rendered from the snapshot

`/projects/homelab/catalog/` SHALL be a `layout: catalog` page rendering the snapshot as a table (service, category, purpose, version, repo) under the line "Snapshot of Rue-Asha/Homelab-Managment@<short SHA>, synced <date>", each row carrying an anchor id `service-<slug of the display name>`, and every app row linking to its app project page (the project whose `repo` equals the row's repo URL). (S16)

#### Scenario: Catalog table renders the snapshot
- **WHEN** a fixture tree with a catalog page and a two-row snapshot (one app, one network) is built
- **THEN** the catalog page has a `table.catalog` with the header cells Service, Category, Purpose, Version, Repo and two body rows with ids `service-<slug>`
- **AND** above the table it says "Snapshot of Rue-Asha/Homelab-Managment@" followed by the SHA's first 7 characters and "synced" with the display date
- **proof:** unit

#### Scenario: App catalog rows link to their project pages
- **WHEN** the fixture has a project whose `repo` equals the app row's repo URL
- **THEN** the app row's service cell links to that project's page, and the network row's service cell is plain text
- **proof:** unit

#### Scenario: Real catalog lists every guest with app links
- **WHEN** the real site is built
- **THEN** the catalog has one row per service in `data/homelab.json`, and the five app rows link to `/projects/life-manager/`, `/projects/rues-arcade/`, `/projects/rues-cooking-hub/`, `/projects/creative-archive/` and `/projects/notes-archive/`
- **proof:** unit

### Requirement: Metrics are measured once and dated

The hub and Delivery page SHALL state, measured once from the GitHub API with date and method: deploy runs since CD started (count, median duration), time from release tag to finished deploy (median over recent releases), and Creative-Archive CI duration before/after the overhaul. A number that can't be measured reliably SHALL be stated as "not measured" with the reason; the Creative-Archive post-overhaul median SHALL be "pending" until 5 PRs exist; rollbacks SHALL be counted only if run data shows them. (S17)

#### Scenario: Every metric names its date and method
- **WHEN** the real site is built
- **THEN** every item of the Delivery page's "Numbers" list matches one of: a value with `measured YYYY-MM-DD` and `method:`, `not measured` with a reason, or `pending` with a reason
- **AND** the Creative-Archive post-overhaul item is `pending` or names the number of PRs it is based on, which is at least 5
- **proof:** unit

#### Scenario: Metric values match a re-measurement
- **WHEN** a reviewer re-runs the methods recorded in `metrics.md` (read-only `gh` calls) on the stated date range
- **THEN** each published value matches, and a rollback count appears only if the run data shows it
- **proof:** manual (needs live GitHub API data; recomputed by the reviewer)

### Requirement: The old homelab page is replaced

The old homelab page body SHALL be replaced entirely, nothing of it reused, and Home SHALL show Homelab as the featured project. (S21)

#### Scenario: No sentence of the old page remains
- **WHEN** the real site is built
- **THEN** the hub contains none of the sentences "There is no Docker and no CI in the deploy path", "One service is deployed this way today" or "a deploy is a playbook run from my machine"
- **proof:** unit

#### Scenario: Homelab is the featured project on Home
- **WHEN** the real site is built
- **THEN** Home's project section lists Homelab first, and Homelab's frontmatter has `featured: true`
- **proof:** unit

### Requirement: Homelab pages read well and diagrams match the site

All homelab pages and the three diagrams SHALL read as part of the site: diagrams hand-made SVGs in the style of `content/posts/tailscale-subnet-router/vpn.svg` (embedded Plex fonts, site palette, white background, `role="img"` with a `<title>`), legible at 375, 768 and 1280 px. (S11, S12, S13)

#### Scenario: C4 diagrams carry the reference SVG's structure
- **WHEN** `content/projects/homelab/c4-container.svg` and `content/projects/homelab/architecture/c4-context.svg` are read
- **THEN** each root `<svg>` has `role="img"` and a first-child `<title>`, embeds its fonts as `data:font/woff2` and references no external URL
- **proof:** unit

#### Scenario: Delivery flow diagram carries the reference SVG's structure
- **WHEN** `content/projects/homelab/delivery/delivery-flow.svg` is read
- **THEN** its root `<svg>` has `role="img"` and a first-child `<title>`, embeds its fonts as `data:font/woff2` and references no external URL
- **proof:** unit

#### Scenario: Homelab pages judged at three widths
- **WHEN** the hub, every sub-page and two ADR pages are captured at 375, 768 and 1280 px from the built site
- **THEN** the pages and diagrams are legible, on-palette and free of horizontal page overflow
- **proof:** manual (visual judgement by Rue at Gate 2)

