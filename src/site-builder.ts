/**
 * SiteBuilder — the build. Orders the work, fails loudly, and writes the output
 * (BR4.1 to BR4.5, BR5.11).
 *
 * The fail-loudly contract is the single most important behaviour in this unit,
 * and ADR-001 rejected every off-the-shelf generator to obtain it: a build with
 * any field error reports **every** error, each naming the item's
 * repository-relative path and the offending field name, and writes **nothing at
 * all** — no page, no sitemap, no manifest — leaving any previously written
 * output untouched.
 *
 * That last property is why rendering happens entirely in memory before a single
 * byte is written. By the time the write phase starts, every content fault has
 * already been found, so failure is only reachable before anything is written.
 */

import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

import { BuildFailedError, fieldError, sortFieldErrors } from "./errors.ts";
import {
  FEED_OUTPUT_PATH,
  SITEMAP_OUTPUT_PATH,
  buildAtomFeed,
  buildSitemap,
  sortAdrs,
  toSitePath,
} from "./content-transforms.ts";
import { itemsOfKind, loadContent } from "./content-source.ts";
import { buildPostCatalog } from "./post-catalog.ts";
import { buildProjectCatalog } from "./project-catalog.ts";
import { buildSubPageCatalog, childrenOf } from "./subpage-catalog.ts";
import { type RelatedSource, resolveRelated } from "./related.ts";
import { loadHomelabSnapshot } from "./homelab-snapshot.ts";
import {
  createMarkupRenderer,
  extractHeadings,
  unknownFenceLanguages,
} from "./markup-renderer.ts";
import {
  type PageContext,
  type PageDefinition,
  postOutputPath,
  postPath,
  projectOutputPath,
  projectPath,
  renderDocument,
  subPageOutputPath,
  subPagePath,
} from "./page-renderer/shell.ts";
import {
  renderAbout,
  renderHome,
  renderNotFound,
  renderPost,
  renderProject,
  renderProjects,
  renderWriting,
} from "./page-renderer/pages.ts";
import {
  type SectionNavData,
  renderSubPage,
} from "./page-renderer/sections.ts";
import type {
  BuildManifest,
  BuildWarning,
  ContentFile,
  FieldError,
  Post,
  Project,
  RelatedLink,
  SourceOutputRow,
  SiteMetadata,
  SiteProfile,
  SubPage,
} from "./types.ts";

/** Where the build writes, relative to the repository root (CA1). */
export const DEFAULT_OUTPUT_ROOT = "dist";

/**
 * Where the build manifest is recorded.
 *
 * Outside the output tree on purpose: the manifest is a build record, not a page,
 * and writing it into `dist/` would publish it at a real URL.
 */
export const MANIFEST_PATH = ".build/build-manifest.json";

/**
 * The generator's own static assets — the stylesheet and the self-hosted font
 * (U5). Copied into the output root under {@link ASSETS_OUTPUT_DIR}, structure
 * preserved, so the paths the page head references exist in the built site.
 *
 * Resolved from this module rather than from `repoRoot` on purpose: these files
 * belong to the site generator, not to a content tree. Deriving them from
 * `repoRoot` would mean a build of any other tree — every fixture in the test
 * suite — emitted pages linking a stylesheet that was never copied, which is
 * exactly the fault the integration tests exist to catch.
 */
export const ASSETS_SOURCE_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "assets",
);

/** Where those assets land in the output, and what the head's paths start with. */
export const ASSETS_OUTPUT_DIR = "assets";

export interface BuildOptions {
  /** Absolute path of the repository root. */
  readonly repoRoot: string;
  /** Absolute path of the directory to write to. Defaults to `<repoRoot>/dist`. */
  readonly outputRoot?: string;
  /**
   * Absolute path of the build-manifest file. Defaults to
   * `<repoRoot>/.build/build-manifest.json`.
   *
   * Configurable so a test can build a committed fixture tree without writing a
   * build record into it.
   */
  readonly manifestPath?: string;
  readonly site: SiteMetadata;
  /** The sentence Home shows under the site name. */
  readonly homeIntro: string;
  /**
   * The editorial copy about the author that Home's status readout and the
   * footer print.
   *
   * Optional: a build without it still produces a complete site, falling back to
   * the values in `page-renderer/shell.ts`. Every *derived* figure in that
   * readout — the counts, the tool list — comes from the content this build
   * loaded and is never settable here.
   */
  readonly profile?: SiteProfile;
  /**
   * The build's own date, `YYYY-MM-DD`. Injected rather than read from a clock so
   * a test suite does not start failing on 1 January (BR3.2 bounds `year` at the
   * build's own year plus one).
   */
  readonly buildDate?: string;
  /** The build's start timestamp. Injected for the same reason. */
  readonly startedAt?: Date;
}

