---
title: Version-pin PRs with auto-merge
summary: Each app release moves its pinned version through a pull request that merges itself once the checks pass, instead of a hand edit or a guest tracking the latest release.
status: accepted
date: 2026-10-05
verified: 2026-12-09
related:
  - /projects/homelab/delivery/
  - /projects/homelab/catalog/
  - /projects/homelab/decisions/apply-behind-approval/
---

## Context

Every app has been deployed at a pinned version since the repository's first
commit: one line per app in its Ansible host variables. Releasing an app meant
tagging it, then editing that line in the Homelab repository, opening a pull
request and merging it. The edit was mechanical and easy to forget.

## Options considered

- **Let each guest track the latest release.** No edit at all, but git would no
  longer say what runs, and a release would skip the Homelab checks and the
  deploy run with its smoke check.
- **Keep editing the pin by hand.** It works until I forget one.
- **A bot opens the pull request and I merge it.** The default the agent
  suggested; one click per release, and every release waits for me.
- **A Renovate-style bot that also proves the diff is one line.** Safer, and
  out of scope for a change I gave one evening.

## Decision

Since 2026-10-05 an app's release workflow ends with a `bump` job that calls
[`bump-pin.yml`](https://github.com/Rue-Asha/ci/blob/main/.github/workflows/bump-pin.yml)
from Rue-Asha/ci. It sets the pin to the new tag on a branch for that tag,
opens the pull request as a GitHub App, so that the Homelab CI runs on it, and
turns on squash auto-merge. The pin only moves up, and a newer release closes
an older bump pull request that is still open. The merge is the deploy
([flow](https://github.com/Rue-Asha/Homelab-Managment/blob/main/docs/release-bump.md)).

## Consequences

- A release needs one thing from me, the tag. 32 of the 44 app releases so far
  went from tag to finished deploy this way, in a median of 17.6 minutes
  (measured 2026-12-09).
- A compromised app repository or App key can deploy by changing one line. The
  App can only write to the Homelab repository and Terraform still needs my
  approval, but no check confirms that a bump touches only its pin.
- After a rollback the pin on `main` names a release the guest no longer runs.
  I accepted that; it was no different with pins edited by hand.
- The ruleset wants branches up to date, so a bump that falls behind `main`
  waits until someone updates it.
