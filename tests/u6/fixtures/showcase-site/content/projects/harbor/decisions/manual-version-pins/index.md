---
title: Manual version pins
summary: App versions are edited by hand in the inventory when a release is ready.
status: superseded
supersededBy: automatic-version-pins
date: 2026-02-10
---

## Context

An app release has to reach its guest somehow, and the first setup had no delivery pipeline.

## Options considered

- Deploy whatever is on the main branch.
- Edit a version pin by hand and run the playbook.

## Decision

The pin is edited by hand in the inventory, and the playbook is run when the edit is merged.

## Consequences

- Nothing moves unless a person moves it.
- Releases waited on a person remembering to bump the pin.