const BERLIN_DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Berlin",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** The day it is in Berlin, as `YYYY-MM-DD`: `verified` and `syncedAt` are written by hand on that clock. */
export function todayIso(now: Date = new Date()): string {
  return BERLIN_DAY.format(now);
}

/** One rendered page, held in memory until the whole site has rendered. */
interface RenderedPage {
  readonly outputPath: string;
  readonly html: string;
}

/**
 * Every code fence naming a language the highlighter does not know (BR8.2).
 *
 * This runs in the **validate** phase rather than inside `MarkupRenderer`, even
 * though BR8.2's `applies_to` names the renderer. The phases run in a fixed order
 * (BR4.1) and validation aborts before anything renders, so a fence fault raised
 * during rendering could only ever be reported in a run where no front-matter
 * error existed: a post with both a missing date and a typo'd fence label would
 * report the date, be fixed, rebuilt, and only then report the fence. That is two
 * fix cycles for one broken file, and it contradicts BR4.2 — one build reports
 * every field error. `MarkupRenderer` owns the predicate; this owns when it runs.
 *
 * It reaches project bodies as well as post bodies (U2CA2). `MarkupRenderer` is
 * one shared boundary (ADR-003) and the rule's trigger is "rendering a fenced
 * code block", not "rendering a post"; splitting the behaviour by kind would put
 * two answers behind one rule.
 */
function fenceLanguageErrors(items: readonly ContentFile[]): FieldError[] {
  const errors: FieldError[] = [];

  for (const item of items) {
    for (const language of unknownFenceLanguages(item.body)) {
      errors.push(
        fieldError(
          item.path,
          "body",
          `has a code fence labelled "${language}", which names no language the ` +
            "highlighter has a grammar for. An unlabelled fence renders as plain code; " +
            "a labelled one is a promise the label is real, and a misspelled label is " +
            "always a mistake (BR8.2).",
        ),
      );
    }
  }

  return errors;
}

/** Where an item's page is written. */
function itemOutputPath(item: ContentFile): string {
  switch (item.kind) {
    case "post":
      return postOutputPath(item.slug);
    case "project":
      return projectOutputPath(item.slug);
    case "subpage": {
      const [projectSlug = item.slug, ...below] = item.segments;
      return subPageOutputPath(projectSlug, below);
    }
  }
}

/**
 * Where one of an item's assets is written: beside the item's page, at the
 * same path relative to it as in the source directory (FA2, CA3).
 */
function assetOutputPath(item: ContentFile, asset: string): string {
  return path.posix.join(
    path.posix.dirname(itemOutputPath(item)),
    path.posix.relative(item.directory, asset),
  );
}

/**
 * Every asset that would be copied over a page (S1). Assets are written after
 * pages, so without this a stray `index.html` beside an `index.md` would
 * silently replace the built page.
 */
function assetCollisionErrors(items: readonly ContentFile[]): FieldError[] {
  const pagePaths = new Set(items.map(itemOutputPath));
  const errors: FieldError[] = [];

  for (const item of items) {
    for (const asset of item.assets) {
      const outputPath = assetOutputPath(item, asset);
      if (!pagePaths.has(outputPath)) continue;
      errors.push(
        fieldError(
          asset,
          "asset",
          `would be copied to ${outputPath}, which is a page this build writes. ` +
            "Rename or remove the file.",
        ),
      );
    }
  }

  return errors;
}

/**
 * The section nav of one page of a project, or `undefined` when the project has
 * no sub-pages (S3). `page` is absent on the project page itself; on a page two
 * levels down, the child above it is the current entry.
 */
function sectionNavFor(
  project: Project,
  sections: readonly SubPage[],
  page?: SubPage,
): SectionNavData | undefined {
  if (sections.length === 0) return undefined;
  const [section] = page?.segments ?? [];
  return {
    overview: { title: "Overview", path: projectPath(project.slug) },
    children: sections.map((child) => ({
      title: child.title,
      path: subPagePath(project.slug, child.segments),
    })),
    currentPath:
      section === undefined
        ? projectPath(project.slug)
        : subPagePath(project.slug, [section]),
    mode: page !== undefined && page.segments.length > 1 ? "ancestor" : "page",
  };
}

