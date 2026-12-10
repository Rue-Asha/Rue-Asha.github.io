---
name: Harbor
summary: A small self-hosted platform that runs a handful of apps on one machine.
year: 2026
type: Platform
tools:
  - Proxmox
  - Terraform
  - Ansible
repo: https://github.com/Rue-Asha/Harbor
featured: true
verified: 2026-09-18
related:
  - /projects/harbor/decisions/automatic-version-pins/
  - /writing/keeping-harbor-small/
---

Harbor is the machine in the cupboard and the code that describes it. One host runs every app in its own guest, and a pair of runners build and deploy them.

## Why it exists

Running a few apps for myself should not need a cloud account. Harbor keeps them on hardware I own, and keeps the setup in a repository so that I can rebuild it from nothing.

## What it does

- Provisions each guest from code and configures it from code.
- Builds and tests every app on a runner inside the network.
- Rolls an app forward when a pinned version changes, and checks that it came up.

## Where to read on

The pages above go from the big picture to single decisions. Start with the architecture if you are short on time.
