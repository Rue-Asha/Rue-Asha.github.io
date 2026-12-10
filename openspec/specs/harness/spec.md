# harness Specification

## Purpose
TBD - created by archiving change homelab-showcase. Update Purpose after archive.
## Requirements
### Requirement: Harness is declared in AGENTS.md

AGENTS.md SHALL carry a `## Harness` section declaring `proof` as `npm run proof`, `proof-full` as `npm run proof:full`, `run` as `npm run build && npm run preview` with its localhost URL, `ship: pr` and `release: none`, and `package.json` SHALL define those scripts so that `proof` runs `check` then the unit suite and `proof:full` additionally runs `typecheck`, `lint` and `format:check` (mirroring CI). (S22)

#### Scenario: Harness section names the five keys
- **WHEN** AGENTS.md is read
- **THEN** it has a `## Harness` section with the lines `proof: npm run proof`, `proof-full: npm run proof:full`, `run: npm run build && npm run preview → http://localhost:4173`, `ship: pr` and `release: none`
- **proof:** unit

#### Scenario: Proof scripts chain check, tests and the CI checks
- **WHEN** `package.json` is read
- **THEN** `proof` is `npm run check && npm test`
- **AND** `proof:full` is `npm run proof && npm run typecheck && npm run lint && npm run format:check`
- **proof:** unit

#### Scenario: Unit suite prints every passed test name
- **WHEN** `package.json` is read
- **THEN** the `test` script runs `vitest run` with `--coverage` and `--reporter=verbose`, so each passed test is printed by name
- **proof:** unit

#### Scenario: Planning and graph files are outside the formatter
- **WHEN** `npm run format:check` runs in a checkout that contains `openspec/`, `graphify-out/` and `tests/u6/fixtures/`
- **THEN** none of those paths is checked, because `.prettierignore` lists them
- **proof:** unit

### Requirement: Preview serves the built site on localhost

`npm run preview` SHALL serve the built `dist/` directory over HTTP on `127.0.0.1`, on the port in `PORT` (default 4173), mapping directory paths to their `index.html` (a directory path requested without its trailing slash is redirected to the slash form, so the page's relative assets resolve) and answering any missing path with the site's own `404.html` and status 404. (S22)

#### Scenario: Preview serves a built page
- **WHEN** the preview server runs over a built output tree and `GET /projects/` is requested
- **THEN** it answers 200 with the content of `projects/index.html` and a `text/html` content type
- **proof:** unit

#### Scenario: Preview redirects a directory path to its trailing slash
- **WHEN** `GET /projects` and `GET /projects?tab=a` are requested from a built tree where `projects/` is a directory
- **THEN** they answer 301 with `Location: /projects/` and `Location: /projects/?tab=a`
- **AND** `GET /writing/tailscale-subnet-router/vpn.svg`, a file path, answers 200 without a redirect
- **proof:** unit

#### Scenario: Preview serves co-located assets with their type
- **WHEN** `GET /writing/tailscale-subnet-router/vpn.svg` is requested from a built tree containing that file
- **THEN** it answers 200 with content type `image/svg+xml`
- **proof:** unit

#### Scenario: Preview answers a missing path with the 404 page
- **WHEN** `GET /no-such-page/` is requested
- **THEN** it answers status 404 with the content of `404.html`
- **proof:** unit

#### Scenario: Preview answers an unparseable request target with 400 and keeps serving
- **WHEN** the raw request targets `//[`, `//`, `http://[` and `//%zz` are sent to the preview server
- **THEN** each is answered with status 400, and a following `GET /projects/` still answers 200
- **proof:** unit

#### Scenario: Preview listens on localhost at PORT
- **WHEN** the preview server is started with `PORT=4711`
- **THEN** it listens on `127.0.0.1:4711`, and without `PORT` it listens on `127.0.0.1:4173`
- **proof:** unit

