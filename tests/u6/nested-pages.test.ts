/**
 * Nested project pages (S1): which directories become sub-pages, where their
 * pages and files land, which layouts fail the build, and what the build hands
 * each page's renderer.
 *
 * Every build runs over a committed fixture tree into a temporary output root.
 *
 * The renderer, related and snapshot modules are spied on rather than replaced:
 * every call goes through to the real code unless a test overrides one call.
 * That is what lets the render-loop tests read the section nav, ADR cards and
 * catalog data the build assembled while the renderers that print them are
 * still another unit's.
 */

import { access, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { checkBuiltOutput } from "../../src/check-runner.ts";
import { itemsOfKind, loadContent } from "../../src/content-source.ts";
import { loadHomelabSnapshot } from "../../src/homelab-snapshot.ts";
import { renderPost, renderProject } from "../../src/page-renderer/pages.ts";
import { renderSubPage } from "../../src/page-renderer/sections.ts";
import { resolveRelated } from "../../src/related.ts";
import { buildSite } from "../../src/site-builder.ts";
import type { HomelabSnapshot, RelatedLink } from "../../src/types.ts";
import {
  TEST_BUILD_DATE,
  TEST_SITE,
  expectBuildFailure,
} from "../u1/helpers.ts";
import { buildFixture, fixture, readPage } from "./helpers.ts";

vi.mock("../../src/page-renderer/pages.ts", { spy: true });
vi.mock("../../src/page-renderer/sections.ts", { spy: true });
vi.mock("../../src/related.ts", { spy: true });
vi.mock("../../src/homelab-snapshot.ts", { spy: true });

beforeEach(() => {
  vi.clearAllMocks();
});

async function exists(target: string): Promise<boolean> {
  try {
    await access(target);
    return true;
  } catch {
    return false;
  }
}

const failedBuildRoots: string[] = [];

afterAll(async () => {
  await Promise.all(
    failedBuildRoots.map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

/**
 * Build a fixture that must fail, into an output root the test can inspect
 * afterwards. `buildFixture` hides its output root, and "nothing is written" is
 * part of what these scenarios assert.
 */
async function failedBuild(name: string): Promise<{
  errors: readonly { path: string; field: string; message: string }[];
  outputRoot: string;
  manifestPath: string;
}> {
  const dir = await mkdtemp(path.join(tmpdir(), "u6-nested-"));
  failedBuildRoots.push(dir);
  const outputRoot = path.join(dir, "out");
  const manifestPath = path.join(dir, "manifest.json");
  const failure = await expectBuildFailure(
    buildSite({
      repoRoot: fixture(name),
      outputRoot,
      manifestPath,
      site: TEST_SITE,
      homeIntro: "An intro.",
      buildDate: TEST_BUILD_DATE,
    }),
  );
  return { errors: failure.errors, outputRoot, manifestPath };
}

describe("Project sub-pages build to nested URLs", () => {
  it("Scenario: Sub-page builds beside its project", async () => {
    const { outputRoot, manifest } = await buildFixture("nested-site");

    expect(
      await exists(path.join(outputRoot, "projects/alpha/notes/index.html")),
    ).toBe(true);
    expect(manifest.sourceToOutput).toContainEqual({
      sourcePath: "content/projects/alpha/notes/index.md",
      outputPath: "projects/alpha/notes/index.html",
      kind: "subpage",
    });

    const checks = await checkBuiltOutput(outputRoot, manifest);
    expect(checks.failures).toEqual([]);
    expect(checks.pageCoverageResult).toBe("pass");
    expect(checks.internalLinkResult).toBe("pass");
  });

  it("Scenario: Second-level sub-page builds", async () => {
    const { outputRoot } = await buildFixture("nested-site");

    expect(
      await exists(
        path.join(outputRoot, "projects/alpha/decisions/first/index.html"),
      ),
    ).toBe(true);
  });

  it("Scenario: Depth three below a project fails the build", async () => {
    const { errors, outputRoot, manifestPath } =
      await failedBuild("nested-depth");

    expect(errors.map((error) => error.path)).toContain(
      "content/projects/alpha/a/b/c/index.md",
    );
    expect(await exists(outputRoot)).toBe(false);
    expect(await exists(manifestPath)).toBe(false);
  });

  it("Scenario: Non-kebab sub-page segment fails the build", async () => {
    const { errors } = await failedBuild("nested-kebab");

    expect(errors).toContainEqual(
      expect.objectContaining({
        path: "content/projects/alpha/Bad_Notes",
        field: "slug",
      }),
    );
  });

  it("Scenario: Post directories stay flat", async () => {
    const { outputRoot, manifest } = await buildFixture("nested-site");

    expect(
      await exists(path.join(outputRoot, "writing/a-post/extra/index.html")),
    ).toBe(false);
    expect(
      manifest.sourceToOutput.some((row) =>
        row.sourcePath.includes("a-post/extra"),
      ),
    ).toBe(false);
    expect(
      await readFile(
        path.join(outputRoot, "writing/a-post/extra/index.md"),
        "utf8",
      ),
    ).toBe(
      await readFile(
        path.join(
          fixture("nested-site"),
          "content/posts/a-post/extra/index.md",
        ),
        "utf8",
      ),
    );
  });

  it("emits each sub-page with its segments below the kind root", async () => {
    const { items, errors } = await loadContent({
      repoRoot: fixture("nested-site"),
    });

    expect(errors).toEqual([]);
    expect(
      itemsOfKind(items, "subpage").map((item) => ({
        path: item.path,
        slug: item.slug,
        segments: item.segments,
      })),
    ).toEqual([
      {
        path: "content/projects/alpha/decisions/index.md",
        slug: "decisions",
        segments: ["alpha", "decisions"],
      },
      {
        path: "content/projects/alpha/decisions/first/index.md",
        slug: "first",
        segments: ["alpha", "decisions", "first"],
      },
      {
        path: "content/projects/alpha/notes/index.md",
        slug: "notes",
        segments: ["alpha", "notes"],
      },
    ]);
  });

  it("drops a draft sub-page together with everything below it", async () => {
    const { items, errors } = await loadContent({
      repoRoot: fixture("nested-draft"),
    });

    expect(errors).toEqual([]);
    expect(itemsOfKind(items, "subpage").map((item) => item.path)).toEqual([
      "content/projects/alpha/shown/index.md",
    ]);
  });

  it("reports the depth error once, without walking below it", async () => {
    const { errors } = await failedBuild("nested-depth");

    expect(
      errors.filter((error) => error.path.startsWith("content/projects/")),
    ).toEqual([
      expect.objectContaining({
        path: "content/projects/alpha/a/b/c/index.md",
        field: "depth",
      }),
    ]);
  });
});

describe("Assets belong to the page that owns them", () => {
  it("Scenario: Assets are copied beside the page that owns them", async () => {
    const { outputRoot } = await buildFixture("nested-site");

    expect(
      await exists(path.join(outputRoot, "projects/alpha/notes/diagram.svg")),
    ).toBe(true);
    expect(
      await exists(path.join(outputRoot, "projects/alpha/notes/index.md")),
    ).toBe(false);
  });

  it("Scenario: Directory without index.md stays the parent's assets", async () => {
    const { outputRoot, manifest } = await buildFixture("nested-site");

    expect(
      await exists(path.join(outputRoot, "projects/alpha/img/photo.png")),
    ).toBe(true);
    expect(
      await exists(path.join(outputRoot, "projects/alpha/img/index.html")),
    ).toBe(false);
    expect(
      manifest.pagesWritten.some((page) =>
        page.startsWith("projects/alpha/img"),
      ),
    ).toBe(false);
  });

  it("Scenario: Asset colliding with a page path fails the build", async () => {
    const { errors, outputRoot } = await failedBuild("nested-collision");

    const collision = errors.find(
      (error) => error.path === "content/projects/alpha/notes/index.html",
    );
    expect(collision?.message).toMatch(
      /(?<![\w/])projects\/alpha\/notes\/index\.html\b/,
    );
    expect(await exists(outputRoot)).toBe(false);
  });

  it("splits a project's files between it and each sub-page below it", async () => {
    const { items } = await loadContent({ repoRoot: fixture("nested-site") });

    expect(
      Object.fromEntries(items.map((item) => [item.path, item.assets])),
    ).toEqual({
      "content/posts/a-post/index.md": ["content/posts/a-post/extra/index.md"],
      "content/projects/alpha/index.md": [
        "content/projects/alpha/img/photo.png",
      ],
      "content/projects/alpha/decisions/index.md": [],
      "content/projects/alpha/decisions/first/index.md": [
        "content/projects/alpha/decisions/first/chart.svg",
      ],
      "content/projects/alpha/notes/index.md": [
        "content/projects/alpha/notes/diagram.svg",
      ],
      "content/projects/beta/index.md": [],
    });
  });

  it("copies a second-level sub-page's assets beside it", async () => {
    const { outputRoot } = await buildFixture("nested-site");

    expect(
      await exists(
        path.join(outputRoot, "projects/alpha/decisions/first/chart.svg"),
      ),
    ).toBe(true);
  });

  it("copies nothing of a draft sub-page as its parent's assets", async () => {
    const { items } = await loadContent({ repoRoot: fixture("nested-draft") });

    expect(items.find((item) => item.kind === "project")?.assets).toEqual([]);
  });
});

describe("Sub-pages stay out of listings", () => {
  it("Scenario: Sub-pages stay out of listings and the feed", async () => {
    const { outputRoot } = await buildFixture("nested-site");
    const projectLinks = (html: string): string[] =>
      [
        ...html.matchAll(/href="([^"]*)" data-testid="project-row-name-link"/g),
      ].map((match) => match[1] ?? "");

    expect(projectLinks(await readPage(outputRoot, "/projects/"))).toEqual([
      "/projects/alpha/",
      "/projects/beta/",
    ]);
    expect(projectLinks(await readPage(outputRoot, "/"))).toEqual([
      "/projects/alpha/",
      "/projects/beta/",
    ]);

    for (const sitePath of [
      "/",
      "/projects/",
      "/projects/alpha/",
      "/projects/alpha/notes/",
      "/projects/alpha/decisions/first/",
    ]) {
      expect(await readPage(outputRoot, sitePath), sitePath).toContain(
        "projects 02",
      );
    }

    const nextUnit = async (sitePath: string): Promise<string | undefined> =>
      /<nav class="nextnav" aria-label="More projects">\s*<a class="nextnav__link panel" href="([^"]*)"/.exec(
        await readPage(outputRoot, sitePath),
      )?.[1];
    expect(await nextUnit("/projects/alpha/")).toBe("/projects/beta/");
    expect(await nextUnit("/projects/beta/")).toBe("/projects/alpha/");

    const feed = await readPage(outputRoot, "/feed.xml");
    expect(feed.match(/<entry>/g)).toHaveLength(1);
    expect(feed).toContain("https://rue-asha.github.io/writing/a-post/");
    expect(feed).not.toContain("/projects/");

    const sitemap = await readPage(outputRoot, "/sitemap.xml");
    for (const sitePath of [
      "/projects/alpha/notes/",
      "/projects/alpha/decisions/",
      "/projects/alpha/decisions/first/",
    ]) {
      expect(sitemap).toContain(
        `<loc>https://rue-asha.github.io${sitePath}</loc>`,
      );
    }
  });
});

