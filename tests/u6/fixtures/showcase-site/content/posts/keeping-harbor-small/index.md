---
title: Keeping Harbor small
summary: Why the platform stays one machine, and what that costs.
date: 2026-08-14
related:
  - /projects/harbor/
  - /projects/harbor/decisions/one-container-per-app/
---

Every few months I think about adding a second machine, and every few months I decide against it.

## What one machine buys

One machine means one thing to patch, one thing to back up and one power bill. When something breaks there is only one place to look.

## What it costs

Everything shares a fate. When the host is down, every app is down, and the only answer to that is to keep the host boring.
