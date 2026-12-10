---
title: Architecture
summary: What the homelab has to do, what it talks to, what it is built from, where each piece runs, and the risks I know about.
order: 1
verified: 2026-12-09
related:
  - /projects/homelab/delivery/
  - /projects/homelab/security/
  - /projects/homelab/catalog/
  - /writing/tailscale-subnet-router/
---

This page follows a trimmed-down arc42: the goals and constraints first, then
the system from the outside, then from the inside, then what I know is weak.
The container diagram it refers to is on the [overview](/projects/homelab/).

## Goals and constraints

What the homelab has to do:

- Run my apps at home, reachable from my own devices and from nowhere else.
- Let no change reach a guest without passing the same checks, whether I make
  it, a dependency bot does or an AI agent does.
- Take a broken release back out by itself instead of waiting for me to notice.
- Be rebuildable from the repository: a guest is an entry in a file and a
  playbook, nothing I have to remember.

What it has to live with:

| Constraint | What follows from it |
| --- | --- |
| Solo | Nobody reviews my changes, so the checks have to be automatic, and the rules that guard `main` apply to me as well. |
| One host, one home network | One Proxmox host and one Terraform state. Nothing is exposed to the internet, and no port is opened on the home router. |
| No cloud | Nothing runs on rented servers. GitHub holds the code, the workflows and the release files; the jobs that touch the homelab run on runners inside it. |
| Everything as code | Terraform and Ansible describe every guest. Terraform provisioner blocks are banned, so configuring a guest always means running a playbook. |
| A personal GitHub account | Without an organisation there are no shared runner groups: a runner belongs to exactly one repository, so the check runner runs one instance per repository. |

## Context

[![Context view of the homelab. I send pull requests, release tags and approvals to GitHub and use the apps over Tailscale. The homelab opens every other connection itself: its runners fetch jobs from GitHub and the app guests fetch their releases there; the Tailscale router joins my tailnet and gets the HTTPS certificates; it pulls system packages and upstream DNS from the internet. Devices at home send their DNS lookups to Pi-hole.](c4-context.svg)](c4-context.svg)

Two neighbours matter most: GitHub, where every change and every release
starts, and Tailscale, through which I reach the homelab from outside. Both
connections are opened from inside the homelab. The runners ask GitHub for
work rather than GitHub calling in, the app guests download their releases
from it, and the Tailscale router keeps an outbound tunnel. That is why nothing
on the home router has to be opened.

## Solution strategy

- **Declare, don't configure.** Terraform owns what the Proxmox API owns,
  Ansible owns everything inside a guest, and nothing on a guest is changed by
  hand ([decision](/projects/homelab/decisions/terraform-provisions-ansible-configures/)).
- **One LXC container per app, no Docker.** Each app is a systemd service behind
  its own nginx, running a release file its CI built and tested
  ([decision](/projects/homelab/decisions/lxc-per-app/)).
- **A merge to `main` is the deploy.** A self-hosted runner in the home network
  plans, waits for my approval on Terraform changes and runs the affected
  playbooks ([runners](/projects/homelab/decisions/self-hosted-runners/),
  [approval](/projects/homelab/decisions/apply-behind-approval/)).
- **Releases move by pull request.** An app's version is pinned per guest, and a
  release tag opens the pull request that moves the pin
  ([decision](/projects/homelab/decisions/version-pin-prs/)).
- **CI decides, hooks only help.** The pre-commit hook and CI run the same
  script; a ruleset requires CI and the shared security baseline, with no
  bypass ([baseline](/projects/homelab/decisions/shared-security-baseline/),
  [agent hooks](/projects/homelab/decisions/agent-hooks-over-prose/)).
- **Private by default.** The apps answer only through the Tailscale router,
  under HTTPS names ([decision](/projects/homelab/decisions/tailscale-https/)).

## Building blocks

