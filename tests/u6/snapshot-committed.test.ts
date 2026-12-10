/**
 * The committed `data/homelab.json` against the leak scan (S9).
 *
 * The scan reads values, not keys, so this one test also covers any field the
 * sync grows later. It reads the real file, which is the point: the fixtures
 * prove the scanner finds a leak, this proves the file we publish has none.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { SNAPSHOT_PATH } from "../../src/homelab-snapshot.ts";
import { formatLeakFinding, scanSnapshot } from "../../src/leak-scan.ts";
import { REPO_ROOT } from "./helpers.ts";

describe("No topology leaks into the snapshot or the built site", () => {
  it("Scenario: Committed snapshot has no topology", async () => {
    const text = await readFile(path.join(REPO_ROOT, SNAPSHOT_PATH), "utf8");

    const findings = scanSnapshot(JSON.parse(text)).map(formatLeakFinding);

    expect(findings).toEqual([]);
  });
});