const SNAPSHOT: HomelabSnapshot = {
  source: {
    repo: "Rue-Asha/Homelab-Managment",
    url: "https://github.com/Rue-Asha/Homelab-Managment",
    sha: "0123456789abcdef0123456789abcdef01234567",
  },
  syncedAt: "2026-09-01",
  services: [
    {
      name: "Alpha",
      category: "app",
      purpose: "Runs the alpha app.",
      repo: "https://github.com/Rue-Asha/alpha",
      version: "1.2.3",
    },
  ],
};

const LINK_TO_POST: RelatedLink = { path: "/writing/a-post/", title: "A post" };
const LINK_TO_NOTES: RelatedLink = {
  path: "/projects/alpha/notes/",
  title: "Notes",
};
const LINK_TO_ALPHA: RelatedLink = { path: "/projects/alpha/", title: "Alpha" };

describe("Sub-page render loop", () => {
  async function buildSections(): Promise<void> {
    vi.mocked(loadHomelabSnapshot).mockResolvedValueOnce({
      snapshot: SNAPSHOT,
      errors: [],
      warnings: [],
    });
    vi.mocked(resolveRelated).mockReturnValueOnce({
      links: new Map([
        ["content/projects/alpha/index.md", [LINK_TO_NOTES]],
        ["content/projects/alpha/notes/index.md", [LINK_TO_POST]],
        ["content/posts/a-post/index.md", [LINK_TO_ALPHA]],
      ]),
      errors: [],
    });
    await buildFixture("nested-sections");
  }

  function subPageCall(sourcePath: string) {
    const call = vi
      .mocked(renderSubPage)
      .mock.calls.find(([page]) => page.sourcePath === sourcePath);
    if (call === undefined) throw new Error(`${sourcePath} was not rendered`);
    return { page: call[0], extras: call[2] };
  }

  function projectExtras(slug: string) {
    const call = vi
      .mocked(renderProject)
      .mock.calls.find(([project]) => project.slug === slug);
    if (call === undefined) throw new Error(`${slug} was not rendered`);
    return call[4];
  }

  const SECTIONS = [
    { title: "Catalog", path: "/projects/alpha/catalog/" },
    { title: "Decisions", path: "/projects/alpha/decisions/" },
    { title: "Notes", path: "/projects/alpha/notes/" },
  ];

  it("gives the project page and each sub-page the section nav", async () => {
    await buildSections();

    expect(projectExtras("alpha")?.sectionNav).toEqual({
      overview: { title: "Overview", path: "/projects/alpha/" },
      children: SECTIONS,
      currentPath: "/projects/alpha/",
      mode: "page",
    });
    expect(
      subPageCall("content/projects/alpha/notes/index.md").extras.sectionNav,
    ).toEqual({
      overview: { title: "Overview", path: "/projects/alpha/" },
      children: SECTIONS,
      currentPath: "/projects/alpha/notes/",
      mode: "page",
    });
  });

  it("marks the parent section on a page two levels down", async () => {
    await buildSections();

    expect(
      subPageCall("content/projects/alpha/decisions/first/index.md").extras
        .sectionNav,
    ).toMatchObject({
      currentPath: "/projects/alpha/decisions/",
      mode: "ancestor",
    });
  });

  it("gives a project without sub-pages no section nav", async () => {
    await buildSections();

    expect(projectExtras("gamma")?.sectionNav).toBeUndefined();
  });

  it("gives a decisions page one ADR card per child, with the successor", async () => {
    await buildSections();
    const { extras } = subPageCall("content/projects/alpha/decisions/index.md");

    expect(
      extras.adrCards?.map((card) => ({
        slug: card.page.slug,
        path: card.path,
        successor: card.successor,
      })),
    ).toEqual([
      {
        slug: "first",
        path: "/projects/alpha/decisions/first/",
        successor: {
          title: "Second decision",
          path: "/projects/alpha/decisions/second/",
        },
      },
      {
        slug: "second",
        path: "/projects/alpha/decisions/second/",
        successor: undefined,
      },
    ]);
    expect(
      subPageCall("content/projects/alpha/notes/index.md").extras.adrCards,
    ).toBeUndefined();
  });

  it("gives a superseded ADR page its successor and an accepted one none", async () => {
    await buildSections();

    expect(
      subPageCall("content/projects/alpha/decisions/first/index.md").extras
        .successor,
    ).toEqual({
      title: "Second decision",
      path: "/projects/alpha/decisions/second/",
    });
    expect(
      subPageCall("content/projects/alpha/decisions/second/index.md").extras
        .successor,
    ).toBeUndefined();
  });

  it("gives the catalog page the snapshot and each project's repo path", async () => {
    await buildSections();
    const { extras } = subPageCall("content/projects/alpha/catalog/index.md");

    expect(extras.catalog?.snapshot).toBe(SNAPSHOT);
    expect(extras.catalog?.appPaths).toEqual(
      new Map([
        ["https://github.com/Rue-Asha/alpha", "/projects/alpha/"],
        ["https://github.com/Rue-Asha/gamma", "/projects/gamma/"],
      ]),
    );
    expect(
      subPageCall("content/projects/alpha/notes/index.md").extras.catalog,
    ).toBeUndefined();
  });

  it("passes each page its resolved related links", async () => {
    await buildSections();

    expect(projectExtras("alpha")?.related).toEqual([LINK_TO_NOTES]);
    expect(projectExtras("gamma")?.related).toEqual([]);
    expect(
      subPageCall("content/projects/alpha/notes/index.md").extras.related,
    ).toEqual([LINK_TO_POST]);
    expect(
      subPageCall("content/projects/alpha/catalog/index.md").extras.related,
    ).toEqual([]);
    expect(vi.mocked(renderPost).mock.calls[0]?.[4]).toEqual([LINK_TO_ALPHA]);
  });

  it("hands every sub-page its own project", async () => {
    await buildSections();
    const calls = vi.mocked(renderSubPage).mock.calls;

    expect(calls).toHaveLength(5);
    for (const [page, , extras] of calls) {
      expect(extras.project.slug).toBe(page.projectSlug);
    }
  });
});
