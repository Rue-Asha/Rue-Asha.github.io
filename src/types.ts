/**
 * The six entities of `functional-design/entities.md`, expressed as TypeScript
 * types, plus the small supporting shapes the components exchange.
 *
 * Attribute names, required/optional status and cardinality are inherited from
 * that file unchanged. Where a constraint cannot be expressed in the type system
 * (a strict `YYYY-MM-DD` date, a slug pattern, a bounded year) it is enforced by
 * the owning component and named in the rule it implements.
 */

/**
 * ContentFile.kind — derived from the top content directory and, for a
 * sub-page, from its depth below a project; never declared (BR1.3).
 */
export type ContentKind = "post" | "project" | "subpage";

/**
 * A message naming the offending file path and the offending field name.
 *
 * `rules.md` defines "field error" once, for all 44 rules: it is collected by
 * SiteBuilder, reported alongside every other field error, and ends the build
 * before anything is written (BR4.2, BR4.3, BR4.4). It is never a warning and
 * never a skipped file.
 */
export interface FieldError {
  /** Repository-relative path of the offending item (BR4.3). */
  readonly path: string;
  /** Name of the field at fault (BR4.3). */
  readonly field: string;
  /** What is wrong, in a sentence an author can act on. */
  readonly message: string;
}

/**
 * A non-fatal finding with the {@link FieldError} shape: reported by `build`
 * and `check`, never a reason to abort or to exit non-zero.
 */
export interface BuildWarning {
  readonly path: string;
  readonly field: string;
  readonly message: string;
}

/**
 * ContentFile — one item of authored content as found on disk and parsed.
 * Owned by ContentSource; the only entity that knows about the file system.
 */
export interface ContentFile {
  /** Repository-relative path of the item's `index.md`. Always under `content/` (BR1.1). */
  readonly path: string;
  /** Repository-relative path of the item's own directory. */
  readonly directory: string;
  readonly kind: ContentKind;
  /** The item's own directory name; lowercase kebab-case ASCII (BR1.4). */
  readonly slug: string;
  /**
   * The directories below the kind root, ending with `slug`: `["homelab"]` for
   * a project, `["homelab", "decisions", "lxc-per-app"]` for a sub-page.
   */
  readonly segments: readonly string[];
  readonly frontMatter: Readonly<Record<string, unknown>>;
  readonly body: string;
  /** True when front matter carries `draft: true`, and only then (BR1.6). */
  readonly isDraft: boolean;
  /**
   * Every file in the item directory other than `index.md`, repository-relative.
   * Copied beside the item's page at write time (FA2, CA3).
   */
  readonly assets: readonly string[];
}

/** Post — a published piece of writing. Owned by PostCatalog. */
export interface Post {
  readonly slug: string;
  readonly title: string;
  /** One line, no line break. Reused verbatim as the page description (BR2.2, BR5.8). */
  readonly summary: string;
  /** Strict ISO 8601 calendar date, `YYYY-MM-DD` (BR2.3). */
  readonly date: string;
  /**
   * Optional subject labels, in declared order.
   *
   * Optional deliberately: `title`, `summary` and `date` are the three fields a
   * post must carry, and adding a fourth required one would fail the build on
   * every post already written. An absent list is an empty list, never an
   * error, and a post with none simply shows no chips.
   */
  readonly tags: readonly string[];
  /**
   * Optional short line above the title. Absent means the line is omitted
   * entirely rather than rendered empty — the same rule `Project.liveUrl`
   * follows (BR3.5).
   */
  readonly kicker?: string;
  /** Site paths of related pages, in declared order. */
  readonly related: readonly string[];
  /** The Markdown body, unrendered at this layer. */
  readonly body: string;
  /** Repository-relative path of the source file, for error messages and the manifest. */
  readonly sourcePath: string;
}

/** Project — a piece of work being presented. Owned by ProjectCatalog. */
export interface Project {
  readonly slug: string;
  readonly name: string;
  readonly summary: string;
  readonly year: number;
  readonly type: string;
  readonly tools: readonly string[];
  /** Absolute http(s) URL. Reachability deliberately unchecked (BR3.4, NFR11). */
  readonly repo: string;
  /** Absent means "omit the rail row entirely", never "render it empty" (BR3.5). */
  readonly liveUrl?: string;
  /** Orders; never selects. Absent means false (BR3.6, BR3.7). */
  readonly featured: boolean;
  /** Strict `YYYY-MM-DD`; absent means no Verified row and no staleness warning. */
  readonly verified?: string;
  /** Site paths of related pages, in declared order. */
  readonly related: readonly string[];
  /**
   * The Markdown write-up body.
   *
   * `entities.md` lists `body` on Post and not on Project, while FR3.2 requires
   * the project page to carry "a body of author-chosen structure and length".
   * Carried here for the same reason Post carries it; see `code-summary.md`.
   */
  readonly body: string;
  readonly sourcePath: string;
}

