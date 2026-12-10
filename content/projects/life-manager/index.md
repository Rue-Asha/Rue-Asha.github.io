---
name: Life Manager
summary: A weekly-sprint planner for the parts of my life, with one backlog, a review that closes every week and a Today view.
year: 2026
type: Planning app
tools:
  - SvelteKit
  - TypeScript
  - SQLite
  - Playwright
repo: https://github.com/Rue-Asha/Life-Manager
verified: 2026-12-09
related:
  - /projects/homelab/
  - /projects/homelab/delivery/
  - /projects/homelab/decisions/version-pin-prs/
---

## Problem

I need to know what matters today, plan a week in minutes and capture a todo
in seconds, across health, uni, job and home. A sprint here is a fixed
Monday-to-Sunday week, and its review is mandatory: before the next sprint
starts, every open item gets a decision. It is for one person, with no login,
on a LAN or VPN.

## What it does

- Keeps one backlog and one sprint with a planning step and a review that asks
  for a decision on every open item: carry over, back to the backlog or drop.
- Shows Today, the week, a board, a month calendar and one page per aspect. A
  quick add for a new todo is one tap away from every screen.
- Groups everything by aspect, each with its own colour and icon, and adds
  recurring weekly rules, a uni hub (semesters, classes, exams, grades) and IT
  projects beside the todos.
- Pushes planned todos, recurring rules and exams one way to Proton Calendar,
  one calendar per aspect, when the `proton` CLI is configured.
- Has its own phone interface with a pill bar, not a squeezed desktop one.

## Stack

| Tool | Why |
| --- | --- |
| SvelteKit with adapter-node | One process serves the pages and takes the form posts; `node build` is the whole server. |
| SQLite through `node:sqlite` | One database file and no driver to install, only Node 22.5 or newer. |
| marked | The only runtime dependency, for the Markdown notes. |
| `proton` CLI | Does the Proton login and the calendar calls. The app only reads its session and never logs in itself. |
| Vitest and Playwright | Unit tests next to the code, an end-to-end suite against the built app. |

## Technically interesting

- **The Proton sync is a reconciler.** The app derives the calendar it wants
  from the database, stores a hash of the event content it last pushed for
  every item, and pushes only what differs. An item whose call fails is marked
  with the CLI's error line and the pass goes on with the rest.
- **Test hooks instead of mocks.** With `LM_TEST` set, the server has routes
  that reset and seed the database and set the clock, and a fake `proton` CLI
  stands in for the real one. Without the flag those routes answer 404, so the
  end-to-end suite runs against the real server with a fixed date.
- **The tested tarball is the released one.** `npm run package` builds the app
  once, the gate runs the end-to-end suite against the unpacked tarball, and
  the release publishes that same file.

## Testing and releases

The check is `ci / ci`: pull requests run on the check runner, pushes to `main`
on a GitHub-hosted one. The gate runs svelte-check, builds the tarball once,
runs 366 unit tests and then 489 end-to-end tests against the unpacked tarball,
about 10 minutes in the green push run of 2026-12-09. It is the old layout from
the [Delivery](/projects/homelab/delivery/#ci-test-overhaul) page: the whole
suite on every pull request, on one worker, with no retry and no nightly run.

A release is a tag. The workflow checks it against `package.json` and the green
CI run on that commit, publishes the tested tarball with a checksum and a
provenance attestation, builds a container image from that tarball and opens
the pin pull request in the Homelab repo. The ruleset on `main` requires
`ci / ci` and the three security-baseline checks, with no bypass.

## Runs on

The [homelab](/projects/homelab/), in its own LXC container behind nginx,
reachable over Tailscale. Its row in the
[catalog](/projects/homelab/catalog/#service-life-manager) shows the release it is
pinned to. The homelab installs the tarball, not the container image.

## Status

Released as v0.11.0 on 2026-11-25, 16 releases since v0.1.0 on 2026-10-04.
What is missing:

- Without a configured protocol header or origin, every form post over plain
  http gets a 403, and the app shows no warning for it. The README documents
  the setting.
- The Proton sync can't log in on its own. When Proton asks for a CAPTCHA or
  the session expires, I log in again on the server.
- It is still on the old CI layout, so the end-to-end step is the slow part of
  every pull request.
