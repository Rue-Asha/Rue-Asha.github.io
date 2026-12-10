---
title: One shared security-baseline repo
summary: Workflow lint, secret scan and dependency review live in one public reusable workflow that every repo calls, pinned to a full commit SHA.
status: accepted
date: 2026-10-04
verified: 2026-12-09
related:
  - /projects/homelab/security/
  - /projects/homelab/delivery/
  - /projects/homelab/decisions/agent-hooks-over-prose/
---

## Context

On 2026-10-04 the Homelab repository got CI, and the apps were next. The
controls this site's publish workflow applied by hand, actions pinned to commit
SHAs, explicit permissions and no `pull_request_target`, were about to be
needed in three repositories and soon in more. Keeping three copies honest
looked more expensive than writing the checks once.

## Options considered

- **A copy in each repository.** Simplest to start, and every copy drifts.
- **The `.github` special repository.** For organisations it holds workflow
  templates, but it gives a personal account nothing to call.
- **The scanners' marketplace actions.** Less to write, and more third-party
  code running with the workflow's token.
- **Renovate to keep the pins current.** Dependabot is built in, needs no app
  installed, and updates SHA-pinned workflow references too.

## Decision

A public repository, [Rue-Asha/ci](https://github.com/Rue-Asha/ci), holds
[`security-baseline.yml`](https://github.com/Rue-Asha/ci/blob/main/.github/workflows/security-baseline.yml)
with three jobs: `workflow-lint` (actionlint and zizmor), `secret-scan`
(gitleaks over the full history) and `dependency-review` on pull requests. The
scanners are release binaries checked against pinned SHA-256 sums. Every
repository calls it pinned to a full commit SHA with the version as a comment,
and a ruleset can then require the three jobs by name
([design](https://github.com/Rue-Asha/Homelab-Managment/blob/main/openspec/changes/archive/2026-10-04-ci-homelab/design.md)).

## Consequences

- A fix to the baseline reaches each repository as one Dependabot pull
  request. Notes-Archive is the exception: it has no Dependabot config for
  GitHub Actions yet, so its pin moves only when I edit it.
- The rule that actions are pinned to SHAs lives in the baseline, where a
  caller can't loosen it.
- Job names are an interface: rulesets match them exactly, so renaming a job
  is a major version.
- The pins drift on purpose. On 2026-12-09 Homelab is on v1.2.0, the five apps
  on v1.1.0 and this site on v1.0.0, and moving up is a merge I choose.
- Dependabot doesn't update the scanner binaries; version and checksum are
  bumped by hand.
- The baseline only blocks a merge where a ruleset requires it, and three app
  repositories don't enforce theirs yet.
