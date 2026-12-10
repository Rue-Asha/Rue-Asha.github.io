/**
 * SubPageCatalog — what a sub-page is, and what order siblings come in (S2, S4).
 *
 * Like the post and project catalogs it reports field errors and warnings and
 * never acts on them.
 */

import path from "node:path";

import {
  deriveSummary,
  deriveVerified,
  parseIsoDate,
  sortSiblings,
} from "./content-transforms.ts";
import { fieldError, fieldWarning } from "./errors.ts";
import { readRelated } from "./related.ts";
import type {
  AdrStatus,
  BuildWarning,
  ContentFile,
  FieldError,
  Project,
  SubPage,
  SubPageLayout,
} from "./types.ts";

export interface SubPageCatalogResult {
  readonly pages: readonly SubPage[];
  readonly errors: FieldError[];
  readonly warnings: BuildWarning[];
}

export interface SubPageCatalogOptions {
  /** The build's own date, `YYYY-MM-DD`, injected rather than read from a clock. */
  readonly buildDate: string;
}

const LAYOUTS: readonly SubPageLayout[] = ["decisions", "catalog"];

const STATUSES: readonly AdrStatus[] = ["accepted", "superseded"];

/** A page's directories from its project down, `alpha/decisions` for example. */
function key(segments: readonly string[]): string {
  return segments.join("/");
}

function parentKey(file: ContentFile): string {
  return key(file.segments.slice(0, -1));
}

/** `title` is one non-empty line: it is the nav label and the card heading (S2). */
function requireTitle(
  frontMatter: Readonly<Record<string, unknown>>,
  sourcePath: string,
): { value: string } | { error: FieldError } {
  const raw = frontMatter["title"];
  if (raw === undefined || raw === null) {
    return {
      error: fieldError(sourcePath, "title", "is required and is absent."),
    };
  }
  if (typeof raw !== "string") {
    return {
      error: fieldError(
        sourcePath,
        "title",
        `must be text, not ${typeof raw}.`,
      ),
    };
  }
  if (/[\r\n]/.test(raw)) {
    return {
      error: fieldError(
        sourcePath,
        "title",
        "must be a single line: it is the label in the section nav.",
      ),
    };
  }
  const value = raw.trim();
  if (value === "") {
    return {
      error: fieldError(sourcePath, "title", "is required and is empty."),
    };
  }
  return { value };
}

/** `order` is optional and a whole number; it sorts siblings (S2). */
function readOrder(
  frontMatter: Readonly<Record<string, unknown>>,
  sourcePath: string,
): { value?: number } | { error: FieldError } {
  if (!Object.hasOwn(frontMatter, "order")) return {};

  const raw = frontMatter["order"];
  if (typeof raw !== "number" || !Number.isInteger(raw)) {
    return {
      error: fieldError(
        sourcePath,
        "order",
        `must be a whole number, for example 2. Found ${JSON.stringify(raw)}.`,
      ),
    };
  }
  return { value: raw };
}

/** `layout` is optional and one of the two special layouts (S2). */
function readLayout(
  frontMatter: Readonly<Record<string, unknown>>,
  sourcePath: string,
): { value?: SubPageLayout } | { error: FieldError } {
  if (!Object.hasOwn(frontMatter, "layout")) return {};

  const raw = frontMatter["layout"];
  const layout = LAYOUTS.find((candidate) => candidate === raw);
  if (layout === undefined) {
    return {
      error: fieldError(
        sourcePath,
        "layout",
        `must be one of ${LAYOUTS.join(", ")}, or left out. Found ${JSON.stringify(raw)}.`,
      ),
    };
  }
  return { value: layout };
}

interface AdrFields {
  readonly status: AdrStatus;
  readonly date: string;
  readonly supersededBy?: string;
}

/**
 * The fields of an ADR page, a child of a `layout: decisions` page (S2, S4).
 * `siblings` are the slugs of the other children of the same decisions page.
 */
function readAdr(
  file: ContentFile,
  siblings: readonly string[],
): { value: AdrFields } | { errors: FieldError[] } {
  const { frontMatter, path: sourcePath } = file;
  const errors: FieldError[] = [];

  const rawStatus = frontMatter["status"];
  const status = STATUSES.find((candidate) => candidate === rawStatus);
  if (status === undefined) {
    errors.push(
      fieldError(
        sourcePath,
        "status",
        rawStatus === undefined || rawStatus === null
          ? "is required and is absent. An ADR page is accepted or superseded."
          : `must be one of ${STATUSES.join(", ")}. Found ${JSON.stringify(rawStatus)}.`,
      ),
    );
  }

  const rawDate = frontMatter["date"];
  const date = typeof rawDate === "string" ? rawDate.trim() : undefined;
  if (rawDate === undefined || rawDate === null) {
    errors.push(fieldError(sourcePath, "date", "is required and is absent."));
  } else if (date === undefined || !parseIsoDate(date)) {
    errors.push(
      fieldError(
        sourcePath,
        "date",
        `must be an ISO calendar date written as YYYY-MM-DD and nothing else. ` +
          `Found ${JSON.stringify(rawDate)}.`,
      ),
    );
  }

  let supersededBy: string | undefined;
  if (status === "superseded") {
    const rawSuccessor = frontMatter["supersededBy"];
    supersededBy =
      typeof rawSuccessor === "string" ? rawSuccessor.trim() : undefined;
    if (rawSuccessor === undefined || rawSuccessor === null) {
      errors.push(
        fieldError(
          sourcePath,
          "supersededBy",
          "is required when status is superseded: name the sibling ADR that replaces this one.",
        ),
      );
    } else if (supersededBy === undefined || !siblings.includes(supersededBy)) {
      errors.push(
        fieldError(
          sourcePath,
          "supersededBy",
          `names ${JSON.stringify(rawSuccessor)}, which is not a sibling ADR page ` +
            "under the same decisions page.",
        ),
      );
    }
  }

  if (errors.length > 0 || status === undefined || date === undefined) {
    return { errors };
  }
  return {
    value: {
      status,
      date,
      ...(supersededBy === undefined ? {} : { supersededBy }),
    },
  };
}

