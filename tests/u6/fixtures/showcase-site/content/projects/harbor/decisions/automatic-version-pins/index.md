---
title: Automatic version pins
summary: A release opens a pull request that bumps the pin, and a green pull request merges itself.
order: 1
status: accepted
date: 2026-05-18
---

## Context

Hand-edited pins were forgotten for weeks, and the apps ran older versions than the repositories said.

## Options considered

- Keep editing the pin by hand.
- Follow the latest release without a pin.
- Open a pull request per release and merge it when the checks pass.

## Decision

A new release opens a pull request that changes one pin. The pull request merges when its checks are green, and the merge deploys.

## Consequences

- Every deployed version is a commit in the history.
- A bad release shows up as a red pull request instead of a bad deploy.
