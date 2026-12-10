/**
 * Loading and validating the committed snapshot (S10): what makes the build fail,
 * what only warns, and that a tree without a catalog page never reads the file.
 *
 * The build scenarios run over committed fixture trees, each with one project
 * and a `layout: catalog` sub-page. `snapshot-valid` is dated 2026-06-24, which
 * is 91 days before the suite's build date, so it doubles as the stale and the
 * future-date case by moving the build date instead of the file.
 */

import { describe, expect, it } from "vitest";

import {
  SNAPSHOT_PATH,
  catalogRowId,
  loadHomelabSnapshot,
  validateHomelabSnapshot,
} from "../../src/homelab-snapshot.ts";
import { TEST_BUILD_DATE, expectBuildFailure } from "../u1/helpers.ts";
import { buildFixture, fixture } from "./helpers.ts";

const VALID = {
  source: {
    repo: "Rue-Asha/Homelab-Managment",
    url: "https://github.com/Rue-Asha/Homelab-Managment",
    sha: "0123456789abcdef0123456789abcdef01234567",
  },
  syncedAt: "2026-09-01",
  services: [
    {
      name: "Life Manager",
      category: "app",
      purpose: "Weekly-sprint planning.",
      repo: "https://github.com/Rue-Asha/Life-Manager",
      version: "v1.2.3",
    },
    { name: "Pi-hole", category: "network", purpose: "DNS filtering." },
  ],
};

function fieldsOf(raw: unknown): string[] {
  return validateHomelabSnapshot(raw, TEST_BUILD_DATE)
    .errors.map((error) => error.field)
    .sort();
}

describe("Build loads and validates the snapshot", () => {
  it("Scenario: Malformed snapshot fails the build", async () => {
    const failure = await expectBuildFailure(
      buildFixture("snapshot-malformed"),
    );

    expect(failure.errors.map((error) => error.path)).toEqual([
      SNAPSHOT_PATH,
      SNAPSHOT_PATH,
      SNAPSHOT_PATH,
    ]);
    expect(failure.errors.map((error) => error.field).sort()).toEqual([
      "services[0].version",
      "source.sha",
      "syncedAt",
    ]);
  });

  it("Scenario: Snapshot that is not JSON fails the build", async () => {
    const failure = await expectBuildFailure(buildFixture("snapshot-not-json"));

    expect(failure.errors).toHaveLength(1);
    expect(failure.errors[0]?.path).toBe(SNAPSHOT_PATH);
    expect(failure.errors[0]?.message).toContain("not valid JSON");
  });

  it("Scenario: Future sync date fails the build", async () => {
    const failure = await expectBuildFailure(
      buildFixture("snapshot-valid", { buildDate: "2026-06-23" }),
    );

    expect(failure.errors).toHaveLength(1);
    expect(failure.errors[0]?.path).toBe(SNAPSHOT_PATH);
    expect(failure.errors[0]?.field).toBe("syncedAt");
  });

  it("Scenario: Stale snapshot warns without failing", async () => {
    const { manifest } = await buildFixture("snapshot-valid");

    expect(manifest.warnings).toHaveLength(1);
    expect(manifest.warnings[0]?.path).toBe(SNAPSHOT_PATH);
    expect(manifest.warnings[0]?.field).toBe("syncedAt");
    expect(manifest.warnings[0]?.message).toContain("91 days");
  });

  it("does not warn for a snapshot exactly 90 days old", async () => {
    const { manifest } = await buildFixture("snapshot-valid", {
      buildDate: "2026-09-22",
    });

    expect(manifest.warnings).toEqual([]);
  });

  it("Scenario: Missing snapshot fails only with a catalog page", async () => {
    const failure = await expectBuildFailure(buildFixture("snapshot-missing"));

    expect(failure.errors).toHaveLength(1);
    expect(failure.errors[0]?.path).toBe(SNAPSHOT_PATH);
    expect(failure.errors[0]?.message).toContain("missing");

    const { manifest } = await buildFixture("snapshot-no-catalog");
    expect(manifest.warnings).toEqual([]);
  });
});

describe("loadHomelabSnapshot", () => {
  it("returns the validated snapshot", async () => {
    const result = await loadHomelabSnapshot(fixture("snapshot-valid"), {
      buildDate: "2026-06-24",
    });

    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.snapshot?.syncedAt).toBe("2026-06-24");
    expect(result.snapshot?.services.map((service) => service.name)).toEqual([
      "Life Manager",
      "Pi-hole",
    ]);
  });

  it("names a read failure that is not a missing file", async () => {
    const result = await loadHomelabSnapshot(
      fixture("snapshot-valid/data/homelab.json"),
      { buildDate: "2026-06-24" },
    );

    expect(result.snapshot).toBeUndefined();
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]?.message).toContain("could not be read");
  });
});

