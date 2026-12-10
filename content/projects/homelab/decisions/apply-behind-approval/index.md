---
title: Terraform apply only behind approval
summary: A merge to main plans Terraform on the deploy runner by itself, but the apply waits for my approval and then applies exactly the saved plan.
status: accepted
date: 2026-10-05
verified: 2026-12-09
related:
  - /projects/homelab/delivery/
  - /projects/homelab/decisions/terraform-provisions-ansible-configures/
  - /projects/homelab/decisions/self-hosted-runners/
---

## Context

Since 2026-10-04 a merge deployed services, but Terraform still ran only from
my workstation. Infrastructure changes went around the merge flow, the state
lived on my laptop, and one wrong apply can destroy a guest together with its
data.

## Options considered

- **Keep Terraform on the workstation.** Nothing new to secure, and
  infrastructure stays outside the path every other change takes.
- **Apply on every merge, unattended.** The fastest, but a wrong line in the
  host catalogue would destroy a guest before anyone read the plan.
- **A separate runner only for Terraform.** Keeps hypervisor access off the
  deploy runner, for the price of a second guest holding keys.
- **A remote state backend,** so the workstation could plan too and the state
  had a copy elsewhere. I wanted Terraform to run in one place only.

## Decision

Terraform moved onto the deploy runner on 2026-10-05, as the first two of
three jobs in
[`deploy.yml`](https://github.com/Rue-Asha/Homelab-Managment/blob/main/.github/workflows/deploy.yml).
When a push touches `terraform/`, `plan` saves a plan file on the runner and
logs one `address action` line per resource, because the logs are public; a
check fails the run if the plan would destroy or replace the deploy runner.
`apply` waits in the `infrastructure` environment, which only `main` may use
and which needs my approval, then applies exactly that plan. A change that
doesn't touch Terraform never waits
([design](https://github.com/Rue-Asha/Homelab-Managment/blob/main/openspec/changes/archive/2026-10-05-golden-template-and-runner-terraform/design.md)).

## Consequences

- Every infrastructure change has a pull request, a plan and a recorded
  approval, and the state has one home.
- The approver is the author. The gate is a pause to read the plan, not a
  second pair of eyes.
- The approval shows addresses and actions, not values, and there is no plan
  on pull requests; reading the full plan means running one on the runner.
- The deploy runner can now change the hypervisor through its API. I accepted
  that to avoid a second runner; the limits are its own token and role,
  applies only from a saved plan, and the check that protects the runner.
- The only copy of the state is on that runner, unless I fetch one by hand.
