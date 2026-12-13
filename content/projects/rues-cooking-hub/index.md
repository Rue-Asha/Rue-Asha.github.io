---
name: Rues Cooking Hub
summary: A recipe archive, weekly meal plan and shopping list in one self-hosted app, so a recipe from the web ends up bought without retyping.
year: 2026
type: Recipe app
tools:
  - SvelteKit
  - TypeScript
  - SQLite
  - Playwright
repo: https://github.com/Rue-Asha/Rues-Cooking-Hub
verified: 2026-12-09
related:
  - /projects/homelab/
  - /projects/homelab/delivery/
  - /projects/homelab/decisions/version-pin-prs/
---

## Problem

A recipe I find on the web should end up cooked, planned and bought without
retyping it. The app is a single-household tool, self-hosted, with no account,
and its data sits in one SQLite file. Its loop takes a recipe from a link to a
scaled, merged, aisle-grouped shopping list in a few steps.

## What it does

- Imports a recipe from a link, or takes one typed in with ingredient and step
  sections, a photo, tags, a source and Markdown notes. An unsaved recipe
  survives a reload as a local draft.
- Scales the ingredients to the servings I choose and keeps the screen awake in
  the cook view, where the browser allows it.
- Plans the week, Monday to Sunday with breakfast, lunch, dinner and snacks, by
  drag and drop or a "Move to…" menu, and copies whole weeks.
- Fills one shopping list from typed lines or from the plan, merges the
  amounts across recipes and groups them by aisle, remembering my aisle choice
  per item.
- Keeps an Eating Out list of places to try and places visited, with a score.

## Stack

| Tool | Why |
| --- | --- |
| SvelteKit with adapter-node | Pages, form posts and the import in one `node build` server. |
| SQLite through `node:sqlite` | Recipes, plan, list and photos in one file; migrations apply at start. |
| sharp | Downscales uploaded photos before they go into the database, so that file holds everything. |
| markdown-it | Renders notes and steps, with raw HTML switched off. |
| Vitest and Playwright | Unit tests next to the code, end-to-end tests on a phone and a desktop viewport. |

## Technically interesting

- **Ingredients are parsed, not stored as text.** A line like "1 1/2 cups
  flour", "½ tsp salt" or "2,5 kg potatoes" becomes a quantity, a unit and a
  name. Scaling works on the quantity, and the shopping list sums amounts across
  recipes: grams fold into kilograms and millilitres into litres, a total from
  1000 on shows in the larger unit, and names match regardless of case and a
  plural ending.
- **An import never dead-ends.** The importer fetches the page with a 10-second
  timeout and a 5 MB cap and reads the schema.org recipe from it. A timeout,
  an oversized page or a page without recipe data ends in a prefilled manual
  form instead of an error. The end-to-end tests run it against saved pages
  served by a local fixture server, not the web.
- **Design rules run as checks.** `npm run proof` starts with two guards. One
  rejects colour, shadow, radius, font and timing literals outside the design
  tokens, the other fails when a vendored design file no longer matches its
  lock, and a unit test asserts that `proof` runs them first. Behaviour is fixed
  separately in `docs/functional-contract.md`, so a redesign changes how the
  app looks and not what it does.

## Testing and releases

The check is `checks / build-and-test`: on a pull request the
[picker](/projects/homelab/delivery/#picking-the-runner) chooses the check
runner or a GitHub-hosted one, and a push to `main` runs on a GitHub-hosted
one. The gate runs svelte-check with warnings as failures, builds the tarball once, runs the unit tests
and then the end-to-end suite without the `@nightly` tests against the unpacked
tarball, on three workers with one retry in CI. A nightly workflow runs the
whole suite. This follows the layout from the
[Delivery](/projects/homelab/delivery/#ci-test-overhaul) page.

A release is a tag, written down in `docs/release.md`. The workflow checks it
against `package.json` and the green CI run on that commit, publishes the tested
tarball with a checksum and a provenance attestation, and opens the pin pull
request in the Homelab repo. The ruleset on `main` requires `checks / build-and-test`
and the three security-baseline checks, with no bypass.

## Runs on

The [homelab](/projects/homelab/), in its own LXC container behind nginx,
reachable over Tailscale. Its row in the
[catalog](/projects/homelab/catalog/#service-rues-cooking-hub) shows the release
it is pinned to.

## Status

Released as v0.4.0 on 2026-11-17, 4 releases since v0.1.0 on 2026-10-21. What
is missing:

- Offline use and sync between devices. It is one server with one database,
  and it has neither.
- Undo. Deleting a plan entry, a list item or the checked items is immediate,
  by decision.
