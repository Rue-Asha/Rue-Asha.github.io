#!/usr/bin/env node
/**
 * `npm run preview` — serve the built `dist/` on localhost.
 *
 * It serves whatever the last `npm run build` wrote; it never builds. The port
 * comes from `PORT` and defaults to 4173.
 */

import type { AddressInfo } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { startPreview } from "../src/preview-server.ts";
import { DEFAULT_OUTPUT_ROOT } from "../src/site-builder.ts";

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

try {
  const server = await startPreview(path.join(REPO_ROOT, DEFAULT_OUTPUT_ROOT));
  const { address, port } = server.address() as AddressInfo;
  console.log(
    `Serving ${DEFAULT_OUTPUT_ROOT}/ at http://${address}:${String(port)}/`,
  );
} catch (cause) {
  console.error(cause instanceof Error ? cause.message : String(cause));
  process.exitCode = 1;
}
