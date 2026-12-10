---
title: Terraform provisions, Ansible configures
summary: Terraform creates and sizes the guests through the Proxmox API, and Ansible configures everything inside them.
status: accepted
date: 2026-08-30
verified: 2026-12-09
related:
  - /projects/homelab/architecture/
  - /projects/homelab/decisions/lxc-per-app/
  - /projects/homelab/decisions/apply-behind-approval/
---

## Context

Until August 2026 Ansible did both jobs: playbooks created containers through
the Proxmox API, then configured them. Without state there was no desired
state. Changing a container's memory in the inventory silently did nothing,
removing a host left its container running, and every provisioning role
carried its own "does it exist" checks.

## Options considered

- **Keep provisioning in Ansible.** No new tool, and the three problems stay.
- **Terraform for everything, with provisioner blocks for the inside.** One
  tool, but provisioners run once, aren't idempotent and don't show in a plan.
- **Images built with Packer, rebuilt instead of configured.** A real third
  way, but not for apps that were built on their guest at the time.
- **Terraform in a repository of its own.** A host rename would become two
  pull requests with no atomic revert, for teams that don't exist here.

## Decision

[Terraform owns what the Proxmox API owns](https://github.com/Rue-Asha/Homelab-Managment/blob/main/docs/terraform-ansible-split.md):
whether a guest exists, its size, its network interface and its template.
Ansible owns everything inside: users, SSH hardening, packages, services and
app releases. Provisioner blocks are banned, both live in one repository, and
Ansible's inventory is rendered from Terraform's state. I rebuilt the four
guests of the time through Terraform instead of importing them, so the create
path was proven on the first day
([design](https://github.com/Rue-Asha/Homelab-Managment/blob/main/openspec/changes/archive/2026-10-03-add-terraform-provisioning/design.md)).

## Consequences

- Resizing or removing a guest is a diff with a plan in front of it.
- The Tailscale router's TUN passthrough is raw container config Terraform's
  provider has no field for, so an Ansible role writes it, and no plan
  notices when it's missing.
- The handoff is my own code: the inventory plugin I planned on doesn't work
  with current ansible-core, so a script renders the inventory from state.
- The state needs a home. Today it lives only on the deploy runner.
- Rebuilding left no way back once the old containers were gone. I chose to
  drop their data and take no backups, so the move cost everything the two
  apps of the time had stored.
