/**
 * `verified` dates (S5): the strict date check, the 90-day staleness warning
 * and the way the warning reaches `check` without blocking it.
 *
 * The build date is injected as 2026-12-09, so 2026-09-10 is exactly 90 days
 * old and 2026-09-01 is 99.
 */

import path from "node:path";

import { describe, expect, it } from "vitest";

import { formatCheckReport, runChecks } from "../../src/check-runner.ts";
import { ageInDays } from "../../src/content-transforms.ts";
import { formatWarning } from "../../src/errors.ts";
import { buildProjectCatalog } from "../../src/project-catalog.ts";
import { todayIso } from "../../src/site-builder.ts";
import type { ContentFile } from "../../src/types.ts";
import {
  TEST_SITE,
  expectBuildFailure,
  temporaryOutputRoot,
} from "../u1/helpers.ts";
import { buildFixture, fixture } from "./helpers.ts";

const BUILD_DATE = "2026-12-09";

describe("Verified dates are shown and age-checked", () => {
  it("Scenario: Stale verified date warns without failing", async () => {
    const { manifest } = await buildFixture("fm-verified-stale", {
      buildDate: BUILD_DATE,
    });

    expect(manifest.warnings).toEqual([
      {
        path: "content/projects/alpha/notes/index.md",
        field: "verified",
        message: expect.stringContaining("99 days"),
      },
    ]);
    expect(manifest.warnings.map(formatWarning)).toEqual([
      expect.stringMatching(
        /^warning: content\/projects\/alpha\/notes\/index\.md \[verified\] .*99 days/,
      ),
    ]);
  });

  it("Scenario: Verified exactly 90 days old does not warn", async () => {
    const { manifest } = await buildFixture("fm-verified-90", {
      buildDate: BUILD_DATE,
    });

    expect(manifest.warnings).toEqual([]);
  });

  it("Scenario: Check reports the same warnings and passes", async () => {
    const { manifest } = await buildFixture("fm-verified-stale", {
      buildDate: BUILD_DATE,
    });
    const { dir, cleanup } = await temporaryOutputRoot();
    try {
      const report = await runChecks({
        repoRoot: fixture("fm-verified-stale"),
        outputRoot: path.join(dir, "out"),
        manifestPath: path.join(dir, "build-manifest.json"),
        site: TEST_SITE,
        homeIntro: "An intro.",
        buildDate: BUILD_DATE,
      });

      expect(report.warnings).toEqual(manifest.warnings);
      expect(report.blocking).toBe(false);
      expect(formatCheckReport(report)).toContain(
        "warning: content/projects/alpha/notes/index.md [verified]",
      );
    } finally {
      await cleanup();
    }
  });

  it("Scenario: Malformed verified date fails the build", async () => {
    const failure = await expectBuildFailure(
      buildFixture("fm-verified-malformed", { buildDate: BUILD_DATE }),
    );

    expect(failure.errors).toEqual([
      expect.objectContaining({
        path: "content/projects/alpha/index.md",
        field: "verified",
      }),
    ]);
  });

  it("Scenario: Future verified date fails the build", async () => {
    const failure = await expectBuildFailure(
      buildFixture("fm-verified-future", { buildDate: BUILD_DATE }),
    );

    expect(failure.errors).toEqual([
      expect.objectContaining({
        path: "content/projects/alpha/notes/index.md",
        field: "verified",
      }),
    ]);
  });
});

