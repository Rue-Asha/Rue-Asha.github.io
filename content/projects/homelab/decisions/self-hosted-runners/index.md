---
title: Self-hosted runners in the LAN
summary: Deploys and pull-request checks run on two self-hosted runners in the LAN, one holding the credentials and one running pull-request code.
status: accepted
date: 2026-10-04
verified: 2026-12-13
related:
  - /projects/homelab/delivery/
  - /projects/homelab/security/
  - /projects/homelab/decisions/apply-behind-approval/
---

## Context

On 2026-10-04 the Homelab repository got CI on GitHub-hosted runners, but a
deploy was still a playbook I ran from my laptop. Hosted runners can't reach
the home network, the repository and its Actions logs are public, and on a
personal account a self-hosted runner serves exactly one repository.

## Options considered

- **Pull-based deploys** with `ansible-pull` on a timer: no deploy status in
  GitHub, a polling delay, and failures nobody sees.
- **A hosted runner that joins Tailscale:** it needs a long-lived credential
  into the home network, stored as a GitHub secret.
- **A private repository holding the runner:** the strictest, for one more
  cross-repo token. It stays the way out if outside contributors ever come.
- **An organisation, for shared runner groups:** every URL would change, this
  site's address with them.

## Decision

[Two runners](https://github.com/Rue-Asha/Homelab-Managment/blob/main/openspec/changes/archive/2026-10-04-cd-homelab/design.md),
built opposite ways. The deploy runner (2026-10-04) runs only the Homelab
deploy workflow, for pushes to `main` and manual runs, and holds the deploy
credentials behind a default-drop egress firewall. The
[check runner](https://github.com/Rue-Asha/Homelab-Managment/blob/main/docs/check-runner.md)
(2026-10-05) runs pull-request checks for the six repositories that deploy to
the homelab, one runner instance each, and holds no credentials and reaches no
guest. A check fails any Homelab workflow that sends pull-request code to
another self-hosted runner.

## Consequences

- Nothing on the home router is opened, since both runners connect out, and
  GitHub stores no credential for the home network.
- Two more guests, both configured by playbooks I run by hand.
- The check runner is persistent, because an ephemeral one would need a
  registration credential on the box. A malicious job could leave something
  behind for the next one; the worst case is a wrong green check.
- When it's down, the [picker](/projects/homelab/delivery/#picking-the-runner)
  sees its runner offline and sends the checks to a GitHub-hosted runner, so no
  merge waits for it. The same picker keeps a second suite off the box while one
  runs, since two at once timed out on its four cores. Its instances share one network, so two
  repositories' test servers can collide, and that isn't fixed yet.
