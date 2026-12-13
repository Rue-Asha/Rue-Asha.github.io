---
name: Homelab
summary: One Proxmox host at home runs five of my web apps, each in its own container, declared in Terraform, configured by Ansible and deployed by merging to main.
year: 2026
type: Infrastructure automation
tools:
  - Proxmox VE
  - Terraform
  - Ansible
  - GitHub Actions
  - Tailscale
  - nginx
repo: https://github.com/Rue-Asha/Homelab-Managment
featured: true
verified: 2026-12-09
related:
  - /writing/tailscale-subnet-router/
  - /writing/my-own-ai-workflow/
---

I built five small web apps for myself, and they needed somewhere to run. I
wanted them at home rather than in the cloud, reachable from my phone but not
from the internet, and I am the only person who will ever operate them. With
nobody to review a change or notice a skipped step, the setup has to do that
itself.

That led to a handful of decisions, each recorded with the options I turned
down under [Decisions](/projects/homelab/decisions/): one LXC container per
app on a single Proxmox host, Terraform for the guests and Ansible for
everything inside them, two self-hosted runners that keep checking apart from
deploying, Terraform applies only after I approve them, and app releases that
reach production through a pull request that merges itself once its checks
pass.

## Results

- **84 runs of the deploy workflow** since continuous deployment started on
  2026-10-04, 71 of them green; a green run takes 125 s at the median
  (measured 2026-12-09).
- **17.6 minutes from release tag to running app**, the median over 32 app
  releases from pushing the tag to the finished deploy. Of that, the deploy
  after the pin merge takes a median 133 s; the rest is the release workflow
  and the checks on the pin pull request (measured 2026-12-09).
- **1 rollback in 84 runs, and that one was a test.** Every app deploy ends
  with a smoke check that rolls back to the previous release when it fails. It
  fired once, on a deliberately broken deploy on 2026-10-04; no run rolled back
  unplanned (measured 2026-12-09).
- **Creative-Archive pull-request checks down from 15.4 to 7.5 minutes**
  (median) after a CI test overhaul. These are early numbers: 7 runs on 5 pull
  requests in one afternoon, 2 of the runs red, and the full end-to-end suite
  now runs nightly instead, so before and after don't cover the same tests. The
  [Delivery](/projects/homelab/delivery/) page has the rest
  (measured 2026-12-09).

## How it fits together

[![Container view of the homelab. On one Proxmox host: a check runner that runs pull-request checks for GitHub; a deploy runner that applies Terraform after my approval and deploys the app guests with Ansible over SSH; five app guests, each with nginx, a Node app and SQLite; the Tailscale router, which proxies HTTPS from my devices to each app's nginx; and Pi-hole for DNS.](c4-container.svg)](c4-container.svg)

A change to the homelab starts as a pull request. A picker job decides whether
the check runner or a GitHub-hosted runner runs its checks; it executes code from pull requests, so it holds no credentials and
its firewall keeps it away from the guests and the Proxmox host. A ruleset
blocks the merge until every required check is green, and it has no bypass,
for me included.

The merge starts the deploy workflow on the deploy runner, which holds the
credentials and only ever runs code that is already on `main`. When the change
touches Terraform it plans, waits for my approval and applies exactly that
plan; then it runs the Ansible playbooks of the services the change affects.
Every app playbook ends with a smoke check and rolls back to the previous
release if the check fails.

App releases take the same road. Tagging a release in an app repository opens
a pull request in the homelab repository that moves the app's pinned version,
and it merges itself once its checks are green. That merge is the deploy.

I reach the apps from my phone or laptop over Tailscale. The subnet router
publishes each app under an HTTPS name, and nginx on every app guest turns away
requests that do not come through the router.

## Stack

| Tool | Purpose |
| --- | --- |
| Proxmox VE | The one host. Every service runs in its own LXC container on it. |
| Terraform | Declares what the Proxmox API owns: which guests exist, their size and their network. |
| Ansible | Configures everything inside a guest and rolls out app releases; secrets stay encrypted with Ansible Vault. |
| GitHub Actions | Pull-request checks on a runner with no credentials, deploys on a runner that holds them, both in the home network. |
| Rue-Asha/ci | Reusable workflows: the security baseline every repository calls, and the version bump a release triggers. |
| nginx and systemd | Reverse proxy and process supervisor on each app guest, in place of Docker. |
| Node.js and SQLite | Runtime and storage of the five SvelteKit apps, one database file per app, backed up every night. |
| Tailscale | Reaching the apps from my devices with HTTPS names, without opening anything on the home router. |
| Pi-hole | DNS filtering for the home network. |

## Read more

- [Architecture](/projects/homelab/architecture/): goals, constraints, the
  context, the deployment view and the risks I know about.
- [Delivery](/projects/homelab/delivery/): how a change travels from a pull
  request to a running app, and the numbers behind it.
- [Security](/projects/homelab/security/): the shared security baseline,
  rulesets, runner isolation, secrets and network access.
- [Decisions](/projects/homelab/decisions/): the decisions behind the setup,
  each with its context, the options and the consequences.
- [Catalog](/projects/homelab/catalog/): every guest the homelab runs and the
  version each app is pinned to, from a snapshot of the repository.

## Evidence

These pages are written from the public repositories below, read on the date
shown under Verified. The numbers were measured once from the GitHub API; the
Delivery page names the method for each.

- [Rue-Asha/Homelab-Managment](https://github.com/Rue-Asha/Homelab-Managment):
  the Terraform and Ansible for all of the above.
- [Rue-Asha/ci](https://github.com/Rue-Asha/ci): the shared security baseline
  and the release version bump.
- [deploy.yml](https://github.com/Rue-Asha/Homelab-Managment/blob/main/.github/workflows/deploy.yml):
  a merge to `main` planned, approved, applied and deployed.
- [ci.yml](https://github.com/Rue-Asha/Homelab-Managment/blob/main/.github/workflows/ci.yml):
  the merge verdict, run on the check runner.
- [proof.sh](https://github.com/Rue-Asha/Homelab-Managment/blob/main/scripts/proof.sh):
  every check, shared by the pre-commit hook and CI.
- [security-baseline.yml](https://github.com/Rue-Asha/ci/blob/main/.github/workflows/security-baseline.yml)
  and [bump-pin.yml](https://github.com/Rue-Asha/ci/blob/main/.github/workflows/bump-pin.yml):
  the two shared workflows.
