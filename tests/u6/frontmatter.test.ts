/**
 * Sub-page frontmatter (S2): which fields are required, which are checked, how
 * siblings sort, and which sub-pages have no place in the tree.
 *
 * Every failing scenario builds a committed fixture tree. A build reports all
 * of its field errors together, so each fixture carries every faulty page its
 * scenario names.
 */

import { describe, expect, it } from "vitest";

import { sortAdrs, sortSiblings } from "../../src/content-transforms.ts";
import { itemsOfKind, loadContent } from "../../src/content-source.ts";
import { buildProjectCatalog } from "../../src/project-catalog.ts";
import { buildSubPageCatalog, childrenOf } from "../../src/subpage-catalog.ts";
import { TEST_BUILD_DATE, expectBuildFailure } from "../u1/helpers.ts";
import { buildFixture, fixture, readPage } from "./helpers.ts";

async function buildErrors(name: string) {
  const failure = await expectBuildFailure(buildFixture(name));
  return failure.errors;
}

async function loadCatalog(name: string) {
  const { items } = await loadContent({ repoRoot: fixture(name) });
  const projects = buildProjectCatalog(itemsOfKind(items, "project"), {
    buildDate: TEST_BUILD_DATE,
  });
  return buildSubPageCatalog(itemsOfKind(items, "subpage"), projects.projects, {
    buildDate: TEST_BUILD_DATE,
  });
}

describe("Sub-page frontmatter is validated", () => {
  it("Scenario: Sub-page without title or summary fails the build", async () => {
    const errors = await buildErrors("fm-required");

    expect(errors).toEqual([
      expect.objectContaining({
        path: "content/projects/alpha/notes/index.md",
        field: "title",
      }),
      expect.objectContaining({
        path: "content/projects/alpha/other/index.md",
        field: "summary",
      }),
    ]);
  });

  it("Scenario: Non-integer order fails the build", async () => {
    const errors = await buildErrors("fm-order");

    expect(errors).toEqual([
      expect.objectContaining({
        path: "content/projects/alpha/one/index.md",
        field: "order",
      }),
      expect.objectContaining({
        path: "content/projects/alpha/two/index.md",
        field: "order",
      }),
    ]);
  });

  it("Scenario: Siblings sort by order then slug", async () => {
    const { pages, errors } = await loadCatalog("fm-siblings");

    expect(errors).toEqual([]);
    expect(childrenOf(pages, "top", []).map((page) => page.slug)).toEqual([
      "zeta",
      "alpha",
      "beta",
      "gamma",
    ]);
    expect(
      sortSiblings([
        { slug: "gamma" },
        { slug: "beta", order: 2 },
        { slug: "alpha", order: 2 },
        { slug: "zeta", order: 1 },
      ]).map((page) => page.slug),
    ).toEqual(["zeta", "alpha", "beta", "gamma"]);
  });

  it("Scenario: Unknown sub-page keys are ignored", async () => {
    const { outputRoot } = await buildFixture("fm-unknown-keys");

    const html = await readPage(outputRoot, "/projects/alpha/notes/");
    expect(html).toContain("Notes");
    expect(html).not.toContain("sunny");
  });

  it("Scenario: Unknown layout fails the build", async () => {
    const errors = await buildErrors("fm-layout");

    expect(errors).toEqual([
      expect.objectContaining({
        path: "content/projects/alpha/gallery/index.md",
        field: "layout",
      }),
    ]);
    expect(errors[0]?.message).toContain("gallery");
  });

  it("Scenario: Sub-page without a parent page fails the build", async () => {
    const errors = await buildErrors("fm-parent");

    expect(errors).toEqual([
      expect.objectContaining({
        path: "content/projects/alpha/img/deep/index.md",
        field: "parent",
      }),
    ]);
    expect(errors[0]?.message).toContain("no parent page");
    expect(errors[0]?.message).toContain("content/projects/alpha/img/index.md");
  });

  it("keeps the sub-page's own fields, with the project and segments split", async () => {
    const { pages } = await loadCatalog("fm-siblings");

    expect(pages.find((page) => page.slug === "zeta")).toEqual({
      projectSlug: "top",
      segments: ["zeta"],
      slug: "zeta",
      title: "Zeta",
      summary: "One line about Zeta.",
      order: 1,
      related: [],
      body: expect.stringContaining("A paragraph about this page."),
      sourcePath: "content/projects/top/zeta/index.md",
    });
  });
});

describe("ADR pages carry a status and a date", () => {
  it("Scenario: ADR status must be accepted or superseded", async () => {
    const errors = await buildErrors("fm-adr-status");

    expect(errors).toEqual([
      expect.objectContaining({
        path: "content/projects/alpha/decisions/draft/index.md",
        field: "status",
      }),
      expect.objectContaining({
        path: "content/projects/alpha/decisions/nostatus/index.md",
        field: "status",
      }),
    ]);
  });

  it("Scenario: ADR date must be a strict calendar date", async () => {
    const errors = await buildErrors("fm-adr-date");

    expect(errors).toEqual([
      expect.objectContaining({
        path: "content/projects/alpha/decisions/badmonth/index.md",
        field: "date",
      }),
      expect.objectContaining({
        path: "content/projects/alpha/decisions/nodate/index.md",
        field: "date",
      }),
    ]);
  });

  it("Scenario: Superseded ADR without supersededBy fails the build", async () => {
    const errors = await buildErrors("fm-adr-no-successor");

    expect(errors).toEqual([
      expect.objectContaining({
        path: "content/projects/alpha/decisions/old/index.md",
        field: "supersededBy",
      }),
    ]);
  });

  it("Scenario: supersededBy naming no sibling ADR fails the build", async () => {
    const errors = await buildErrors("fm-adr-bad-successor");

    expect(errors).toEqual([
      expect.objectContaining({
        path: "content/projects/alpha/decisions/old/index.md",
        field: "supersededBy",
      }),
    ]);
    expect(errors[0]?.message).toContain("no-such-adr");
  });

  it("Scenario: Decisions page without ADR children fails the build", async () => {
    const errors = await buildErrors("fm-adr-empty");

    expect(errors).toEqual([
      expect.objectContaining({
        path: "content/projects/alpha/decisions/index.md",
        field: "layout",
      }),
    ]);
    expect(errors[0]?.message).toContain("no ADR pages");
  });

  it("keeps an ADR's status, date and successor, and ignores them on other pages", async () => {
    const { pages, errors } = await loadCatalog("fm-adr-valid");

    expect(errors).toEqual([]);
    const adr = (slug: string) => pages.find((page) => page.slug === slug);
    expect(adr("old")).toMatchObject({
      status: "superseded",
      date: "2026-01-01",
      supersededBy: "new",
    });
    expect(adr("new")).toMatchObject({
      status: "accepted",
      date: "2026-02-01",
    });
    expect(adr("new")?.supersededBy).toBeUndefined();
    for (const slug of ["decisions", "notes", "deeper"]) {
      expect(adr(slug)?.status).toBeUndefined();
      expect(adr(slug)?.date).toBeUndefined();
      expect(adr(slug)?.supersededBy).toBeUndefined();
    }
  });

  it("orders ADR pages by order, then date, then slug", () => {
    expect(
      sortAdrs([
        { slug: "c", date: "2026-01-01" },
        { slug: "a", date: "2026-03-01" },
        { slug: "b", order: 1, date: "2026-05-01" },
        { slug: "e", date: "2026-03-01" },
        { slug: "d" },
        { slug: "f", order: 1, date: "2026-04-01" },
      ]).map((page) => page.slug),
    ).toEqual(["f", "b", "c", "a", "e", "d"]);
  });
});
