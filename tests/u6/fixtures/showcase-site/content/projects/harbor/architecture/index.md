---
title: Architecture
summary: How the host, the guests and the network fit together.
order: 1
verified: 2026-09-15
related:
  - /projects/harbor/decisions/one-container-per-app/
---

Harbor is one physical host that runs every service in its own guest. The sections below go from what it must do to where each part runs.

## Context

Harbor serves one person. It is reachable from the home network and from a private overlay network, and from nowhere else. Nothing about it depends on a cloud provider.

## Building blocks

- **Host:** one machine that runs the guests and nothing else.
- **App guests:** one per app, so a bad deploy takes down one app.
- **Network guests:** name resolution and the gateway into the overlay network.
- **Delivery guests:** the runners that build and deploy.

## Deployment view

Every guest is created from the same template and then configured by the same playbooks. The only thing that differs between two app guests is which app version they pin.
