---
title: One container per app
summary: Every app runs in its own lightweight container instead of sharing a virtual machine.
status: accepted
date: 2026-01-12
---

## Context

Several apps had to share one host, and a bad update to one of them must not take the others down.

## Options considered

- One virtual machine for everything.
- One virtual machine per app.
- One lightweight container per app.

## Decision

Each app gets its own lightweight container, created from the same template.

## Consequences

- A broken app can be stopped, rolled back or rebuilt on its own.
- Containers share the host kernel, so isolation is weaker than with virtual machines.
