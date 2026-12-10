#!/usr/bin/env node
/**
 * `npm run sync:homelab` — write `data/homelab.json` from the public Homelab repo.
 *
 * `npm run sync:homelab -- [--repo <path>] [--ref <ref>] [--out <file>]`. The
 * work is in `src/homelab-sync.ts`; this only wires the process to it. Exits
 * non-zero, leaving the existing snapshot untouched, on any failure.
 */

import path from "node:path";
import { fileURLToPath } from "node:url";

import { runSyncCli } from "../src/homelab-sync.ts";

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

process.exitCode = await runSyncCli(process.argv.slice(2), {
  env: process.env,
  repoRoot: REPO_ROOT,
  log: console.log,
  error: console.error,
});