/** The sibling a superseded ADR names as its successor (S4). */
function successorOf(
  page: SubPage,
  siblings: readonly SubPage[],
): { title: string; path: string } | undefined {
  if (page.status !== "superseded") return undefined;
  const successor = siblings.find(
    (sibling) => sibling.slug === page.supersededBy,
  );
  return successor === undefined
    ? undefined
    : {
        title: successor.title,
        path: subPagePath(successor.projectSlug, successor.segments),
      };
}

/**
 * Every page that may declare `related`, and the title each page's site path
 * resolves to: post `title`, project `name`, sub-page `title`.
 */
function relatedInputs(
  posts: readonly Post[],
  projects: readonly Project[],
  subPages: readonly SubPage[],
): { sources: RelatedSource[]; titles: Map<string, string> } {
  const pages = [
    ...posts.map((post) => ({
      sourcePath: post.sourcePath,
      sitePath: postPath(post.slug),
      related: post.related,
      title: post.title,
    })),
    ...projects.map((project) => ({
      sourcePath: project.sourcePath,
      sitePath: projectPath(project.slug),
      related: project.related,
      title: project.name,
    })),
    ...subPages.map((page) => ({
      sourcePath: page.sourcePath,
      sitePath: subPagePath(page.projectSlug, page.segments),
      related: page.related,
      title: page.title,
    })),
  ];
  return {
    sources: pages,
    titles: new Map(pages.map((page) => [page.sitePath, page.title])),
  };
}

/**
 * Run the build.
 *
 * Phases run in the fixed order BR4.1 states — load, validate, render, write —
 * and validation is a phase of this build rather than a separate command. There
 * is no way to invoke a build that skips it, which is the precise failure
 * ADR-004 rejected.
 *
 * @throws BuildFailedError when any field error exists. Nothing is written.
 */
