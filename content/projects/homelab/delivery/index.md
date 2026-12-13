---
title: Delivery
summary: How a change reaches a running app, through two runners, approval-gated applies and pinned releases.
order: 2
verified: 2026-12-13
related:
  - /projects/homelab/security/
  - /projects/homelab/decisions/self-hosted-runners/
  - /projects/homelab/decisions/apply-behind-approval/
  - /projects/homelab/decisions/version-pin-prs/
  - /projects/homelab/decisions/ci-test-overhaul/
---

Until October 2026 a deploy was a playbook I started from my laptop, and
nothing checked afterwards that the service had come back. Since 2026-10-04 a
merge to `main` of the
[Homelab repo](https://github.com/Rue-Asha/Homelab-Managment) is the deploy:
required checks decide whether a change may merge, a runner inside the LAN
rolls it out, and every app checks itself through its reverse proxy and rolls
back when it doesn't answer. An app release needs one thing from me, the tag.

## Two runners

Both runners are guests on the homelab, and they are built the opposite way
round: the one that runs code from pull requests holds nothing, and the one
that holds the keys never runs code from a pull request.

|              | Check runner                                                         | Deploy runner                                                                      |
| ------------ | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Runs         | the pull request checks of the six repos, when the picker allows it | `deploy.yml` of the Homelab repo, nothing else                                     |
| Started by   | pull requests, pushes to the Homelab repo's `main`, one nightly run  | a push to `main` or a manual run, and only from `main`                             |
| Holds        | no credentials                                                       | the deploy key, its own Proxmox API token, the vault password, the Terraform state |
| Can reach    | DNS and web traffic to the internet; no guest, not the hypervisor    | the guests over SSH, the Proxmox API, web traffic to the internet                  |
| Runner label | `homelab-check`                                                      | `homelab-deploy`                                                                   |

GitHub has no account-wide runners for a personal account, so the check runner
is one guest with one runner instance per repository, each as its own user
without sudo, and a root-owned hook empties the workspace before every job. It
is persistent rather than ephemeral, because an ephemeral runner would need a
registration credential on the box. Since the box holds nothing and reaches
nothing, the worst a malicious job could do there is leave something behind
for the next job and fake a green check. Workflow runs from outside
contributors need my approval in every repo, and a check in the Homelab repo
fails any of its workflows that pairs an untrusted trigger, such as a pull
request, with a self-hosted runner other than the check runner.

## Picking the runner

The check runner has four cores, and two full end-to-end suites at once timed
out on it while each passed alone in 9 to 13 minutes. So a pull request
doesn't go to it by default. Each of the six repos starts its checks with a
`pick` job from
[`picker.yml`](https://github.com/Rue-Asha/ci/blob/main/.github/workflows/picker.yml)
in `Rue-Asha/ci`, and the heavy jobs run on whatever runner it returns: the
check runner, or a GitHub-hosted one.

It picks the check runner only if all of these hold:

- fewer `homelab-check` jobs are busy or queued across the six repos than the
  limit, which is 1 by default;
- the calling repo's own runner is online and idle, and no job of that repo is
  already waiting for it;
- the pull request has credentials, which Dependabot and fork pull requests
  don't;
- a second count right after the decision still stays under the limit.

Anything else, including a failed or slow API call, sends the checks to
GitHub-hosted, and the job summary says why, for example
`homelab cap reached: 1/1 busy`. The pick job itself always ends green, and the
checks fall back to hosted if it is lost. It runs on its own small runner, reads
only runner and run state through a GitHub App with Actions and Administration
read access, and never checks out the caller's code. The security baseline and
the release workflows don't use it and always run hosted.

The limit is soft. A pick only becomes visible to the others once its check job
has the label, so two picks that start within the same few seconds can both
pass. A random wait of up to 15 seconds and the second count narrow that
window; neither closes it. It has happened once with two pull requests, and
both runs were green. A real lock on the check runner is not built.

App release builds use neither. The tarball that gets deployed is built and
tested by the push to `main` on a GitHub-hosted runner, so nothing that ships
has passed through the box that runs pull request code. Details:
[check runner](https://github.com/Rue-Asha/Homelab-Managment/blob/main/docs/check-runner.md),
[deploy runner](https://github.com/Rue-Asha/Homelab-Managment/blob/main/docs/deploy-runner.md).

## From pull request to deploy

A change to the Homelab repo itself goes through five steps.

1. **Checks.** [`ci.yml`](https://github.com/Rue-Asha/Homelab-Managment/blob/main/.github/workflows/ci.yml)
   runs on the check runner for every pull request and every push to `main`.
   It calls `scripts/proof.sh --all`, the same script the commit hook runs:
   Terraform formatting, validation, tflint and checkov, ansible-lint and a
   syntax check of the playbooks, plus the repo's own checks and fixture
   tests. Beside it runs the
   [shared security baseline](/projects/homelab/security/#shared-security-baseline).
   CI gets a dummy vault password and a placeholder SSH key and never reaches
   a guest.
2. **Merge.** The ruleset on `main` requires all four checks green on a branch
   that is up to date with `main`, and nobody can bypass it, me included.
3. **Plan.** The merge starts
   [`deploy.yml`](https://github.com/Rue-Asha/Homelab-Managment/blob/main/.github/workflows/deploy.yml)
   on the deploy runner. If `terraform/` changed, the `plan` job plans and
   prints only `address action` lines, because the logs are public. A check
   refuses any plan that would destroy or replace the deploy runner, which
   holds the state.
4. **Apply, behind approval.** The `apply` job waits in the `infrastructure`
   environment until I approve it, then applies exactly the saved plan.
   Terraform refuses it if the state moved in between.
5. **Deploy.** The `deploy` job maps the pushed commits, plus any guest the
   apply just created, to the service playbooks they affect
   ([`deploy-targets.sh`](https://github.com/Rue-Asha/Homelab-Managment/blob/main/scripts/deploy-targets.sh))
   and runs each one in full. Every app playbook ends with the smoke check
   described in the next section.

One concurrency group covers the whole workflow, so an infrastructure change
and a service change never overlap, and a second merge waits for the first
deploy instead of cancelling it. A change that only touches Ansible never
waits for me. If the deploy runner is down, every step is still a plain
playbook run that I can start from my workstation, with the same smoke check
and rollback.

## From release to running app

The five apps live in their own repositories and are released by tag. The
Homelab repo pins each app to a version in that app's host variables, and a
release moves the pin by itself.

[![The release path. I push a release tag. On a GitHub-hosted runner the app's release workflow waits for the green CI run on that commit, publishes the tested tarball and opens a pin PR in the Homelab repo. On the check runner the required checks pass and the PR merges itself. On the deploy runner the app's playbook runs, and a smoke check through the reverse proxy either keeps the new release or rolls back to the previous one.](delivery-flow.svg)](delivery-flow.svg)

- **Tag.** The app's
  [`release.yml`](https://github.com/Rue-Asha/Creative-Archive/blob/main/.github/workflows/release.yml)
  checks that the tag matches the version in `package.json` and waits for the
  CI run of that commit's push to `main` to finish green. It then publishes
  the tarball that run built and tested, with a checksum and a provenance
  attestation. Nothing is rebuilt after the tests.
- **Pin PR.** The `bump` job calls
  [`bump-pin.yml`](https://github.com/Rue-Asha/ci/blob/main/.github/workflows/bump-pin.yml)
  from `Rue-Asha/ci`. It sets the app's version pin in the Homelab repo to the
  tag, opens a pull request as a GitHub App, so that the Homelab CI runs on
  it, and turns on auto-merge. The pin only moves up: an older tag opens
  nothing, and a newer release closes an older bump PR that is still open.
- **Auto-merge.** GitHub merges the PR as soon as the four required checks are
  green. The PR changes one line of Ansible variables, so there is no plan, no
  apply and no approval.
- **Deploy and smoke check.** The merge deploys like any other. The app's
  playbook installs the new release, then requests the app through the reverse
  proxy on its guest, with retries.
- **Rollback.** If no success status comes back, the role points the app back
  at the release that was active before the run, restarts it and fails the
  run. A first deploy, with nothing to go back to, just fails.

From tag to running app takes a median of 17.6 minutes over 32 releases (see
[Numbers](#numbers)). Taken as medians of their own, about 14.5 minutes of
that pass before the pin PR merges, and for the apps with heavy end-to-end
suites most of it is the release waiting for the CI run on the tagged commit.
From the merge to the finished deploy takes about 2 minutes. The rollback has
fired once, on 2026-10-04, when I merged a deliberately broken change to prove
that it works; the run data shows no other. The flow is written down in
[`docs/release-bump.md`](https://github.com/Rue-Asha/Homelab-Managment/blob/main/docs/release-bump.md)
and the
[continuous deployment spec](https://github.com/Rue-Asha/Homelab-Managment/blob/main/openspec/specs/continuous-deployment/spec.md).

## CI test overhaul

The slow part of every app pipeline was its own end-to-end suite. In
Creative-Archive the end-to-end step took about 90 % of a pull request check,
which had a median of 15.4 minutes and 47.2 minutes at p90. A red run couldn't
be told from a flake: no retries, no trace, one Playwright worker, fixed waits.
The suites had been written by the agent from spec scenarios, and many tests
checked CSS, geometry, animation timing or screenshots instead of behaviour.

I overhauled one repo first,
[Creative-Archive](/projects/creative-archive/), as the pilot
([PR #17](https://github.com/Rue-Asha/Creative-Archive/pull/17), merged
2026-12-09), and wrote its
[scope](https://github.com/Rue-Asha/Creative-Archive/blob/main/openspec/changes/archive/2026-12-09-ci-test-overhaul/proposal.md)
so that the other four apps could follow as changes of their own, which they
have.

- **Diagnosis first.** In CI a failed test is retried once and keeps its
  trace, and a red run uploads the report. A test that passes on retry shows
  as flaky instead of red.
- **One project per test.** Most tests used to run on both the phone and the
  desktop project. Now desktop is the default, `@phone` and `@both` opt in,
  and a guard test fails a test that needs the phone but isn't tagged.
- **Behaviour over pixels.** The CSS, layout and motion tests gave way to one
  overflow check on phone and desktop and axe accessibility checks on the core
  pages.
- **One server and database per worker.** A worker-scoped fixture starts its
  own app server and SQLite database, so CI runs three workers instead of one.
- **No fixed waits.** Every `waitForTimeout` and `networkidle` became an
  assertion that waits for the thing it checks.
- **A component tier.** Tests moved down to component tests with
  `vitest-browser-svelte`, or to server and unit tests. An end-to-end file was
  deleted only after its replacement was green and coverage showed no loss.
- **Tiers and a nightly run.** `@smoke` marks the critical journeys and
  `@nightly` the long matrix tests. Pull requests and pushes skip `@nightly`;
  [`nightly.yml`](https://github.com/Rue-Asha/Creative-Archive/blob/main/.github/workflows/nightly.yml)
  runs everything, on the check runner when the picker allows it.

The check is now called `checks / build-and-test`, and the release path stayed
as it was: the push to `main` still builds and tests the tarball that
`release.yml` publishes.

After the merge the check's median dropped from 15.4 to 7.5 minutes, and the
end-to-end step's from 821 to 281 seconds. The after numbers are thin: they
come from 7 check runs on 5 pull requests on one afternoon, three of them open
Dependabot PRs whose checks re-ran on the new layout, and 2 of the 7 runs were
red. They also measure something different: the full end-to-end suite,
`@nightly` included, now runs only in the nightly workflow, not on pull
requests. The target I set is for the end-to-end step, not the whole check: a
median of at most 400 seconds over the next five merged pull requests. The
step is under that so far, but only two of those five pull requests have
merged, so the target can't be judged yet.

Life-Manager, Notes-Archive, Rues-Arcade and Rues-Cooking-Hub followed. All
five apps now call the same `checks / build-and-test`, run three workers with
one retry in CI, keep `@nightly` tests out of pull requests and have a nightly
workflow of their own. The renamed check is in every ruleset (see
[Rulesets](/projects/homelab/security/#rulesets)). I haven't re-measured the
other four, so the numbers above are still the pilot's alone.

## Numbers

Measured once on 2026-12-09 from the GitHub API, read-only, each value with
its method.

- **Deploy runs since CD started:** 84 runs of `deploy.yml` from 2026-10-04 to
  2026-12-09, 71 green, 12 red and 1 cancelled; median 125 seconds over the
  green runs, p90 228 seconds; runs that only planned and skipped the deploy
  count too; measured 2026-12-09; method: every run in the range from the
  GitHub API, duration from the start of the run to its last update, median
  over the successful runs.
- **Release tag to finished deploy:** median 1056.5 seconds (17.6 minutes) over
  32 releases tagged from 2026-10-07 to 2026-11-25, p90 1776 seconds; 1036
  seconds without one release whose pin PR stayed open for about 44 hours;
  measured 2026-12-09; method: from the start of the app's release run (the tag
  push) to the end of the green deploy run on the pin PR's merge commit; 12 of
  44 releases couldn't be paired that way and are left out.
- **Creative-Archive pull request check, before the overhaul:** median 924.5
  seconds (15.4 minutes), p90 2834 seconds (47.2 minutes), end-to-end step
  median 821 seconds, over 20 check runs on 16 PRs from 2026-11-01 to
  2026-12-06; measured 2026-12-09; method: the check job's duration from the
  jobs API, queue time left out, failed runs counted.
- **Creative-Archive pull request check, after the overhaul:** median 447
  seconds (7.5 minutes), end-to-end step median 281 seconds, over 7 check runs
  on 5 PRs on the afternoon of 2026-12-09; 2 of the 7 runs were red, 3 of the 5
  PRs are open Dependabot PRs; measured 2026-12-09; method: as before,
  counting only runs of the new check created after the overhaul merged.
- **Rollbacks:** 1, the deliberate test on 2026-10-04; none of the other 11 red
  deploy runs rolled back, though the log of one of them can no longer be read;
  measured 2026-12-09; method: count the red `deploy.yml` runs whose log
  contains the role's "Rolled back to" message.

## Known gaps

- **The pilot isn't proven yet.** Its after numbers are one afternoon and five
  pull requests, three of them Dependabot re-runs, and the target can't be
  judged until five pull requests have merged after the overhaul. The other
  four apps have no before and after numbers at all.
- **The cap is soft.** Picks in the same few-second window can both get the
  check runner, and there is no lock on the box yet.
- **One shared check runner.** All runner instances on it share one network.
  Each hands its jobs a port of their own, but the ports are only one apart,
  so a suite that starts a server per worker runs into the next repo's port.
  Creative-Archive moves its own range out of the way; the fix belongs in the
  runner's role and isn't done.
- **Base configuration runs by hand.** The playbooks for the two runners and
  the Tailscale subnet router run from my workstation, not on merge. For the
  deploy runner that can't change: a deploy that restarted its own runner would
  kill the job running it.
- **A smoke check is one request.** It proves the new release starts and
  answers through the proxy, not that its features work.
