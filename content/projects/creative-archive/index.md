---
name: Creative Archive
summary: A private archive for music, anime and manga, books and fashion, and the pilot of the new CI layout.
year: 2026
type: Archive app
tools:
  - SvelteKit
  - TypeScript
  - SQLite
  - Playwright
repo: https://github.com/Rue-Asha/Creative-Archive
verified: 2026-12-09
related:
  - /projects/homelab/
  - /projects/homelab/delivery/
  - /projects/homelab/decisions/ci-test-overhaul/
---

## Problem

I want one private place for what I want to listen to, watch and read next, what
I am in the middle of and what I finished, and for fashion references worth
remembering: brands, shops, influencers, pieces and looks. The catalogue and
tracker apps close to it are either media-only or public and account-based.
This one keeps fashion next to the rest, has one user and runs on my own
server.

## What it does

- Keeps four domains, music, anime and manga, books and fashion, each browsable
  by status, tag, rating and collection.
- Bumps progress, an episode or a chapter, with one tap, and rates media from 0
  to 10 with up to two decimals.
- Fills a new entry from keyless online catalogues, Deezer, AniList and Open
  Library, and falls back to manual entry when one fails or times out.
- Holds brands and shops in one list with a Kind filter, next to influencers,
  pieces and looks, with link previews for fashion URLs.
- Groups entries of any type into collections with a manual order, and keeps
  images in the database as WebP.

## Stack

| Tool | Why |
| --- | --- |
| SvelteKit with adapter-node | Pages, form posts and image routes in one `node build` server. |
| SQLite through `node:sqlite` | The whole archive, images included, in one file. |
| sharp | Converts uploaded images to WebP. |
| Vitest with vitest-browser-svelte | Unit tests, and component tests that run in a real Chromium. |
| Playwright with axe | End-to-end tests on a phone and a desktop viewport, and accessibility checks on the core pages. |

## Technically interesting

- **The online catalogues sit behind a flag.** Deezer, AniList and Open Library
  share one provider interface. With the test flag the app uses a fake
  provider, and the real ones are tested against recorded JSON responses, so no
  test needs the network.
- **One server and one database per Playwright worker.** A worker-scoped
  fixture starts its own app and database, which is why CI can run three
  workers. Tests in `scripts/` guard the setup: the retry rule, no fixed waits,
  every end-to-end file using the fixture.
- **A coverage diff before a test is deleted.** `scripts/coverage-diff.mjs`
  lists the source lines an end-to-end run covered that the replacing unit and
  component tests don't, and exits 1 if there are any. That let me move tests
  down a tier without losing coverage.

## Testing and releases

This is the pilot of the new CI layout from the
[Delivery](/projects/homelab/delivery/#ci-test-overhaul) page. The check is
`checks / build-and-test`: pull requests run on the check runner, pushes to
`main` on a GitHub-hosted one. The gate runs svelte-check, builds the tarball
once, runs 643 unit and component tests and then the end-to-end suite without
the `@nightly` tests against the unpacked tarball: 214 tests in 2.6 minutes in
the green push run of 2026-12-09 on a GitHub-hosted runner, on three workers
with one retry and a trace kept for every failure.
A nightly workflow runs the whole suite on the check runner.

A release is a tag. The workflow checks it, waits for the green CI run on that
commit, publishes the tested tarball without rebuilding it, with a checksum and
a provenance attestation, and opens the pin pull request in the Homelab repo.

## Runs on

The [homelab](/projects/homelab/), in its own LXC container behind nginx,
reachable over Tailscale. Its row in the
[catalog](/projects/homelab/catalog/#service-creative-archive) shows the release
it is pinned to.

## Status

Released as v0.3.0 on 2026-11-17, 6 releases since v0.1.0 on 2026-11-01. What
is missing:

- A ruleset. None is applied to `main` yet, so nothing makes a red check block
  a merge. A release still only publishes a commit whose CI run was green.
- Proof for the overhaul. The check fell from a median of 15.4 to 7.5 minutes,
  but on 7 runs from one afternoon. My target, an end-to-end step of at most
  400 seconds at the median, is judged over the next five merged pull
  requests, and only two have merged. The Delivery page has the numbers and
  their limits.
- HEIC uploads. They are rejected since 0.2.0; the other six image formats
  work.
