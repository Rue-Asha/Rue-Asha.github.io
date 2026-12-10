# homelab-snapshot Specification

## Purpose
TBD - created by archiving change homelab-showcase. Update Purpose after archive.
## Requirements
### Requirement: Sync writes the homelab snapshot from the public Homelab repo

`npm run sync:homelab` SHALL read `Rue-Asha/Homelab-Managment` at a ref — from a local checkout (`--repo <path>` or `HOMELAB_REPO`, ref default `origin/main`) or else from the public GitHub API (ref default `main`) — and write `data/homelab.json` (or the file named by `--out <file>`) with the source repo, the resolved commit SHA, the sync date and one row per guest in the host catalogue (its `lxc_hosts` and `vm_hosts` maps): display name, category (`app` / `network` / `delivery`), one-line purpose, and for apps the repo URL and the pinned version from the guest's `*_version` pin. Display name, category, purpose, repo and pin variable SHALL come from a curated map in the script; no row is ever written for a guest the map does not know. On any failure the existing snapshot SHALL stay untouched. (S8)

#### Scenario: Sync writes the snapshot from a local checkout ref
- **WHEN** the sync runs with `--repo <fixture git repo> --ref main`, the fixture's host catalogue holds three guests (one app, one network, one delivery) known to the curated map and the app's host vars pin `app_version: v1.2.3`
- **THEN** `data/homelab.json` holds the fixture commit's full SHA, today's date in Europe/Berlin as `syncedAt`, and three rows with display name, category and purpose
- **AND** the app row carries its repo URL and version `v1.2.3`, and the other rows carry neither
- **proof:** unit

#### Scenario: Sync dates the snapshot with the Berlin day
- **WHEN** the sync runs with `--repo <fixture git repo>` at the instant 2026-12-09T23:30:00Z
- **THEN** `syncedAt` is `2026-12-10`
- **proof:** unit

#### Scenario: Sync defaults to origin/main of the local checkout
- **WHEN** the sync runs with `--repo <fixture git repo>` and no `--ref`, and the fixture's `origin/main` differs from its checked-out branch
- **THEN** the snapshot's SHA is the commit of `origin/main`
- **proof:** unit

#### Scenario: Sync writes to the --out file, else to data/homelab.json
- **WHEN** the sync runs with `--repo <fixture git repo> --out <file>`, and then with `--repo <fixture git repo>` and no `--out`
- **THEN** the first run writes `<file>` and nothing below the repo root, and the second run writes `data/homelab.json` below the repo root
- **proof:** unit

#### Scenario: Sync reads Homelab through the GitHub API
- **WHEN** the sync runs without a local checkout and a stubbed fetch answers the GitHub contents and commits endpoints for `Rue-Asha/Homelab-Managment` at `main`
- **THEN** the snapshot is written from those answers with the SHA the commits endpoint returned
- **proof:** unit

#### Scenario: Unknown guest fails the sync
- **WHEN** the host catalogue holds a guest the curated map has no entry for
- **THEN** the sync exits non-zero naming that guest, and the existing `data/homelab.json` is byte-for-byte unchanged
- **proof:** unit

#### Scenario: Unknown guest in vm_hosts fails the sync
- **WHEN** the host catalogue's `vm_hosts` map holds an uncommented guest the curated map has no entry for, beside a commented-out `vm_hosts` entry
- **THEN** the sync exits non-zero naming that guest and the `vm_hosts` map, the commented-out entry is not named, and the existing `data/homelab.json` is byte-for-byte unchanged
- **proof:** unit

#### Scenario: App without a version pin fails the sync
- **WHEN** an app guest's host vars have no value for its pin variable
- **THEN** the sync exits non-zero naming the guest and the missing pin, and the existing snapshot is unchanged
- **proof:** unit

#### Scenario: Unreachable Homelab fails the sync
- **WHEN** the local checkout path does not exist, or the stubbed GitHub fetch rejects
- **THEN** the sync exits non-zero with the reason, and the existing snapshot is unchanged
- **proof:** unit

### Requirement: No topology leaks into the snapshot or the built site

A leak scan run by `npm test` SHALL fail on any IPv4 address, MAC address, vmid/ctid number, `*01`-style hostname, `*.home.arpa` name, `*.ts.net` name or host:port / "port N" pattern found in any string value of `data/homelab.json` or in the text of the built site's HTML, XML and SVG files (embedded `data:` payloads excluded). Any numeric value in the snapshot SHALL be flagged, because the schema has none. The only allowed hits are the documented example ranges of the existing Tailscale post, on that post's own files. (S9)

