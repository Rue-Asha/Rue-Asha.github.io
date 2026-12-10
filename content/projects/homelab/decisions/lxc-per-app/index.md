---
title: One LXC per app instead of VMs or Docker
summary: Every service runs in its own unprivileged LXC container, supervised by systemd, instead of a VM per app or Docker.
status: accepted
date: 2026-08-03
verified: 2026-12-09
related:
  - /projects/homelab/architecture/
  - /projects/homelab/catalog/
  - /projects/homelab/decisions/terraform-provisions-ansible-configures/
---

## Context

One Proxmox host at home, one user and one operator, all of them me. Each app
is a single Node process with a SQLite file, and Ansible already configured
the host. I wanted a broken app or a full disk to stay inside that app, without
running a platform to get there. I wrote the model down in June 2026 for one of
the first apps, and it has been the repository's model since its
[first commit](https://github.com/Rue-Asha/Homelab-Managment/commit/fc7380175aed43827211520a340d816b4c1cabec)
on 2026-08-03.

## Options considered

- **A VM per app.** Stronger isolation from the host's kernel, but a whole
  guest OS and its reserved memory for every small app, with one user.
- **Docker or Podman, with images, a registry and compose.** Its benefits grow
  with team size and service count, both about one here, and Docker inside an
  LXC container adds nesting and privilege cost.
- **One LXC container per app.** Lighter than a VM, and Ansible configures it
  like any other Debian machine.

## Decision

Every service gets its own unprivileged LXC container. Inside it, systemd
supervises the app, nginx sits in front of it, and the data is one SQLite file
that outlives every release. Nothing runs Docker, Pi-hole and the Tailscale
router included; today that is nine containers and no VM. The reasoning is in
the [architecture note](https://github.com/Rue-Asha/Homelab-Managment/blob/main/docs/party-games-webservice-architecture.md)
of that app.

## Consequences

- A new app is cheap: an entry in the host catalogue, a role copied from the
  last app and one playbook.
- Releases sit side by side on the guest, so a rollback points a symlink back.
  Apps were built on their guest at first; since 2026-10-04 their CI builds a
  release tarball and the guest only downloads it, as the note foresaw.
- The containers share the host's kernel, so a kernel bug or a container
  escape reaches the host, where a VM would have held it.
- Nine Debian systems to keep patched, and no playbook in the repository
  upgrades their packages yet.
- Some container settings are raw LXC config that Terraform can't express,
  like the Tailscale router's TUN device, so an Ansible role writes them.