describe("validateHomelabSnapshot", () => {
  it("accepts a well-formed snapshot and keeps only the known fields", () => {
    const result = validateHomelabSnapshot(
      { ...VALID, notes: "extra", services: [{ ...VALID.services[1], id: 1 }] },
      TEST_BUILD_DATE,
    );

    expect(result.errors).toEqual([]);
    expect(result.snapshot).toEqual({
      ...VALID,
      services: [VALID.services[1]],
    });
  });

  it("rejects anything that is not an object", () => {
    expect(fieldsOf(null)).toEqual(["(root)"]);
    expect(fieldsOf([])).toEqual(["(root)"]);
    expect(fieldsOf("snapshot")).toEqual(["(root)"]);
  });

  it("reports an absent source, date and service list together", () => {
    expect(fieldsOf({})).toEqual(["services", "source", "syncedAt"]);
  });

  it("checks each source field", () => {
    expect(
      fieldsOf({
        ...VALID,
        source: { repo: "Homelab", url: "http://example.com", sha: 7 },
      }),
    ).toEqual(["source.repo", "source.sha", "source.url"]);
    expect(
      fieldsOf({ ...VALID, source: "Rue-Asha/Homelab-Managment" }),
    ).toEqual(["source"]);
  });

  it("requires a lowercase 40-character hex SHA", () => {
    const withSha = (sha: string): unknown => ({
      ...VALID,
      source: { ...VALID.source, sha },
    });

    expect(
      fieldsOf(withSha("0123456789ABCDEF0123456789ABCDEF01234567")),
    ).toEqual(["source.sha"]);
    expect(
      fieldsOf(withSha("0123456789abcdef0123456789abcdef0123456g")),
    ).toEqual(["source.sha"]);
  });

  it("requires syncedAt to be a real calendar day", () => {
    expect(fieldsOf({ ...VALID, syncedAt: "2026-02-30" })).toEqual([
      "syncedAt",
    ]);
    expect(fieldsOf({ ...VALID, syncedAt: 20260901 })).toEqual(["syncedAt"]);
  });

  it("accepts a sync on the build date and rejects the day after", () => {
    expect(fieldsOf({ ...VALID, syncedAt: TEST_BUILD_DATE })).toEqual([]);
    expect(fieldsOf({ ...VALID, syncedAt: "2026-09-24" })).toEqual([
      "syncedAt",
    ]);
  });

  it("indexes each faulty service by its position", () => {
    expect(
      fieldsOf({
        ...VALID,
        services: [
          VALID.services[0],
          { name: "", category: "storage", purpose: 7 },
          "Pi-hole",
        ],
      }),
    ).toEqual([
      "services[1].category",
      "services[1].name",
      "services[1].purpose",
      "services[2]",
    ]);
  });

  it("requires a GitHub repo URL and a version on an app row only", () => {
    expect(
      fieldsOf({
        ...VALID,
        services: [
          { ...VALID.services[0], repo: "Rue-Asha/Life-Manager", version: "" },
        ],
      }),
    ).toEqual(["services[0].repo", "services[0].version"]);
    expect(fieldsOf({ ...VALID, services: [VALID.services[1]] })).toEqual([]);
  });

  it("rejects a service list that is not a list", () => {
    expect(fieldsOf({ ...VALID, services: {} })).toEqual(["services"]);
  });

  it("warns, with the age in days, only for a snapshot older than 90 days", () => {
    const old = validateHomelabSnapshot(
      { ...VALID, syncedAt: "2026-06-24" },
      TEST_BUILD_DATE,
    );
    const edge = validateHomelabSnapshot(
      { ...VALID, syncedAt: "2026-06-25" },
      TEST_BUILD_DATE,
    );

    expect(old.snapshot).toBeDefined();
    expect(old.warnings.map((warning) => warning.message)).toEqual([
      expect.stringContaining("91 days"),
    ]);
    expect(edge.warnings).toEqual([]);
  });
});

describe("catalogRowId", () => {
  it("is service- followed by the slug of the display name", () => {
    expect(catalogRowId("Pi-hole")).toBe("service-pi-hole");
    expect(catalogRowId("Tailscale subnet router")).toBe(
      "service-tailscale-subnet-router",
    );
    expect(catalogRowId("Rues Cooking Hub")).toBe("service-rues-cooking-hub");
  });
});
