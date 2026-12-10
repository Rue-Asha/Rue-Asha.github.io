# Facts gathered during explore (2026-12-09, against origin/main of each repo)

Leads, not truth: content builders re-verify every fact they publish against the repo's
`origin/main` (after `git fetch`) on the build day. Local checkouts live in
`/home/Rue/Repos/RA-Echosystem/<repo>` (Homelab-Managment, ci, Creative-Archive, Life-Manager,
Notes-Archive, Rues-Arcade, Rues-Cooking-Hub). Publish nothing concrete about topology
(no IPs, vmids, hostnames like `*01`, `*.home.arpa`, tailnet names, ports) — see scope S9.

## Homelab-Managment (public)
- 9 guests in `terraform/environments/homelab/hosts.auto.tfvars`: 5 apps (life-manager, rues-arcade,
  rues-cooking-hub, creative-archive, notes-archive), Pi-hole, Tailscale subnet router, deploy runner
  (runner01), check runner (check01). Design-System has no guest.
- Terraform owns Proxmox-API things (guest exists, size, NIC, seeded SSH key); Ansible everything inside.
  `provisioner`/`remote-exec`/`local-exec` banned (`terraform/README.md`). Golden LXC template (2026-10-05, PR #15).
  Playbook categories: `00_OPERATIONAL`, `01_BASE_CONFIGURATION`, `02_SERVICES`.
- Inventory rendered from the tfvars catalogue (`scripts/render-inventory.sh`). `.envrc` sets ANSIBLE_CONFIG, hooksPath.
- App-per-LXC, systemd, no Docker on the host side; app release pinned per guest in
  `ansible/inventory/host_vars/<guest>/vars.yml` (`*_version`). nginx per app guest.
- CD since 2026-10-04 (`.github/workflows/deploy.yml`, `docs/deploy-runner.md`): on merge to main,
  on the deploy runner: plan → apply (approval in environment `infrastructure`) → deploy (playbooks chosen
  by `scripts/deploy-targets.sh`). Terraform state: local backend on the deploy runner (`backend.tf`, D7).
  Vault password, deploy key, PVE token live on the deploy runner. Egress firewall role protects it.
  Base-configuration playbooks (runner, tailscale) still run by hand.
- Deploy verify: roles have `tasks/verify.yml` — smoke check through the reverse proxy with retries,
  rollback on failure (spec `openspec/specs/continuous-deployment`).
- CI: `.github/workflows/ci.yml` on PR + push to main, `runs-on: [self-hosted, homelab-check]`,
  runs `scripts/proof.sh --all` (fmt, validate, tflint, checkov, ansible-lint, syntax-check + custom checks
  collection-pins, unique-hosts, workflow-triggers (blocks untrusted triggers on self-hosted runners),
  plan-protected). Dummy vault file + placeholder SSH key. Actions SHA-pinned.
- Check runner: one runner instance per repo (6 repos), `check_runner_port_base: 4173` (PORT=4173+index;
  known collision issue, fix pending in Homelab).
- Ruleset `main` (verified via gh api): required `proof`, `security-baseline / workflow-lint`,
  `/ secret-scan`, `/ dependency-review`; `bypass_actors: []`.
- Commit gate: `.githooks/pre-commit` → `scripts/proof.sh --staged`. Apply gate:
  `.agents/hooks/core/iac-apply-gate.sh` asks before terraform apply/destroy and ansible-playbook without
  --check (tool-agnostic since 2026-11-10).
- Calls `Rue-Asha/ci/.github/workflows/security-baseline.yml@ed47510… # v1.2.0`.
- Other: SQLite backup/restore playbooks (2026-10-11, PR #41, `docs/backups.md`); `<name>.home.arpa`
  names (2026-11-12, PR #69); Let's Encrypt via nginx (PR #83, 12-07) reverted (#84) — deSEC registration
  closed; Tailscale Services HTTPS (PR #85, 12-08, `docs/tailscale-https.md`); nginx on app guests answers
  only the Tailscale router + loopback, 403 otherwise (PR #86, 12-09). Pi-hole rebuilt 2026-10-05;
  Tailscale subnet router 2026-10-18 (PR #47). Life-Manager Proton integration.
- Auto-bump: `docs/release-bump.md` — first bump 2026-10-05.

## Rue-Asha/ci (public)
- `security-baseline.yml`: jobs `workflow-lint` (actionlint + zizmor), `secret-scan` (gitleaks),
  `dependency-review` (PR only, high/critical; optional input since v1.2.0). ubuntu-24.04.
- `bump-pin.yml`: inputs app, host_vars_path, variable, tag, target_repo; GitHub App credentials passed
  explicitly; pushes `bump/<variable>-<tag>`, opens PR, squash auto-merge, closes older bump PRs, only moves up.
- Tags v1.0.0, v1.1.0, v1.2.0. Pins: apps on v1.1.0, Homelab + Design-System v1.2.0, this site v1.0.0.

## App repos (origin/main)
- Life-Manager, Notes-Archive, Rues-Arcade, Rues-Cooking-Hub: ci.yml + gate.yml + release.yml; gate on
  ubuntu-24.04 for push, self-hosted check runner for PRs; check name `ci / ci`; release → bump-pin.
  Rulesets: Life-Manager and Cooking-Hub require `ci / ci` + 3 baseline checks; Arcade has a ruleset
  without required checks; Notes-Archive none.
- Creative-Archive (ci-test-overhaul, PR #17 + #19, 2026-12-09): `ci.yml` → `gate.yml` job
  `build-and-test` (check name `checks / build-and-test`; PR on check runner, push on ubuntu-24.04);
  `nightly.yml` (cron, full e2e incl. `@nightly`); `release.yml`: check-tag waits for the green push run,
  publishes that tested tarball (no rebuild), checksum + provenance attestation, then bump-pin.
  Test tiers: unit, component (vitest-browser-svelte), e2e (Playwright; tags @phone/@both/@smoke/@nightly,
  per-worker server + db, no waitForTimeout/networkidle), axe a11y floor. ~328 tests stopped running twice.
  Before: PR median 15.6 min, p90 47 min, e2e step 821 s. After: median ≤400 s target unmeasured
  (task 12.3 open), first PR run 7m26s; one green manual nightly; last ci push run on main (after #18) red;
  no ruleset applied yet.

## Site repo
- See scope.md "Codebase touchpoints" (explorer report). Scripts: build, check, test (vitest --coverage,
  80 % lines on src/**), typecheck, lint, format, format:check. CI publish.yml runs check, test, typecheck,
  lint, format:check, then deploys Pages. CSP: no inline style, no script, images self/data only.
  Diagram style reference: `content/posts/tailscale-subnet-router/vpn.svg`.
