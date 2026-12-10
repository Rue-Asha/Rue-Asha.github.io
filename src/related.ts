/**
 * Related — read every `related` list, then resolve it against the pages of
 * the same build (S6). Resolving runs after all catalogs and before render, so
 * every target's title is known.
 */

import { fieldError } from "./errors.ts";
import type { FieldError, RelatedLink } from "./types.ts";

/** One page that may declare `related`, identified by its source file and its own site path. */
export interface RelatedSource {
  readonly sourcePath: string;
  readonly sitePath: string;
  readonly related: readonly string[];
}

export interface RelatedResult {
  /** Resolved links per source path, in declared order. */
  readonly links: ReadonlyMap<string, readonly RelatedLink[]>;
  readonly errors: FieldError[];
}

/**
 * Read the optional `related` key of a post, project or sub-page: a list of
 * non-empty paths. Whether a path names a page is {@link resolveRelated}'s job.
 *
 * Present and wrong is an error rather than an empty list, for the reason
 * `tags` gives: a `related: /projects/alpha/` written without the list syntax
 * would otherwise show no links and say nothing.
 */
export function readRelated(
  frontMatter: Readonly<Record<string, unknown>>,
  sourcePath: string,
): { value: string[] } | { error: FieldError } {
  const raw = frontMatter["related"];
  if (raw === undefined || raw === null) return { value: [] };

  if (!Array.isArray(raw)) {
    return {
      error: fieldError(
        sourcePath,
        "related",
        `is optional, but when present it must be a list of site paths, for example ` +
          `[/projects/homelab/]. Found ${typeof raw}.`,
      ),
    };
  }

  const value: string[] = [];
  for (const entry of raw as unknown[]) {
    if (typeof entry !== "string" || entry.trim() === "") {
      return {
        error: fieldError(
          sourcePath,
          "related",
          `must contain only non-empty site paths. Found ${JSON.stringify(entry)}.`,
        ),
      };
    }
    value.push(entry.trim());
  }
  return { value };
}

/** A URL scheme (`https:`, `mailto:`) or a protocol-relative `//host`. */
function isExternal(entry: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(entry) || entry.startsWith("//");
}

/**
 * `pages` maps every valid page's site path to its title. `loaded` holds the
 * site path of every page the build read, valid or not: a page that failed its
 * own checks has its own error, so an entry naming it is not reported twice.
 */
export function resolveRelated(
  sources: readonly RelatedSource[],
  pages: ReadonlyMap<string, string>,
  loaded: ReadonlySet<string> = new Set(),
): RelatedResult {
  const links = new Map<string, readonly RelatedLink[]>();
  const errors: FieldError[] = [];

  for (const source of sources) {
    const resolved: RelatedLink[] = [];
    const seen = new Set<string>();
    const fail = (message: string): void => {
      errors.push(fieldError(source.sourcePath, "related", message));
    };

    for (const entry of source.related) {
      if (isExternal(entry)) {
        fail(
          `"${entry}" is an external URL, and related is internal only. ` +
            "Use the site path of a page of this site, for example /projects/homelab/.",
        );
        continue;
      }
      if (seen.has(entry)) {
        fail(`lists "${entry}" more than once.`);
        continue;
      }
      seen.add(entry);

      if (entry === source.sitePath) {
        fail(
          `"${entry}" is the page itself; a page cannot list itself as related.`,
        );
        continue;
      }
      const title = pages.get(entry);
      if (title === undefined) {
        if (loaded.has(entry)) continue;
        fail(
          `"${entry}" matches no page of this build. Use the site path of a post, ` +
            "project or sub-page, with a leading and a trailing slash.",
        );
        continue;
      }
      resolved.push({ path: entry, title });
    }

    if (resolved.length > 0) links.set(source.sourcePath, resolved);
  }

  return { links, errors };
}