describe("The build date is the Europe/Berlin day", () => {
  it("Scenario: Build date is the Europe/Berlin day", () => {
    // Winter is UTC+1, summer UTC+2: the Berlin day starts at 23:00 or 22:00 UTC.
    expect(todayIso(new Date("2026-12-09T22:59:59Z"))).toBe("2026-12-09");
    expect(todayIso(new Date("2026-12-09T23:30:00Z"))).toBe("2026-12-10");
    expect(todayIso(new Date("2026-06-30T21:59:59Z"))).toBe("2026-06-30");
    expect(todayIso(new Date("2026-06-30T22:30:00Z"))).toBe("2026-07-01");
    expect(todayIso(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
  });

  it("Scenario: Verified on the Berlin day is not a future date", async () => {
    const { manifest } = await buildFixture("fm-verified-future", {
      startedAt: new Date("2026-12-09T23:30:00Z"),
    });

    expect(manifest.warnings).toEqual([]);

    const failure = await expectBuildFailure(
      buildFixture("fm-verified-future", {
        startedAt: new Date("2026-12-09T22:30:00Z"),
      }),
    );
    expect(failure.errors).toEqual([
      expect.objectContaining({
        path: "content/projects/alpha/notes/index.md",
        field: "verified",
      }),
    ]);
  });
});

describe("ageInDays", () => {
  it("counts whole days from the date to the build date", () => {
    expect(ageInDays("2026-09-10", BUILD_DATE)).toBe(90);
    expect(ageInDays("2026-09-01", BUILD_DATE)).toBe(99);
    expect(ageInDays(BUILD_DATE, BUILD_DATE)).toBe(0);
    expect(ageInDays("2024-02-28", "2024-03-01")).toBe(2);
    expect(ageInDays("2025-12-31", "2026-01-01")).toBe(1);
  });

  it("is negative for a date after the build date", () => {
    expect(ageInDays("2026-12-10", BUILD_DATE)).toBe(-1);
  });

  it("refuses a value that is not a strict calendar date", () => {
    expect(() => ageInDays("2026-12-1", BUILD_DATE)).toThrow("2026-12-1");
    expect(() => ageInDays(BUILD_DATE, "09/12/2026")).toThrow("09/12/2026");
  });
});

function aProjectFile(frontMatter: Record<string, unknown>): ContentFile {
  return {
    path: "content/projects/alpha/index.md",
    directory: "content/projects/alpha",
    kind: "project",
    slug: "alpha",
    segments: ["alpha"],
    frontMatter: {
      name: "Alpha",
      summary: "A one-line summary.",
      year: 2026,
      type: "CLI",
      tools: ["TypeScript"],
      repo: "https://github.com/Rue-Asha/alpha",
      ...frontMatter,
    },
    body: "Body text.",
    isDraft: false,
    assets: [],
  };
}

function catalogOf(frontMatter: Record<string, unknown>) {
  return buildProjectCatalog([aProjectFile(frontMatter)], {
    buildDate: BUILD_DATE,
  });
}

describe("Project verified date", () => {
  it("keeps a verified date and warns for nothing when it is recent", () => {
    const result = catalogOf({ verified: "2026-12-01" });

    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.projects[0]?.verified).toBe("2026-12-01");
  });

  it("carries no verified date, error or warning when the field is absent", () => {
    const result = catalogOf({});

    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.projects[0]).not.toHaveProperty("verified");
  });

  it("warns from the 91st day, naming the file and the age", () => {
    expect(catalogOf({ verified: "2026-09-10" }).warnings).toEqual([]);
    expect(catalogOf({ verified: "2026-09-09" }).warnings).toEqual([
      {
        path: "content/projects/alpha/index.md",
        field: "verified",
        message: expect.stringContaining("91 days"),
      },
    ]);
  });

  it("still lists a stale project, since a warning never drops a page", () => {
    expect(catalogOf({ verified: "2026-01-01" }).projects).toHaveLength(1);
  });

  it("rejects a verified value that is not a strict past or present date", () => {
    for (const verified of [
      "2026-12-1",
      "2026-02-30",
      "2026-12-10",
      "Dec 1, 2026",
      "2026-12-01T10:00:00Z",
      2026,
      null,
    ]) {
      const result = catalogOf({ verified });
      expect(result.errors, String(verified)).toEqual([
        expect.objectContaining({
          path: "content/projects/alpha/index.md",
          field: "verified",
        }),
      ]);
      expect(result.projects).toEqual([]);
      expect(result.warnings).toEqual([]);
    }
  });
});
