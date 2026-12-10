---
name: Rues Arcade
summary: Seven party games for one shared phone or laptop, built on a small game engine with demos, a content editor and saved sessions.
year: 2026
type: Party-game app
tools:
  - SvelteKit
  - TypeScript
  - SQLite
  - Playwright
repo: https://github.com/Rue-Asha/Rues-Arcade
verified: 2026-12-09
related:
  - /projects/homelab/
  - /projects/homelab/delivery/
  - /projects/homelab/decisions/version-pin-prs/
---

## Problem

Party games for one shared device, a phone or laptop passed around the table.
My first version worked, but every game was a page of 900 to 1150 lines mixing
UI, state and persistence, with four separate lobbies, duplicated content
editors and no tests, and nobody could learn a game inside the app. This is the
rebuild, on an engine that keeps rules, state and screens apart.

## What it does

- Offers seven games: Imposter, Wavelength (cooperative or versus), Codes, What
  Rhymes with Duck, Most Likely To, Family Feud and Blood on the Clocktower.
  Charade is a greyed-out "Bald verfügbar" tile, not a game yet.
- Draws every lobby from one shared roster of players.
- Gives each game an explanation, a guided demo with a coach tip per step, and
  a content editor ("Inhalte") that lists, adds, edits and bulk-imports entries.
  A game that needs content won't start without enough of it.
- Saves a running session after every action and resumes it after a reload.
- Plays synthesised sound effects with a mute the device remembers. The
  interface is in German.

## Stack

| Tool | Why |
| --- | --- |
| SvelteKit 3 with adapter-node | Pages, form posts and the content API in one `node build` server. |
| SQLite through `node:sqlite` | Word lists, spectra, prompts and players in one file, with forward-only migrations applied at start. |
| TypeScript | A game is one typed `GameDef` with `init`, `reduce` and `phase`, so the compiler checks every game against the same contract. |
| Vitest and Playwright | Unit tests next to the code, end-to-end tests in a phone and a desktop project. |

It declares no runtime dependencies.

## Technically interesting

- **A game is a pure reducer.** Each game is `(state, action) → state`, and its
  seeded random generator lives inside the state. The same players, content,
  seed and actions give the same state, and a saved session is that state
  serialised.
- **Demos run on the real engine.** A demo is a script of actions played
  through the game's own reducer with a committed fixture and fixed players. It
  has to reach every outcome branch, and a branch the fixture can't reach is
  reached by changing the seed, never by faking state. The demo's opening state
  is also the shape a saved session is checked against before it resumes.
- **The old content comes in once, safely.** The importer opens the old
  database read-only, prints one line per table and adds nothing twice when it
  runs again.

## Testing and releases

The check is `ci / ci`: pull requests run on the check runner, pushes to `main`
on a GitHub-hosted one. The gate runs svelte-check with warnings as failures,
builds the tarball once, runs 499 unit tests and then the end-to-end suite
against the unpacked tarball: 902 passed and 44 skipped in 16.4 minutes on
2026-12-09, in a phone project (390 by 844, touch) and a desktop one (1280 by
800). It is the old layout from the
[Delivery](/projects/homelab/delivery/#ci-test-overhaul) page, with no retry and
no nightly run.

A release is a tag. The workflow checks it against `package.json` and the green
CI run on that commit, publishes the tested tarball with a checksum and a
provenance attestation, builds a container image from that tarball and opens
the pin pull request in the Homelab repo.

## Runs on

The [homelab](/projects/homelab/), in its own LXC container behind nginx,
reachable over Tailscale. Its row in the
[catalog](/projects/homelab/catalog/#service-rues-arcade) shows the release it is
pinned to. The homelab installs the tarball, not the container image.

## Status

Released as v0.7.4 on 2026-11-16, 13 releases since v0.1.0 on 2026-10-05. What
is missing:

- Charade, the one announced game.
- A required check. The ruleset on `main` asks for a pull request but not for
  `ci / ci`, so a red pull request can still merge.
- The new CI layout. The end-to-end step is about 16 of the 17 minutes a run
  needs.