export async function buildSite(options: BuildOptions): Promise<BuildManifest> {
  const repoRoot = options.repoRoot;
  const outputRoot =
    options.outputRoot ?? path.join(repoRoot, DEFAULT_OUTPUT_ROOT);
  const startedAt = options.startedAt ?? new Date();
  const buildDate = options.buildDate ?? todayIso(startedAt);

  // ---- Phase 1: load -----------------------------------------------------
  const loaded = await loadContent({ repoRoot });

  // ---- Phase 2: validate -------------------------------------------------
  const postFiles = itemsOfKind(loaded.items, "post");
  const projectFiles = itemsOfKind(loaded.items, "project");
  const postCatalog = buildPostCatalog(postFiles, { buildDate });
  const projectCatalog = buildProjectCatalog(projectFiles, { buildDate });
  const subPageCatalog = buildSubPageCatalog(
    itemsOfKind(loaded.items, "subpage"),
    projectCatalog.projects,
    { buildDate },
  );

  // Resolved after every catalog, because a related entry may name any page of
  // the build and its title comes from that page's catalog entry.
  const related = relatedInputs(
    postCatalog.posts,
    projectCatalog.projects,
    subPageCatalog.pages,
  );
  const resolved = resolveRelated(
    related.sources,
    related.titles,
    new Set(loaded.items.map((item) => toSitePath(itemOutputPath(item)))),
  );

  // Only a catalog page reads the snapshot, so a tree without one builds
  // whether or not the file exists (S10).
  const snapshot = subPageCatalog.pages.some(
    (page) => page.layout === "catalog",
  )
    ? await loadHomelabSnapshot(repoRoot, { buildDate })
    : undefined;

  const errors: FieldError[] = [
    ...loaded.errors,
    ...postCatalog.errors,
    ...projectCatalog.errors,
    ...subPageCatalog.errors,
    ...resolved.errors,
    ...(snapshot?.errors ?? []),
    ...fenceLanguageErrors(loaded.items),
    ...assetCollisionErrors(loaded.items),
  ];
  const warnings: BuildWarning[] = sortFieldErrors([
    ...postCatalog.warnings,
    ...projectCatalog.warnings,
    ...subPageCatalog.warnings,
    ...(snapshot?.warnings ?? []),
  ]);

  if (errors.length > 0) {
    // Abort before the render phase. No page, no sitemap, no manifest, and any
    // previously written output is left exactly as it was — which is what leaves
    // the previously live site serving (BR4.4, BR4.5).
    throw new BuildFailedError(errors);
  }

  // ---- Phase 3: render ---------------------------------------------------
  //
  // The page context is assembled here rather than at the top of the build,
  // because the header readout every page carries prints the number of posts
  // and projects the build found — figures that do not exist until the catalogs
  // above have been built and found free of errors.
  const context: PageContext = {
    site: options.site,
    buildDate,
    postCount: postCatalog.posts.length,
    projectCount: projectCatalog.projects.length,
    profile: options.profile,
  };

  const markup = await createMarkupRenderer();
  const pages: RenderedPage[] = [];
  const sourceToOutput: SourceOutputRow[] = [];
  const relatedOf = (sourcePath: string): readonly RelatedLink[] =>
    resolved.links.get(sourcePath) ?? [];
  // A catalog row links to the project whose `repo` is the row's repo URL.
  const appPaths = new Map(
    projectCatalog.projects.map((project) => [
      project.repo,
      projectPath(project.slug),
    ]),
  );

  const emit = (page: PageDefinition): void => {
    pages.push({
      outputPath: page.outputPath,
      html: renderDocument(page, context),
    });
  };

  emit(
    renderHome(
      postCatalog.posts,
      projectCatalog.projects,
      options.site.siteName,
      options.homeIntro,
      options.profile,
    ),
  );
  emit(renderWriting(postCatalog.posts));
  emit(renderProjects(projectCatalog.projects));
  emit(renderAbout(options.site.siteName, options.profile));
  emit(renderNotFound());

  // The posts arrive already ordered newest-first (BR2.4), so a post's
  // neighbours are simply the entries either side of it in that list. Derived
  // from the ordering rather than re-decided here: two definitions of "the next
  // post" would drift the first time the ordering rule changed.
  const posts = postCatalog.posts;
  for (const [index, post] of posts.entries()) {
    const html = await markup.render(post.body);
    emit(
      renderPost(
        post,
        html,
        extractHeadings(html),
        { newer: posts[index - 1], older: posts[index + 1] },
        relatedOf(post.sourcePath),
      ),
    );
    sourceToOutput.push({
      sourcePath: post.sourcePath,
      outputPath: postOutputPath(post.slug),
      kind: "post",
    });
  }

  // The last project's "next unit" wraps to the first, so the rail is never a
  // dead end. A single-project site gets no rail at all rather than one
  // pointing at the page the reader is on.
  const projects = projectCatalog.projects;
  const subPages = subPageCatalog.pages;
  for (const [index, project] of projects.entries()) {
    const sections = childrenOf(subPages, project.slug, []);
    emit(
      renderProject(
        project,
        await markup.render(project.body),
        index,
        projects.length > 1 ? (projects[index + 1] ?? projects[0]) : undefined,
        {
          sectionNav: sectionNavFor(project, sections),
          related: relatedOf(project.sourcePath),
        },
      ),
    );
    sourceToOutput.push({
      sourcePath: project.sourcePath,
      outputPath: projectOutputPath(project.slug),
      kind: "project",
    });

    // Sub-pages render inside their project's loop: the walk below a project is
    // the only way a sub-page is loaded, so each one has exactly one project.
    for (const page of subPages) {
      if (page.projectSlug !== project.slug) continue;
      const children = childrenOf(subPages, project.slug, page.segments);
      const siblings = childrenOf(
        subPages,
        project.slug,
        page.segments.slice(0, -1),
      );
      emit(
        renderSubPage(page, await markup.render(page.body), {
          project,
          sectionNav: sectionNavFor(project, sections, page),
          related: relatedOf(page.sourcePath),
          adrCards:
            page.layout === "decisions"
              ? sortAdrs(children).map((child) => ({
                  page: child,
                  path: subPagePath(project.slug, child.segments),
                  successor: successorOf(child, children),
                }))
              : undefined,
          successor: successorOf(page, siblings),
          catalog:
            page.layout === "catalog" && snapshot?.snapshot !== undefined
              ? { snapshot: snapshot.snapshot, appPaths }
              : undefined,
        }),
      );
      sourceToOutput.push({
        sourcePath: page.sourcePath,
        outputPath: subPageOutputPath(project.slug, page.segments),
        kind: "subpage",
      });
    }
  }

  // W4 step 5 — the feed is written to the output and recorded in the manifest.
  // It is built after the pages have rendered, and therefore inside the same
  // in-memory set: writing still happens only once every page has rendered
  // successfully, so the fail-loudly contract is unchanged (BR4.4).
  //
  // The post's site path is supplied rather than derived inside
  // `ContentTransforms`, which holds no route knowledge — `postPath` stays the
  // one definition of where a post lives.
  const feed = buildAtomFeed(
    options.site,
    postCatalog.posts.map((post) => ({
      title: post.title,
      summary: post.summary,
      date: post.date,
      path: postPath(post.slug),
    })),
    buildDate,
  );
  pages.push({ outputPath: FEED_OUTPUT_PATH, html: feed });

  // BR5.11 — every page in `pagesWritten` except the sitemap itself. Drafts have
  // no page and therefore no entry, which follows from BR1.7 rather than being
  // re-decided here.
  //
  // Read literally, that puts the feed in the sitemap, because the feed is in
  // `pagesWritten` and the sitemap excludes only itself. This plan follows the
  // rule literally rather than quietly narrowing it — the same choice U1 made for
  // `/404.html`, for the same reason: a Construction artifact is the wrong place
  // to reverse an approved rule on taste. Both cases are one condition of the
  // same one-line change here if Build and Test decides BR5.11 is meant to list
  // pages only.
  const sitemap = buildSitemap(
    options.site.baseUrl,
    pages.map((page) => page.outputPath),
  );
  pages.push({ outputPath: SITEMAP_OUTPUT_PATH, html: sitemap });

  const manifest: BuildManifest = {
    buildId: randomUUID(),
    outputRoot:
      path.relative(repoRoot, outputRoot).split(path.sep).join("/") || ".",
    pagesWritten: pages.map((page) => page.outputPath),
    sourceToOutput,
    startedAt: startedAt.toISOString(),
    warnings,
  };

  // ---- Phase 4: write ----------------------------------------------------
  await writeOutput({
    repoRoot,
    outputRoot,
    manifestPath: options.manifestPath ?? path.join(repoRoot, MANIFEST_PATH),
    pages,
    items: loaded.items,
    manifest,
  });

  return manifest;
}

