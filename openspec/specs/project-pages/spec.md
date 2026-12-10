# project-pages Specification

## Purpose
TBD - created by archiving change homelab-showcase. Update Purpose after archive.
## Requirements
### Requirement: App project pages follow one template

The site SHALL have project pages for Life-Manager, Rues-Arcade, Rues-Cooking-Hub, Creative-Archive and Notes-Archive at `/projects/<repo name in kebab case>/`, each with the template headings fixed in design.md (problem, what it does, stack, what is technically interesting, how it is tested and released, runs on, status), a "Runs on" section linking the homelab and the app's catalog row, a `verified` date and a `related` list. Facts SHALL come from each repo's `origin/main` on the day they are written. (S18)

#### Scenario: Five app pages carry the template headings
- **WHEN** the real site is built
- **THEN** each of `/projects/life-manager/`, `/projects/rues-arcade/`, `/projects/rues-cooking-hub/`, `/projects/creative-archive/` and `/projects/notes-archive/` exists with the headings "Problem", "What it does", "Stack", "Technically interesting", "Testing and releases", "Runs on" and "Status" in that order, a "Verified" rail row and a non-empty Related list
- **proof:** unit

#### Scenario: Runs on links the homelab and the catalog row
- **WHEN** the real site is built
- **THEN** each app page's "Runs on" section links `/projects/homelab/` and `/projects/homelab/catalog/#service-<slug>`, and the catalog page has an element with that id
- **proof:** unit

#### Scenario: App page facts match the app repo
- **WHEN** a reviewer compares each app page with its repo's `origin/main` (README, workflows, package.json, tags)
- **THEN** stack, tests, release path and status hold on the build date
- **proof:** manual (facts live in other repositories at a moving ref)

### Requirement: "This site" page is rewritten on the template

`/projects/rue-asha-github-io/` SHALL be rewritten on the app template, including the build extension from this change (nested pages, `verified`, `related`, the homelab snapshot and leak scan). (S19)

#### Scenario: This site page carries the template and the build extension
- **WHEN** the real site is built
- **THEN** `/projects/rue-asha-github-io/` has the template headings in order (its "Runs on" names GitHub Pages instead of the homelab), a "Verified" rail row, and its body mentions sub-pages, `verified`, `related` and the snapshot leak scan
- **proof:** unit

### Requirement: Existing posts gain related links only

The Tailscale post SHALL list Security, the Tailscale-HTTPS ADR and Architecture as `related`; the AI-workflow post SHALL list the agent-gates ADR and Security. Post text SHALL NOT change. (S20)

#### Scenario: Posts link their related homelab pages
- **WHEN** the real site is built
- **THEN** `/writing/tailscale-subnet-router/` has a Related list linking `/projects/homelab/security/`, `/projects/homelab/decisions/tailscale-https/` and `/projects/homelab/architecture/`
- **AND** `/writing/my-own-ai-workflow/` has a Related list linking `/projects/homelab/decisions/agent-hooks-over-prose/` and `/projects/homelab/security/`
- **proof:** unit

#### Scenario: Post bodies are untouched
- **WHEN** the change's diff of the two posts is read against `origin/main`
- **THEN** only lines inside the frontmatter block changed
- **proof:** manual (diff review by the reviewer; the base content lives in git history, not in the test tree)

### Requirement: Projects keep the existing ordering

App pages SHALL appear in the Projects index and on Home by the existing ordering (featured first, then year descending, then slug), with Homelab featured. (S21)

#### Scenario: Projects index orders the seven projects
- **WHEN** the real site is built
- **THEN** the Projects index lists Homelab first, then the other six projects in year-descending, slug-ascending order, and Home shows the first three of that list
- **proof:** unit

#### Scenario: Project pages judged at three widths
- **WHEN** the six project pages and the Projects index are captured at 375, 768 and 1280 px from the built site
- **THEN** they read as one family with the homelab pages and nothing overflows the page
- **proof:** manual (visual judgement by Rue at Gate 2)