export type SubPageLayout = "decisions" | "catalog";

export type AdrStatus = "accepted" | "superseded";

/** SubPage — a page nested below a project, up to two levels deep. Owned by SubPageCatalog. */
export interface SubPage {
  readonly projectSlug: string;
  /** The directories below the project: `[sub]` or `[sub, child]`. */
  readonly segments: readonly string[];
  /** The last segment. */
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  readonly order?: number;
  readonly verified?: string;
  readonly related: readonly string[];
  readonly layout?: SubPageLayout;
  /** Set on the children of a `layout: decisions` page (ADR pages). */
  readonly status?: AdrStatus;
  readonly date?: string;
  /** The slug of a sibling ADR; required when `status` is `superseded`. */
  readonly supersededBy?: string;
  readonly body: string;
  readonly sourcePath: string;
}

/** One resolved `related` entry: the target's site path and its title. */
export interface RelatedLink {
  readonly path: string;
  readonly title: string;
}

export type HomelabCategory = "app" | "network" | "delivery";

/** One guest of the homelab, as the committed snapshot records it. */
export interface HomelabService {
  readonly name: string;
  readonly category: HomelabCategory;
  readonly purpose: string;
  /** Apps only. */
  readonly repo?: string;
  /** Apps only. */
  readonly version?: string;
}

/** HomelabSnapshot — the committed `data/homelab.json`. */
export interface HomelabSnapshot {
  readonly source: {
    readonly repo: string;
    readonly url: string;
    readonly sha: string;
  };
  /** `YYYY-MM-DD`. */
  readonly syncedAt: string;
  /** Sorted app → network → delivery, then by name. */
  readonly services: readonly HomelabService[];
}

/** SiteMetadata — the site-level values no content file carries. Owned by PageRenderer. */
export interface SiteMetadata {
  readonly siteName: string;
  /** Absolute https URL with no trailing slash. */
  readonly baseUrl: string;
  /** Used only when a page template supplies no description of its own (BR5.8). */
  readonly fallbackDescription: string;
  /** The exact policy value emitted into every page head (BR5.10). */
  readonly contentSecurityPolicy: string;
}

/**
 * SiteProfile — the editorial copy about the author that the shell and Home
 * read, held beside the other editorial values in `site.config.ts`.
 *
 * Not part of `SiteMetadata`, whose four attributes `entities.md` closes: that
 * entity is the values every page's *head* needs, and none of these appear in a
 * head. They are here rather than inside a template so that changing the
 * sentence Home's status readout shows is not a code change.
 */
export interface SiteProfile {
  /** One line, printed beside the author's name on Home. */
  readonly role: string;
  /** Printed on Home and in the footer's base line. */
  readonly location: string;
  /** What the author is working on at the moment. */
  readonly now: string;
}

/** One row of BuildManifest.sourceToOutput. Drafts produce no row (BR1.7, BR6.2). */
export interface SourceOutputRow {
  /** Repository-relative path of the source `index.md`. */
  readonly sourcePath: string;
  /** Output-relative path of the page written from it. */
  readonly outputPath: string;
  readonly kind: ContentKind;
}

/** BuildManifest — the record of what a successful build actually wrote. Owned by SiteBuilder. */
export interface BuildManifest {
  readonly buildId: string;
  /** Repository-relative path of the directory the build wrote to. */
  readonly outputRoot: string;
  /** Output-relative path of every page written, including the sitemap. */
  readonly pagesWritten: readonly string[];
  readonly sourceToOutput: readonly SourceOutputRow[];
  /** ISO 8601 timestamp. */
  readonly startedAt: string;
  readonly warnings: readonly BuildWarning[];
}

/** CheckReport result values. `not-run` occurs only when the build failed (BR6.5). */
export type CheckResult = "pass" | "fail" | "not-run";

/** Which of the three blocking checks a failure came from. */
export type CheckName = "build" | "page-coverage" | "internal-links";

export interface CheckFailure {
  readonly check: CheckName;
  readonly message: string;
}

/** CheckReport — the outcome of one run of all three blocking checks. Owned by CheckRunner. */
export interface CheckReport {
  /** Present even when the build failed, in which case no manifest exists. */
  readonly buildId: string;
  readonly buildResult: Exclude<CheckResult, "not-run">;
  readonly pageCoverageResult: CheckResult;
  readonly internalLinkResult: CheckResult;
  /** Every failure across all three checks. Never truncated at the first (BR6.1). */
  readonly failures: readonly CheckFailure[];
  /** True when any of the three results is `fail`. A `not-run` is never a pass (BR6.5). */
  readonly blocking: boolean;
  /** The build's warnings. Never blocking; empty when the build failed. */
  readonly warnings: readonly BuildWarning[];
}
