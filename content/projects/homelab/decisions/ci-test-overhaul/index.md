---
title: CI test overhaul, piloted in Creative-Archive
summary: Creative-Archive, as the pilot for all five apps, moves tests down to a component tier, makes its end-to-end suite parallel and diagnosable, and runs the long tests nightly.
status: accepted
date: 2026-12-09
verified: 2026-12-13
related:
  - /projects/homelab/delivery/
  - /projects/homelab/decisions/self-hosted-runners/
  - /projects/creative-archive/
---

## Context

The end-to-end suites slowed every app's CI. In Creative-Archive they took
about 90 % of a pull-request check: a median of 15.4 minutes, 47.2 at p90 (20
runs on 16 PRs from 2026-11-01 to 2026-12-06, measured 2026-12-09). A red run
couldn't be told from a flake: no retries, no trace, one worker, fixed waits.
The agent had written the suites from spec scenarios, I had never reviewed
them, and many tests checked CSS, geometry, animation timing or screenshots,
not behaviour.

## Options considered

- **All five apps at once.** The same untried fix five times over; I capped
  the work at two changes in progress and picked one pilot.
- **Separate static, unit and end-to-end jobs.** One to three minutes faster,
  not worth handing the build from job to job.
- **Only `@smoke` tests on pull requests.** What I asked for first, and too
  thin until the component tier carries the logic.
- **Move the CSS and motion tests down a tier.** Then only throw-away tests
  could have gone, so I removed them, each with a reason.

## Decision

[PR #17](https://github.com/Rue-Asha/Creative-Archive/pull/17), merged on
2026-12-09, changed the tests and nothing in the app
([scope](https://github.com/Rue-Asha/Creative-Archive/blob/main/openspec/changes/archive/2026-12-09-ci-test-overhaul/proposal.md)).
A failed test retries once in CI and keeps its trace, a test runs on one
device size unless tagged for both, every worker gets its own server and
database, and fixed waits became assertions. Tests moved down to a component
tier with `vitest-browser-svelte`, an end-to-end file going only once its
replacement was green and coverage showed no loss. Pull requests skip
`@nightly`; a
[nightly workflow](https://github.com/Rue-Asha/Creative-Archive/blob/main/.github/workflows/nightly.yml)
runs everything.

## Consequences

- The check's median fell to 7.5 minutes and the end-to-end step's from 821
  to 281 seconds, on thin numbers: 7 runs on 5 PRs in one afternoon, three of
  those PRs Dependabot's, 2 runs red, and a smaller suite, since `@nightly` no
  longer runs on pull requests (measured 2026-12-09).
- My target, an end-to-end step median of at most 400 seconds over the next
  five merged PRs, can't be judged yet: two have merged.
- A regression only a `@nightly` test catches shows up the next morning.
- The four other apps followed, and every ruleset now requires the renamed
  check. I haven't re-measured them, so the numbers above stay the pilot's.
- Which runner a check gets is decided per pull request by the
  [picker](/projects/homelab/delivery/#picking-the-runner), so run times also
  depend on whether it sent the run to the check runner or to GitHub-hosted.
