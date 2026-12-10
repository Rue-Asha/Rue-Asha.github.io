---
title: Security
summary: The controls around the homelab, from the shared baseline and rulesets to the egress firewall, secrets, network access and agent gates.
order: 3
verified: 2026-12-09
related:
  - /projects/homelab/delivery/
  - /projects/homelab/decisions/shared-security-baseline/
  - /projects/homelab/decisions/tailscale-https/
  - /projects/homelab/decisions/agent-hooks-over-prose/
  - /writing/tailscale-subnet-router/
  - /writing/my-own-ai-workflow/
---

The homelab is run by one person and an AI agent, from public repositories.
The controls on this page assume that a mistake, mine or the agent's, will
happen, and make sure something other than whoever made it catches it before
it reaches a running machine.

## Shared security baseline

Every repo that deploys to the homelab calls one reusable workflow,
[`security-baseline.yml`](https://github.com/Rue-Asha/ci/blob/main/.github/workflows/security-baseline.yml)
in the public repo [Rue-Asha/ci](https://github.com/Rue-Asha/ci). It has
three jobs:

- **`workflow-lint`** runs actionlint and zizmor over the caller's workflows.
  The zizmor rule that every action is pinned to a full commit SHA is written
  into the baseline itself, so a caller can't loosen it.
- **`secret-scan`** runs gitleaks over the full git history, because a secret
  added and removed again inside one pull request is still published.
- **`dependency-review`** fails a pull request that adds a dependency with a
  known high or critical advisory.

The scanners are release binaries checked against pinned SHA-256 sums rather
than marketplace actions, so fewer third-party actions ever hold a token. The
job names are part of the interface: a ruleset requires a check by its exact
name, so renaming a job is a breaking change.

Callers pin the baseline to a full commit SHA with the version as a comment,
never to a branch or a tag:

| Repo                                                                         | Pinned to |
| ---------------------------------------------------------------------------- | --------- |
| Homelab-Managment                                                            | v1.2.0    |
| Life-Manager, Rues-Arcade, Rues-Cooking-Hub, Creative-Archive, Notes-Archive | v1.1.0    |
| Rue-Asha.github.io (this site)                                               | v1.0.0    |

The three jobs are the same in all three versions. v1.1.0 added the release
bump workflow beside the baseline, and v1.2.0 added an input that switches
dependency review off for private repos that can't run it. Dependabot opens a
pull request for each newer version in every repo but Notes-Archive, which has
no Dependabot config yet, and moving a repo up stays a merge I choose; those
pull requests are open in four of the app repos and in this site's repo.

## Rulesets

A check only protects anything if a red one stops the merge. These are the
rulesets on `main`, read with `gh api repos/Rue-Asha/<repo>/rulesets` on
2026-12-09:

| Repo              | Required checks                                                      | Other rules                                       |
| ----------------- | -------------------------------------------------------------------- | ------------------------------------------------- |
| Homelab-Managment | `proof` and the three baseline checks, branch up to date with `main` | pull request required                             |
| Life-Manager      | `ci / ci` and the three baseline checks, branch up to date           | no deletion, no force push                        |
| Rues-Cooking-Hub  | `ci / ci` and the three baseline checks, branch up to date           | no deletion, no force push                        |
| Rues-Arcade       | none                                                                 | pull request required, no deletion, no force push |
| Creative-Archive  | no ruleset applied                                                   | —                                                 |
| Notes-Archive     | no ruleset                                                           | —                                                 |

None of the four rulesets has a bypass, and that includes me: my own fixes go
through a pull request and wait for the same checks. In the Homelab repo that matters
most, because a merge there is a deploy.

Three app repos are behind. Creative-Archive's ruleset is written down in its
[release runbook](https://github.com/Rue-Asha/Creative-Archive/blob/main/docs/release.md)
but not applied yet, and it already names the check the
[CI test overhaul](/projects/homelab/delivery/#ci-test-overhaul) renamed to
`checks / build-and-test`. Notes-Archive has no ruleset, and Rues-Arcade's
requires pull requests but no checks. In those three a red check doesn't block
a merge. What still holds everywhere is the release: an app's `release.yml`
only publishes a commit whose push run on `main` was green. Workflow runs from
outside contributors need my approval in all six repos.

## Deploy runner egress

The deploy runner is the one guest with keys to the other guests and to the
hypervisor's API, so it is the one I fenced in. A default-drop outbound
firewall
([`egress_firewall`](https://github.com/Rue-Asha/Homelab-Managment/blob/main/ansible/roles/egress_firewall/README.md),
nftables) lets it reach only:

- DNS,
- SSH to the guests,
- the Proxmox API on the node, and nothing else there; SSH to the node is
  dropped,
- web traffic to addresses outside the private ranges, for packages and
  GitHub.

Everything else is dropped. The runner's user has no sudo, its service runs
with `NoNewPrivileges`, and every job starts by wiping the workspace. The
deploy key opens the automation user on every guest except the two runners,
because that user's sudo would let a job switch a runner's firewall off.

The risk I accepted is that Terraform runs here: anyone who can merge to
`main` and pass the apply approval can change the hypervisor through its API.
The limits on that are a Proxmox user and token of the runner's own, revocable
without touching mine, applies only from a saved plan, a check that refuses any
plan destroying the runner, and no SSH key for the node.

The check runner gets the same firewall role, tighter: DNS and web traffic to
the internet, no guest, not the hypervisor, not the deploy runner. Details are
in
[`docs/deploy-runner.md`](https://github.com/Rue-Asha/Homelab-Managment/blob/main/docs/deploy-runner.md).

## Secrets

There is no secret manager, and that is a choice for a lab of this size. Where
the secrets live, by role:

- **GitHub, Homelab repo:** none. The workflows reference no secret.
- **Deploy runner:** the deploy key, its own Proxmox API token, the Ansible
  vault password and the pinned host keys of the guests. They reach a job
  through the runner's own environment, not through GitHub. The deploy key is
  generated on the runner and never leaves it; the token and the vault
  password come from my workstation when I run the runner's playbook by hand,
  and rotating one means changing it there and running the playbook again.
- **Check runner:** nothing. CI uses a dummy vault password and a placeholder
  SSH key.
- **App repos:** the credentials of one GitHub App, used by the release's bump
  job. The App is installed on the Homelab repo only and may write contents
  and pull requests there. There is no fallback to the default workflow
  token: a pull request opened with it wouldn't start the Homelab CI.

Workflow logs are public, so nothing secret may reach them: the deploy runs
without `--diff` or verbose output, and Terraform prints only `address action`
lines and withholds its own error output, which can embed values. The secret
scan in the baseline covers what lands in git.

## Network access

No port is open on the home router. Off the LAN, my devices come in through a
Tailscale subnet router, one guest that advertises the LAN to the tailnet over
an outbound WireGuard tunnel; the
[Tailscale post](/writing/tailscale-subnet-router/) explains how that works.

Since December 2026 the five apps are served over HTTPS as Tailscale Services
on that router ([PR #85](https://github.com/Rue-Asha/Homelab-Managment/pull/85)).
Each app gets an HTTPS name on the tailnet, and tailscaled requests and renews
its certificate from Let's Encrypt, so the repo holds no certificate handling
at all. The price is that the service names appear in the public certificate
transparency logs, which I accepted. An earlier attempt with Let's Encrypt
certificates on the app guests themselves was reverted before it changed
anything; the [decision record](/projects/homelab/decisions/tailscale-https/)
has why.

HTTPS on the tailnet left a second way in: nginx on each app guest still
answered plain HTTP to every device in the LAN. Since
[PR #86](https://github.com/Rue-Asha/Homelab-Managment/pull/86) it answers only
the Tailscale router and loopback, which the deploy smoke checks use, and
returns 403 to every other client. The apps are reachable only through the
tailnet now. For emergencies there is SSH to the guest, or the app's LAN
address from a tailnet device with subnet routes on, since that request
arrives through the router. The setup is in
[`docs/tailscale-https.md`](https://github.com/Rue-Asha/Homelab-Managment/blob/main/docs/tailscale-https.md).

## Agent hooks and gates

Most changes to the Homelab repo are made with an AI agent, so the rules that
matter are hooks rather than sentences in its instructions.

- **Commit gate.** The git hook
  [`.githooks/pre-commit`](https://github.com/Rue-Asha/Homelab-Managment/blob/main/.githooks/pre-commit)
  runs `scripts/proof.sh --staged` before every commit, mine from the
  terminal as well as the agent's. A failure blocks the commit and hands the
  output back, so the agent fixes it and tries again without me.
- **Apply gate.** An agent hook,
  [`iac-apply-gate.sh`](https://github.com/Rue-Asha/Homelab-Managment/blob/main/.agents/hooks/core/iac-apply-gate.sh),
  stops and asks me before `terraform apply` or `destroy`, any
  `ansible-playbook` run without `--check`, and the commands that deploy:
  `gh pr merge`, `gh workflow run` and `gh api` calls that merge or dispatch.
  Its matching is loose on purpose, because a false alarm costs one click and
  a miss costs a host. The core script is tool-agnostic, Claude Code reaches
  it through a thin adapter, and 20 recorded cases test it.
- **`--no-verify`.** For one day, 2026-10-04, a third hook stopped the agent
  from committing with `--no-verify`. I
  [removed it](https://github.com/Rue-Asha/Homelab-Managment/blob/main/openspec/changes/archive/2026-10-04-trim-agent-gates/proposal.md)
  the same evening: once CI was required on `main`, a commit that skipped the
  local hook could no longer get anywhere, so the hook guarded nothing CI
  didn't. The agent's instructions still tell it not to pass the flag, but
  that is a sentence, not a guarantee.

CI is the authority because it is the only gate that doesn't run where the
change was made. The hooks run on my machine and inside the agent's harness,
and either of us could skip them. CI runs the same `proof.sh`, over the whole
repo, from a clean checkout on a runner that holds nothing, and the ruleset
won't merge without it, for me or the agent. The commit hook stays because it
saves a push-and-wait round trip per mistake, not because anything depends on
it.
