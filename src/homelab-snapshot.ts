/**
 * HomelabSnapshot — load and validate the committed `data/homelab.json` the
 * catalog page renders (S10). The build reads it only when a sub-page has
 * `layout: catalog`, so a tree without one never needs the file.
 *
 * The validated snapshot is rebuilt from the fields this file knows, so a field
 * added to the file later never reaches a renderer unreviewed; the leak scan
 * (S9) reads values rather than keys and covers such a field in the file itself.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";

import {
  STALE_AFTER_DAYS,
  generateSlug,
  parseIsoDate,
} from "./content-transforms.ts";
import { fieldError, fieldWarning } from "./errors.ts";
import type {
  BuildWarning,
  FieldError,
  HomelabCategory,
  HomelabService,
  HomelabSnapshot,
} from "./types.ts";

/** Repository-relative path of the committed snapshot. */
export const SNAPSHOT_PATH = "data/homelab.json";

export interface HomelabSnapshotResult {
  /** Absent whenever `errors` is non-empty. */
  readonly snapshot?: HomelabSnapshot;
  readonly errors: FieldError[];
  readonly warnings: BuildWarning[];
}

export interface LoadHomelabSnapshotOptions {
  /** The build's own date, `YYYY-MM-DD`, injected rather than read from a clock. */
  readonly buildDate: string;
}

const SHA = /^[0-9a-f]{40}$/;
const OWNER_REPO = /^[\w.-]+\/[\w.-]+$/;
const GITHUB_URL = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/;
const CATEGORIES: readonly HomelabCategory[] = ["app", "network", "delivery"];

type Raw = Readonly<Record<string, unknown>>;
type Fail = (field: string, message: string) => void;

