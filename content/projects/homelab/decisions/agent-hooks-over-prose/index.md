---
title: Agent work behind hooks instead of prose rules
summary: An AI agent's commits and anything it runs against a real machine pass hooks that run the checks or ask me first, with CI as the authority, not rules in its instructions.
status: accepted
date: 2026-10-03
verified: 2026-12-09
related:
  - /projects/homelab/security/
  - /projects/homelab/decisions/shared-security-baseline/
  - /writing/my-own-ai-workflow/
---

## Context

I make most changes to the Homelab repository with an AI agent. Until
2026-10-03 the two rules that mattered most, run the checks before committing
and never apply Terraform or run a playbook against real hosts without asking,
lived only as prose in the agent's instructions. It followed them most of the
time, and nothing enforced them. A hook script from September had never been
registered, so it never ran.

## Options considered

- **Keep the rules as prose.** No work, and no guarantee.
- **Permission rules in the agent's settings.** They match by prefix, so
  `terraform -chdir=… apply` slips past a rule for `terraform apply`.
- **A commit gate inside the agent only.** What I built first; my own commits
  from the terminal got no checks, so a day later it became a git hook.
- **A hook that blocks `--no-verify`.** It lived for one evening: once CI was
  required on `main`, a commit that skipped the local hook couldn't get there
  anyway, so I [removed it](https://github.com/Rue-Asha/Homelab-Managment/blob/main/openspec/changes/archive/2026-10-04-trim-agent-gates/proposal.md).

## Decision

Since 2026-10-04, a day after
[#1](https://github.com/Rue-Asha/Homelab-Managment/pull/1), a tracked git
pre-commit hook, switched on through `core.hooksPath`, runs
`scripts/proof.sh --staged` before every commit, mine or the agent's. An agent
hook asks me before `terraform apply` or `destroy`, any `ansible-playbook`
run without `--check`, and the `gh` commands that merge or dispatch, because
a merge deploys. CI runs the same script over the whole repository as a
required check, and it is the authority
([spec](https://github.com/Rue-Asha/Homelab-Managment/blob/main/openspec/specs/agent-harness/spec.md)).

## Consequences

- Most mistakes bounce at commit time and the agent fixes them without me. A
  command that changes a real machine waits for me every time.
- Since 2026-11-10 the gate's core is tool-agnostic behind a thin adapter, and
  20 [recorded cases](https://github.com/Rue-Asha/Homelab-Managment/tree/main/tests/hooks/golden/cases/iac-apply-gate)
  test it.
- Hooks can be skipped. A clone that never enabled them has no commit hook,
  and only a sentence in the agent's instructions says not to pass
  `--no-verify`. CI catches both, one push later.
- The apply gate matches loosely, since a false alarm costs a click and a
  miss costs a host. It sees only the agent's shell commands, and any other
  agent tool needs its own adapter first.
