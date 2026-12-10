/**
 * Shared test helpers for U6.
 *
 * Only what U1's helpers do not already provide. `TEST_SITE`, `TEST_BUILD_DATE`
 * and `expectBuildFailure` are imported from `../u1/helpers.ts` rather than
 * redefined, so the copies cannot drift.
 *
 * Every build writes to its own directory under the OS temp directory, never to
 * `dist/`, and those directories are removed when the test file finishes.
 */

import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll } from "vitest";

import { homeIntro, profile, site } from "../../site.config.ts";
import {
  type BuildOptions,
  buildSite,
  todayIso,
} from "../../src/site-builder.ts";
import type { BuildManifest } from "../../src/types.ts";
import { TEST_BUILD_DATE, TEST_SITE } from "../u1/helpers.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** Absolute path of the repository root — the real content tree the build reads. */
export const REPO_ROOT = path.resolve(HERE, "..", "..");

/** Absolute path of a committed U6 fixture tree, used as a repository root. */
export function fixture(name: string): string {
  return path.join(HERE, "fixtures", name);
}

export interface BuiltSite {
  readonly outputRoot: string;
  readonly manifest: BuildManifest;
}

const temporaryDirectories: string[] = [];

afterAll(async () => {
  await Promise.all(
    temporaryDirectories.map((dir) =>
      rm(dir, { recursive: true, force: true }),
    ),
  );
});

async function buildIntoTemporaryRoot(
  options: Omit<BuildOptions, "outputRoot" | "manifestPath">,
): Promise<BuiltSite> {
  const dir = await mkdtemp(path.join(tmpdir(), "u6-site-"));
  temporaryDirectories.push(dir);
  const outputRoot = path.join(dir, "out");
  const manifest = await buildSite({
    ...options,
    outputRoot,
    manifestPath: path.join(dir, "manifest.json"),
  });
  return { outputRoot, manifest };
}

/**
 * Build `tests/u6/fixtures/<name>` with a fixed build date, or with the build's own
 * date taken from `startedAt`. A build with field
 * errors rejects with the `BuildFailedError`, for `expectBuildFailure`.
 */
export function buildFixture(
  name: string,
  options: { buildDate?: string; startedAt?: Date } = {},
): Promise<BuiltSite> {
  return buildIntoTemporaryRoot({
    repoRoot: fixture(name),
    site: TEST_SITE,
    homeIntro: "An intro.",
    ...(options.startedAt === undefined
      ? { buildDate: options.buildDate ?? TEST_BUILD_DATE }
      : { startedAt: options.startedAt }),
  });
}

let realSite: Promise<BuiltSite> | undefined;

/**
 * Build the repository's own content tree, once per test file.
 *
 * Dated today rather than with `TEST_BUILD_DATE`: the real content carries
 * `verified` and `syncedAt` dates a fixed past build date would reject as
 * future dates (design.md § Decisions).
 */
export function buildRealSite(): Promise<BuiltSite> {
  realSite ??= buildIntoTemporaryRoot({
    repoRoot: REPO_ROOT,
    site,
    homeIntro,
    profile,
    buildDate: todayIso(),
  });
  return realSite;
}

/** The HTML of the page served at `sitePath`, e.g. `/projects/homelab/`. */
export async function readPage(
  outputRoot: string,
  sitePath: string,
): Promise<string> {
  const relative = sitePath.replace(/^\/+/, "");
  const file =
    relative === "" || relative.endsWith("/")
      ? `${relative}index.html`
      : relative;
  return readFile(path.join(outputRoot, file), "utf8");
}