interface WriteOutputOptions {
  readonly repoRoot: string;
  readonly outputRoot: string;
  readonly manifestPath: string;
  readonly pages: readonly RenderedPage[];
  readonly items: readonly ContentFile[];
  readonly manifest: BuildManifest;
}

/**
 * Write the rendered site.
 *
 * The output directory is replaced rather than merged, so a page deleted from
 * `content/` stops being served. This happens only after every page has rendered
 * successfully, so a content fault can never leave a half-written tree behind.
 */
async function writeOutput(options: WriteOutputOptions): Promise<void> {
  const { repoRoot, outputRoot, manifestPath, pages, items, manifest } =
    options;

  try {
    await rm(outputRoot, { recursive: true, force: true });
    await mkdir(outputRoot, { recursive: true });

    for (const page of pages) {
      const destination = path.join(outputRoot, page.outputPath);
      await mkdir(path.dirname(destination), { recursive: true });
      await writeFile(destination, page.html, "utf8");
    }

    // The stylesheet and the font (U5). Copied in the write phase, after
    // validation, so a content fault still stops the build before anything is
    // written (U5CA6). A failure here throws and is surfaced by the catch
    // below: a site published without its stylesheet is a visible fault, and a
    // silent one would leave every page unstyled with nothing to say so.
    await cp(ASSETS_SOURCE_DIR, path.join(outputRoot, ASSETS_OUTPUT_DIR), {
      recursive: true,
    });

    // Copy each item's assets beside its page (FA2, CA3). A relative link from
    // a post body therefore resolves in the built output exactly as it does in
    // the source directory.
    for (const item of items) {
      for (const asset of item.assets) {
        const destination = path.join(outputRoot, assetOutputPath(item, asset));
        await mkdir(path.dirname(destination), { recursive: true });
        await cp(path.join(repoRoot, asset), destination);
      }
    }

    // The published tree is an artifact, not a Jekyll source. GitHub Pages serves
    // `/404.html` for any unmatched path with no further configuration, which is
    // what makes BR5.6's page the site's own rather than the platform's default.
    await writeFile(path.join(outputRoot, ".nojekyll"), "", "utf8");

    await mkdir(path.dirname(manifestPath), { recursive: true });
    await writeFile(
      manifestPath,
      `${JSON.stringify(manifest, null, 2)}\n`,
      "utf8",
    );
  } catch (cause) {
    // A write failure is an infrastructure fault rather than a content fault, and
    // it is out of this unit's scope to recover from. It is surfaced loudly: the
    // half-written output is simply never deployed.
    throw new Error(
      `The site failed to write to ${outputRoot}: ${cause instanceof Error ? cause.message : String(cause)}`,
      { cause },
    );
  }
}