#### Scenario: Leak scan flags each topology pattern
- **WHEN** the scanner reads a text containing `192.168.0.17`, `aa:bb:cc:dd:ee:ff`, `vmid 104`, `runner01`, `pihole.home.arpa`, `tail1234.ts.net`, `example.lan:8080` and `port 4173`, one per line
- **THEN** it reports eight findings, each naming the file, the pattern and the matched text
- **proof:** unit

#### Scenario: Leak scan flags other spellings of vmid, hostname and port
- **WHEN** the scanner reads a text containing `vm_id = 104`, `vmid = "104"`, `{"vmid": "104"}`, `ctid: 105`, `k3s01`, `pve2-01`, `port: 8080`, `port = 8080` and `{"port": 8080}`, one per line
- **THEN** it reports one finding for each, with the pattern `vmid`, `hostname-01` or `port`
- **AND** it reports no finding for `ISO8601`, `RFC2606`, `Support 100 users` or `A port of call 2026`
- **proof:** unit

#### Scenario: Leak scan reads the text of a built page
- **WHEN** a built page holds fenced code blocks `vmid: 104` and `vmid = 104` that the highlighter splits across tags
- **THEN** the scan reports a `vmid` finding for each, naming the page and the matched text `vmid: 104` and `vmid = 104`
- **proof:** unit

#### Scenario: Leak scan ignores versions, dates and fonts
- **WHEN** the scanner reads a page containing `v1.2.0`, `2026-12-09`, `Unit 01`, `font-weight:400` and an SVG with a base64 `data:` font
- **THEN** it reports no finding
- **proof:** unit

#### Scenario: Leak scan does not flag commit SHAs
- **WHEN** the scanner reads the 7-character SHA `b1c2e07`, the 40-character SHA `a000000000000000000000000000000000000e01` in a `…/commit/<sha>` link, and 2000 seeded random hex strings each of 7 and of 40 characters
- **THEN** it reports no `hostname-01` finding for any of them
- **AND** it still reports `runner01`, `k3s01`, `pve2-01` and `pihole01`, also when a SHA is on the same line
- **AND** it still reports `deadbeef-01`, `defaced-01` and `c0ffee00-01`, hostnames whose first label is hex digits followed by a hyphen
- **proof:** unit

#### Scenario: Leak scan covers snapshot values it doesn't know
- **WHEN** a snapshot carries an extra field `notes: "reach it at 192.168.0.5"` and an extra field `id: 104`
- **THEN** the scan reports both, naming their JSON paths
- **proof:** unit

#### Scenario: Tailscale post examples are allowed only on that post
- **WHEN** the built site contains `192.168.10.0/24` and `100.64.0.0/10` in `writing/tailscale-subnet-router/index.html` and `vpn.svg`, and `192.168.10.0` in any other page
- **THEN** the scan reports only the hit on the other page
- **proof:** unit

#### Scenario: Committed snapshot has no topology
- **WHEN** the scan reads the committed `data/homelab.json`
- **THEN** it reports no finding
- **proof:** unit

#### Scenario: Built site has no topology
- **WHEN** the real content tree is built into a temporary output root and scanned
- **THEN** the scan reports no finding
- **proof:** unit

### Requirement: Build loads and validates the snapshot

The build SHALL load `data/homelab.json` when any sub-page has `layout: catalog`, validate its shape (source repo, 40-hex SHA, strict `syncedAt` not in the future, services with known categories, apps with repo URL and version), fail with field errors naming `data/homelab.json` and the field on any fault, and print a non-fatal warning (in `build` and `check`) when `syncedAt` is older than 90 days. A missing snapshot SHALL fail the build only when a catalog page exists. (S10)

#### Scenario: Malformed snapshot fails the build
- **WHEN** a catalog page exists and `data/homelab.json` has a 12-character SHA, a `syncedAt` of `2026-12-9` and an app row without `version`
- **THEN** the build fails with three field errors naming `data/homelab.json` and `source.sha`, `syncedAt` and `services[0].version`
- **proof:** unit

#### Scenario: Snapshot that is not JSON fails the build
- **WHEN** a catalog page exists and `data/homelab.json` is not valid JSON
- **THEN** the build fails with a field error naming `data/homelab.json`
- **proof:** unit

#### Scenario: Future sync date fails the build
- **WHEN** `syncedAt` is one day after the build date
- **THEN** the build fails with a `syncedAt` field error
- **proof:** unit

#### Scenario: Stale snapshot warns without failing
- **WHEN** `syncedAt` is 91 days before the build date
- **THEN** the build succeeds and warns, naming `data/homelab.json`, `syncedAt` and the age in days
- **proof:** unit

#### Scenario: Missing snapshot fails only with a catalog page
- **WHEN** `data/homelab.json` is absent and a sub-page has `layout: catalog`
- **THEN** the build fails with a field error naming `data/homelab.json`
- **AND** the same tree without the catalog page builds
- **proof:** unit