The [container diagram](/projects/homelab/) on the overview shows what runs.
In the repository it comes from these blocks, all of them in
[Rue-Asha/Homelab-Managment](https://github.com/Rue-Asha/Homelab-Managment):

- **Host catalogue** (`hosts.auto.tfvars`): every guest, its size and its
  network.
- **Terraform modules** (`terraform/modules/`): creating, resizing and
  removing containers and VMs.
- **Inventory** (`render-inventory.sh`): Ansible's view of the same guests,
  rendered from Terraform state and never committed.
- **Base configuration** (`01_BASE_CONFIGURATION/`): the first run on a fresh
  guest, both runners and the Tailscale router; run by hand.
- **Services** (`02_SERVICES/`): the five apps, Pi-hole and the apps' HTTPS
  names; run by every deploy that touches them.
- **Operations** (`00_OPERATIONAL/`): backing up and restoring the app
  databases.
- **Checks** (`proof.sh`): every check, for the pre-commit hook and CI alike.
- **Deploy selection** (`deploy-targets.sh`): which service playbooks a change
  affects.
- **Workflows** (`ci.yml`, `deploy.yml`): the merge verdict and the deploy.

The two reusable workflows every app calls, the security baseline and the
version bump, live in [Rue-Asha/ci](https://github.com/Rue-Asha/ci).

## Deployment view

Everything runs on one Proxmox host in my home network, as LXC containers made
from the same template. Nine guests, in five roles; the
[catalog](/projects/homelab/catalog/) lists each one:

| Role | What runs there | Network |
| --- | --- | --- |
| App guests (5) | nginx, one Node app under systemd, its SQLite file | Web requests only from the Tailscale router and itself |
| Pi-hole | Pi-hole, installed directly, no container runtime | Answers DNS for the home network |
| Tailscale router | Tailscale as subnet router, plus the apps' HTTPS names | Outbound tunnel to Tailscale; proxies to the app guests |
| Check runner | One GitHub runner per repository, six in all, with pinned check tools | Egress firewall: DNS and the internet, no guest, not the host |
| Deploy runner | The deploy runner, the Terraform state and the credentials | Egress firewall: DNS, SSH to the guests, the Proxmox API, the internet |

The Proxmox host itself runs the nightly backup job. The deploy runner reaches
its API with its own token, but holds no SSH key for it.

**Network.** All guests share one flat home network. Pi-hole is its DNS
filter, but the guests resolve through other servers, so a Pi-hole outage does
not stop a deploy. From outside, the Tailscale subnet router is the way in: it
advertises the home network to my devices over an outbound-only WireGuard
tunnel.

**HTTPS and the lockdown.** The router publishes each app as a Tailscale
Service with its own HTTPS name and proxies requests to the app's nginx;
Tailscale issues and renews the certificates, so the repository holds no
certificate handling. nginx on every app guest answers only the router and
itself and returns 403 to everyone else on the home network. If the router is
down, SSH to the guest is the way in. I tried Let's Encrypt certificates on
nginx first and reverted it a day later; the
[decision record](/projects/homelab/decisions/tailscale-https/) has why.

## Crosscutting concepts

### Backups

Each app keeps its data in one SQLite file. Every run of an app's playbook
takes a snapshot before the new release goes in, and a nightly job on the
Proxmox host pulls a daily snapshot from every app guest, checks it with an
integrity check and keeps the newest 14 daily and 10 pre-deploy snapshots per
database. The restore playbook snapshots the live database before it
overwrites it, so a restore can be undone too.

### Deploys that check themselves

Every app playbook ends by requesting the app through its own nginx, with
retries. If that fails after a new release was switched in, the playbook
points the app back at the previous release and restarts it, and the run
fails. The deploy only counts as done once the app answers.

### Security

The deploy runner holds the credentials a deploy needs and is the only runner
that can reach a guest. The check runner, which runs code from pull requests,
holds nothing and reaches nothing in the home network. Every repository calls
one shared security baseline (workflow lint, secret scan, dependency review),
pinned to a commit SHA. The [Security](/projects/homelab/security/) page has
the details.

### Agent gates

I work on the repository with an AI agent, and its rules are enforced by
hooks rather than written instructions. A git pre-commit hook runs the check
script over the staged files of every commit, mine or the agent's. An agent
hook asks me before anything that changes a real machine: a Terraform apply or
destroy, a playbook run without `--check`, and merging a pull request or
starting a workflow, since both deploy. CI stays the authority, because a
local hook can be skipped and a ruleset cannot.

## Risks and technical debt

- **One host, and the backups live on it.** The nightly job copies the app
  databases to the same Proxmox host they came from. There is no copy on
  another machine, and no backup of whole guests.
- **The Terraform state lives on one guest.** Only the deploy runner holds it.
  A copy reaches my workstation only when I run a script by hand, and a check
  refuses any plan that would destroy the runner. Losing it is recoverable by
  importing the guests again, by hand, one container at a time.
- **A failed backup raises no alert.** It shows up in the host's journal and
  in the list of failed services, and I only see it if I look.
- **The deploy runner can change the hypervisor.** Whoever can merge to `main`
  and pass my approval can change Proxmox through its API. I accepted that to
  avoid a second deploy runner; the limits are its own token and role, applies
  only from a saved plan, and the protected-host check.
- **One check runner for six repositories.** It is persistent, so a malicious
  job could leave something behind for the next one; since it holds and
  reaches nothing, the worst case is a wrong green check. When it is down, no
  pull request in the six repositories gets its checks, and in the three
  whose rulesets require them the merge waits.
- **Not every app repository enforces its checks yet.** Life-Manager and
  Rues-Cooking-Hub require their checks through a ruleset; Rues-Arcade has a
  ruleset without required checks, and Notes-Archive and Creative-Archive have
  none (read from the GitHub API on 2026-12-09).
- **Some pieces only move by hand.** The runners, the Tailscale router and the
  backup job on the host are configured by playbooks I run myself, never by a
  deploy, so a change there waits for me. The check runner's tool versions
  update only when I rerun its playbook, so a pull request that bumps one is
  not tested against it. Whether the home router actually hands out Pi-hole
  as its DNS server is a setting outside the repository that no playbook
  checks.