function isRecord(value: unknown): value is Raw {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

function describeCause(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

/** Read {@link SNAPSHOT_PATH} below `repoRoot` and validate it. */
export async function loadHomelabSnapshot(
  repoRoot: string,
  options: LoadHomelabSnapshotOptions,
): Promise<HomelabSnapshotResult> {
  const unusable = (message: string): HomelabSnapshotResult => ({
    errors: [fieldError(SNAPSHOT_PATH, "file", message)],
    warnings: [],
  });

  let text: string;
  try {
    text = await readFile(path.join(repoRoot, SNAPSHOT_PATH), "utf8");
  } catch (cause) {
    return unusable(
      (cause as { code?: unknown }).code === "ENOENT"
        ? "is missing, and a catalog page renders it. Write it with npm run sync:homelab."
        : `could not be read: ${describeCause(cause)}`,
    );
  }

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (cause) {
    return unusable(`is not valid JSON: ${describeCause(cause)}`);
  }

  return validateHomelabSnapshot(raw, options.buildDate);
}

/** Validate parsed snapshot JSON: shape, SHA, `syncedAt` and its age. */
export function validateHomelabSnapshot(
  raw: unknown,
  buildDate: string,
): HomelabSnapshotResult {
  const errors: FieldError[] = [];
  const warnings: BuildWarning[] = [];
  const fail: Fail = (field, message) => {
    errors.push(fieldError(SNAPSHOT_PATH, field, message));
  };

  if (!isRecord(raw)) {
    fail("(root)", "must be a JSON object.");
    return { errors, warnings };
  }

  const source = readSource(raw["source"], fail);
  const syncedAt = readSyncedAt(raw["syncedAt"], buildDate, fail);
  const services = readServices(raw["services"], fail);

  if (syncedAt !== undefined) {
    const age = daysBefore(syncedAt, buildDate);
    if (age > STALE_AFTER_DAYS) {
      warnings.push(
        fieldWarning(
          SNAPSHOT_PATH,
          "syncedAt",
          `is ${String(age)} days old, past the ${String(STALE_AFTER_DAYS)}-day limit. ` +
            "Run npm run sync:homelab, review the diff and commit it.",
        ),
      );
    }
  }

  if (
    errors.length > 0 ||
    source === undefined ||
    syncedAt === undefined ||
    services === undefined
  ) {
    return { errors, warnings };
  }
  return { snapshot: { source, syncedAt, services }, errors, warnings };
}

function readSource(
  value: unknown,
  fail: Fail,
): HomelabSnapshot["source"] | undefined {
  if (!isRecord(value)) {
    fail("source", "is required and must be an object.");
    return undefined;
  }

  const { repo, url, sha } = value;
  const repoOk = typeof repo === "string" && OWNER_REPO.test(repo);
  const urlOk = typeof url === "string" && GITHUB_URL.test(url);
  const shaOk = typeof sha === "string" && SHA.test(sha);
  if (!repoOk) {
    fail("source.repo", "must be a GitHub repository written as owner/name.");
  }
  if (!urlOk) {
    fail("source.url", "must be the repository's https://github.com/ URL.");
  }
  if (!shaOk) {
    fail(
      "source.sha",
      "must be a full 40-character lowercase hex commit SHA, as git prints it.",
    );
  }
  return repoOk && urlOk && shaOk ? { repo, url, sha } : undefined;
}

/** Days from `date` to `buildDate`, positive when `date` is earlier. Both are strict ISO dates. */
function daysBefore(date: string, buildDate: string): number {
  const from = parseIsoDate(date);
  const to = parseIsoDate(buildDate);
  if (from === null || to === null) return 0;
  const MS_PER_DAY = 86_400_000;
  return Math.round(
    (Date.UTC(to.year, to.month - 1, to.day) -
      Date.UTC(from.year, from.month - 1, from.day)) /
      MS_PER_DAY,
  );
}

function readSyncedAt(
  value: unknown,
  buildDate: string,
  fail: Fail,
): string | undefined {
  if (typeof value !== "string" || parseIsoDate(value) === null) {
    fail(
      "syncedAt",
      `must be an ISO calendar date written as YYYY-MM-DD. Found ${JSON.stringify(value)}.`,
    );
    return undefined;
  }
  if (value > buildDate) {
    fail(
      "syncedAt",
      `is ${value}, after the build date ${buildDate}. A sync cannot have happened in the future.`,
    );
    return undefined;
  }
  return value;
}

function readServices(
  value: unknown,
  fail: Fail,
): readonly HomelabService[] | undefined {
  if (!Array.isArray(value)) {
    fail("services", "is required and must be a list.");
    return undefined;
  }

  const rows = (value as unknown[]).map((row, i) =>
    readService(row, `services[${String(i)}]`, fail),
  );
  return rows.every((row) => row !== undefined) ? rows : undefined;
}

function readService(
  value: unknown,
  at: string,
  fail: Fail,
): HomelabService | undefined {
  if (!isRecord(value)) {
    fail(at, "must be an object.");
    return undefined;
  }

  const { name, category, purpose, repo, version } = value;
  let ok = true;
  const check = (field: string, valid: boolean, message: string): void => {
    if (!valid) {
      fail(`${at}.${field}`, message);
      ok = false;
    }
  };

  check("name", nonEmptyString(name), "is required: the catalog row's name.");
  check(
    "category",
    CATEGORIES.includes(category as HomelabCategory),
    `must be one of ${CATEGORIES.join(", ")}. Found ${JSON.stringify(category)}.`,
  );
  check("purpose", nonEmptyString(purpose), "is required: one line.");
  if (category === "app") {
    check(
      "repo",
      typeof repo === "string" && GITHUB_URL.test(repo),
      "is required on an app row and must be its https://github.com/ URL.",
    );
    check(
      "version",
      nonEmptyString(version),
      "is required on an app row: the pinned release.",
    );
  }
  if (!ok) return undefined;

  return category === "app"
    ? {
        name: name as string,
        category: "app",
        purpose: purpose as string,
        repo: repo as string,
        version: version as string,
      }
    : {
        name: name as string,
        category: category as HomelabCategory,
        purpose: purpose as string,
      };
}

/** The `id` of a catalog table row, which app pages link to as a fragment. */
export function catalogRowId(name: string): string {
  return `service-${generateSlug(name)}`;
}
