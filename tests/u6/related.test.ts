/**
 * `related` lists (S6): how each catalog reads the key, and how
 * `resolveRelated` turns the paths into links or errors.
 *
 * The renderers are spied on rather than replaced, so the wiring test reads
 * what the build hands them while every call still goes through.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

import { buildPostCatalog } from "../../src/post-catalog.ts";
import { buildProjectCatalog } from "../../src/project-catalog.ts";
import { renderPost, renderProject } from "../../src/page-renderer/pages.ts";
import { renderSubPage } from "../../src/page-renderer/sections.ts";
import { readRelated, resolveRelated } from "../../src/related.ts";
import { buildSubPageCatalog } from "../../src/subpage-catalog.ts";
import type { ContentFile } from "../../src/types.ts";
import { TEST_BUILD_DATE, expectBuildFailure } from "../u1/helpers.ts";
import { buildFixture } from "./helpers.ts";

vi.mock("../../src/page-renderer/pages.ts", { spy: true });
vi.mock("../../src/page-renderer/sections.ts", { spy: true });

beforeEach(() => {
  vi.clearAllMocks();
});

async function buildErrors(name: string) {
  const failure = await expectBuildFailure(buildFixture(name));
  return failure.errors;
}

describe("Related lists link site-internal pages", () => {
  it("Scenario: Unresolved related path fails the build", async () => {
    const errors = await buildErrors("fm-related-unresolved");

    expect(errors).toEqual([
      expect.objectContaining({
        path: "content/projects/alpha/notes/index.md",
        field: "related",
      }),
    ]);
    expect(errors[0]?.message).toContain("/projects/alpha/missing/");
  });

  it("Scenario: Related entry naming a page that failed its own checks adds no second error", async () => {
    const errors = await buildErrors("fm-related-broken-target");

    expect(errors).toEqual([
      expect.objectContaining({
        path: "content/projects/alpha/notes/index.md",
        field: "order",
      }),
    ]);
  });

  it("Scenario: External related URL fails the build", async () => {
    const errors = await buildErrors("fm-related-external");

    expect(errors).toEqual([
      expect.objectContaining({
        path: "content/posts/a-post/index.md",
        field: "related",
      }),
    ]);
    expect(errors[0]?.message).toContain("internal only");
  });

  it("Scenario: Duplicate related entry fails the build", async () => {
    const errors = await buildErrors("fm-related-duplicate");

    expect(errors).toEqual([
      expect.objectContaining({
        path: "content/projects/alpha/index.md",
        field: "related",
      }),
    ]);
    expect(errors[0]?.message).toContain("/writing/a-post/");
  });

  it("Scenario: Self-referencing related entry fails the build", async () => {
    const errors = await buildErrors("fm-related-self");

    expect(errors).toEqual([
      expect.objectContaining({
        path: "content/projects/alpha/notes/index.md",
        field: "related",
      }),
    ]);
    expect(errors[0]?.message).toContain("/projects/alpha/notes/");
  });

  it("hands each renderer its resolved links, in declared order, titled by the target", async () => {
    await buildFixture("fm-related-ok");

    const projectExtras = vi
      .mocked(renderProject)
      .mock.calls.map(([, , , , extras]) => extras?.related);
    expect(projectExtras).toEqual([
      [
        { path: "/projects/alpha/notes/", title: "Notes" },
        { path: "/writing/a-post/", title: "A post" },
      ],
    ]);

    const subPageRelated = Object.fromEntries(
      vi
        .mocked(renderSubPage)
        .mock.calls.map(([page, , extras]) => [page.slug, extras.related]),
    );
    expect(subPageRelated).toEqual({
      notes: [
        { path: "/projects/alpha/decisions/first/", title: "First decision" },
        { path: "/projects/alpha/", title: "Alpha" },
      ],
      decisions: [],
      first: [{ path: "/writing/a-post/", title: "A post" }],
    });

    expect(
      vi.mocked(renderPost).mock.calls.map(([, , , , links]) => links),
    ).toEqual([[{ path: "/projects/alpha/", title: "Alpha" }]]);
  });
});

const PAGES: ReadonlyMap<string, string> = new Map([
  ["/projects/alpha/", "Alpha"],
  ["/projects/alpha/notes/", "Notes"],
  ["/writing/a-post/", "A post"],
]);

function source(related: readonly string[], sitePath = "/projects/alpha/") {
  return { sourcePath: "content/projects/alpha/index.md", sitePath, related };
}

describe("resolveRelated", () => {
  it("resolves every entry to its target's title, in declared order", () => {
    const { links, errors } = resolveRelated(
      [source(["/writing/a-post/", "/projects/alpha/notes/"])],
      PAGES,
    );

    expect(errors).toEqual([]);
    expect(links.get("content/projects/alpha/index.md")).toEqual([
      { path: "/writing/a-post/", title: "A post" },
      { path: "/projects/alpha/notes/", title: "Notes" },
    ]);
  });

  it("gives a page without related entries no links and no errors", () => {
    const { links, errors } = resolveRelated([source([])], PAGES);

    expect(errors).toEqual([]);
    expect(links.size).toBe(0);
  });

  it("rejects every external form, saying related is internal only", () => {
    for (const entry of [
      "https://example.com/",
      "http://example.com/x/",
      "mailto:rue@example.com",
      "//example.com/x/",
    ]) {
      const { errors } = resolveRelated([source([entry])], PAGES);
      expect(errors, entry).toEqual([
        expect.objectContaining({
          path: "content/projects/alpha/index.md",
          field: "related",
          message: expect.stringContaining("internal only"),
        }),
      ]);
    }
  });

  it("matches the site path exactly, so a missing trailing slash is unresolved", () => {
    const { errors } = resolveRelated(
      [source(["/projects/alpha/notes"])],
      PAGES,
    );

    expect(errors).toEqual([
      expect.objectContaining({
        field: "related",
        message: expect.stringContaining("/projects/alpha/notes"),
      }),
    ]);
  });

  it("reports the second and later copies of an entry once each", () => {
    const { errors } = resolveRelated(
      [source(["/writing/a-post/", "/writing/a-post/", "/writing/a-post/"])],
      PAGES,
    );

    expect(errors).toHaveLength(2);
    expect(errors[0]?.message).toContain("/writing/a-post/");
  });

  it("rejects a page listing itself, though it resolves", () => {
    const { errors, links } = resolveRelated(
      [source(["/projects/alpha/", "/writing/a-post/"])],
      PAGES,
    );

    expect(errors).toEqual([
      expect.objectContaining({
        field: "related",
        message: expect.stringContaining("/projects/alpha/"),
      }),
    ]);
    expect(links.get("content/projects/alpha/index.md")).toEqual([
      { path: "/writing/a-post/", title: "A post" },
    ]);
  });

  it("checks each source on its own, so two pages may list the same target", () => {
    const { errors } = resolveRelated(
      [
        source(["/writing/a-post/"]),
        {
          sourcePath: "content/projects/alpha/notes/index.md",
          sitePath: "/projects/alpha/notes/",
          related: ["/writing/a-post/"],
        },
      ],
      PAGES,
    );

    expect(errors).toEqual([]);
  });
});

describe("readRelated", () => {
  const read = (related: unknown) =>
    readRelated(related === undefined ? {} : { related }, "content/x/index.md");

  it("treats an absent or empty key as no related pages", () => {
    expect(read(undefined)).toEqual({ value: [] });
    expect(read(null)).toEqual({ value: [] });
    expect(read([])).toEqual({ value: [] });
  });

  it("keeps the entries in declared order, trimmed", () => {
    expect(read([" /projects/alpha/ ", "/writing/a-post/"])).toEqual({
      value: ["/projects/alpha/", "/writing/a-post/"],
    });
  });

  it("rejects a value that is not a list", () => {
    expect(read("/projects/alpha/")).toEqual({
      error: expect.objectContaining({
        path: "content/x/index.md",
        field: "related",
        message: expect.stringContaining("list"),
      }),
    });
  });

  it("rejects an entry that is not non-empty text", () => {
    for (const entry of [3, "", "  ", null, ["/a/"]]) {
      expect(read(["/projects/alpha/", entry]), JSON.stringify(entry)).toEqual({
        error: expect.objectContaining({ field: "related" }),
      });
    }
  });
});

function fileOf(
  kind: ContentFile["kind"],
  segments: readonly string[],
  frontMatter: Record<string, unknown>,
): ContentFile {
  const directory = `content/${kind === "post" ? "posts" : "projects"}/${segments.join("/")}`;
  return {
    path: `${directory}/index.md`,
    directory,
    kind,
    slug: segments.at(-1) ?? "",
    segments,
    frontMatter,
    body: "Body text.",
    isDraft: false,
    assets: [],
  };
}

const PROJECT_FIELDS = {
  name: "Alpha",
  summary: "A one-line summary.",
  year: 2026,
  type: "CLI",
  tools: ["TypeScript"],
  repo: "https://github.com/Rue-Asha/alpha",
};

describe("Each catalog reads related", () => {
  const related = ["/projects/alpha/", "/writing/a-post/"];

  it("keeps a post's related paths", () => {
    const file = fileOf("post", ["a-post"], {
      title: "A post",
      summary: "A one-line summary.",
      date: "2026-03-12",
      related,
    });

    const result = buildPostCatalog([file], { buildDate: TEST_BUILD_DATE });

    expect(result.errors).toEqual([]);
    expect(result.posts[0]?.related).toEqual(related);
  });

  it("keeps a project's related paths", () => {
    const file = fileOf("project", ["alpha"], { ...PROJECT_FIELDS, related });

    const result = buildProjectCatalog([file], { buildDate: TEST_BUILD_DATE });

    expect(result.errors).toEqual([]);
    expect(result.projects[0]?.related).toEqual(related);
  });

  it("keeps a sub-page's related paths", () => {
    const file = fileOf("subpage", ["alpha", "notes"], {
      title: "Notes",
      summary: "A one-line summary.",
      related,
    });

    const result = buildSubPageCatalog([file], [], {
      buildDate: TEST_BUILD_DATE,
    });

    expect(result.errors).toEqual([]);
    expect(result.pages[0]?.related).toEqual(related);
  });

  it("reports a related value of the wrong shape on every kind", () => {
    const post = fileOf("post", ["a-post"], {
      title: "A post",
      summary: "A one-line summary.",
      date: "2026-03-12",
      related: "/projects/alpha/",
    });
    const project = fileOf("project", ["alpha"], {
      ...PROJECT_FIELDS,
      related: "/projects/alpha/",
    });
    const subPage = fileOf("subpage", ["alpha", "notes"], {
      title: "Notes",
      summary: "A one-line summary.",
      related: "/projects/alpha/",
    });

    const errors = [
      ...buildPostCatalog([post], { buildDate: TEST_BUILD_DATE }).errors,
      ...buildProjectCatalog([project], { buildDate: TEST_BUILD_DATE }).errors,
      ...buildSubPageCatalog([subPage], [], { buildDate: TEST_BUILD_DATE })
        .errors,
    ];

    expect(errors.map((error) => [error.path, error.field])).toEqual([
      ["content/posts/a-post/index.md", "related"],
      ["content/projects/alpha/index.md", "related"],
      ["content/projects/alpha/notes/index.md", "related"],
    ]);
  });
});