/** Validate every sub-page against its project and siblings. */
export function buildSubPageCatalog(
  files: readonly ContentFile[],
  _projects: readonly Project[],
  options: SubPageCatalogOptions,
): SubPageCatalogResult {
  const errors: FieldError[] = [];
  const warnings: BuildWarning[] = [];
  const pages: SubPage[] = [];
  const known = new Set(files.map((file) => key(file.segments)));
  const decisions = new Set(
    files
      .filter((file) => file.frontMatter["layout"] === "decisions")
      .map((file) => key(file.segments)),
  );

  for (const file of files) {
    const fileErrors: FieldError[] = [];

    // The section nav lists a page two levels down under its parent, so the
    // parent has to be a page. Directly below a project the parent is the
    // project, which always exists.
    if (file.segments.length > 2 && !known.has(parentKey(file))) {
      fileErrors.push(
        fieldError(
          file.path,
          "parent",
          `sub-page has no parent page: ${path.posix.dirname(file.directory)}/index.md ` +
            "does not exist, and the section nav needs it as the parent entry.",
        ),
      );
    }

    const title = requireTitle(file.frontMatter, file.path);
    if ("error" in title) fileErrors.push(title.error);

    const summary = deriveSummary(file.frontMatter["summary"]);
    if (!summary.ok) {
      fileErrors.push(fieldError(file.path, "summary", `${summary.reason}.`));
    }

    const order = readOrder(file.frontMatter, file.path);
    if ("error" in order) fileErrors.push(order.error);

    const layout = readLayout(file.frontMatter, file.path);
    if ("error" in layout) fileErrors.push(layout.error);

    if (
      decisions.has(key(file.segments)) &&
      !files.some((other) => parentKey(other) === key(file.segments))
    ) {
      fileErrors.push(
        fieldError(
          file.path,
          "layout",
          'is "decisions", so the page lists its child ADR pages, but it lists no ADR pages. ' +
            "Add one child page per decision, or remove the layout.",
        ),
      );
    }

    const adr = decisions.has(parentKey(file))
      ? readAdr(
          file,
          files
            .filter(
              (other) => other !== file && parentKey(other) === parentKey(file),
            )
            .map((other) => other.slug),
        )
      : undefined;
    if (adr !== undefined && "errors" in adr) fileErrors.push(...adr.errors);

    const verified = deriveVerified(
      file.frontMatter["verified"],
      options.buildDate,
    );
    if (!verified.ok) {
      fileErrors.push(fieldError(file.path, "verified", `${verified.reason}.`));
    }

    const related = readRelated(file.frontMatter, file.path);
    if ("error" in related) fileErrors.push(related.error);

    if (fileErrors.length > 0) {
      errors.push(...fileErrors);
      continue;
    }

    if (verified.ok && verified.warning !== undefined) {
      warnings.push(fieldWarning(file.path, "verified", verified.warning));
    }

    const [projectSlug = "", ...segments] = file.segments;
    const resolvedOrder = (order as { value?: number }).value;
    const resolvedLayout = (layout as { value?: SubPageLayout }).value;

    pages.push({
      projectSlug,
      segments,
      slug: file.slug,
      title: (title as { value: string }).value,
      summary: (summary as { ok: true; summary: string }).summary,
      ...(resolvedOrder === undefined ? {} : { order: resolvedOrder }),
      ...(verified.ok && verified.date !== undefined
        ? { verified: verified.date }
        : {}),
      related: (related as { value: string[] }).value,
      ...(resolvedLayout === undefined ? {} : { layout: resolvedLayout }),
      ...(adr !== undefined && "value" in adr ? adr.value : {}),
      body: file.body,
      sourcePath: file.path,
    });
  }

  return { pages, errors, warnings };
}

/** The direct children of a project (`parentSegments` empty) or of a sub-page, in sibling order. */
export function childrenOf(
  pages: readonly SubPage[],
  projectSlug: string,
  parentSegments: readonly string[],
): SubPage[] {
  return sortSiblings(
    pages.filter(
      (page) =>
        page.projectSlug === projectSlug &&
        page.segments.length === parentSegments.length + 1 &&
        parentSegments.every(
          (segment, index) => page.segments[index] === segment,
        ),
    ),
  );
}
