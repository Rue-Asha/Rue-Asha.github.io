/**
 * PageRenderer — the pieces project sections add: the sub-page template, the
 * section nav, the related list and the Verified rail row (S3 to S6, S16).
 */

import { formatDisplayDate } from "../content-transforms.ts";
import { catalogRowId } from "../homelab-snapshot.ts";
import {
  type BodyHeading,
  escapeHtml,
  extractHeadings,
} from "../markup-renderer.ts";
import type {
  AdrStatus,
  HomelabCategory,
  HomelabSnapshot,
  Project,
  RelatedLink,
  SubPage,
} from "../types.ts";
import {
  type PageDefinition,
  pad2,
  projectPath,
  subPageOutputPath,
} from "./shell.ts";

/** Overview first, then the project's direct children in sibling order. */
export interface SectionNavData {
  readonly overview: { readonly title: string; readonly path: string };
  readonly children: readonly {
    readonly title: string;
    readonly path: string;
  }[];
  readonly currentPath: string;
  /** `ancestor` on a page below a child, which marks that child as current. */
  readonly mode: "page" | "ancestor";
}

/**
 * The section nav, or `""` when the project has no sub-pages.
 *
 * A page two levels down is not itself in the list, so its ancestor is marked
 * with the generic `aria-current="true"` and nothing carries `"page"`: the
 * reader is inside that section, not on its page.
 */
export function renderSectionNav(nav: SectionNavData | undefined): string {
  if (nav === undefined) return "";
  const current = nav.mode === "page" ? "page" : "true";
  return [
    '        <nav class="secnav" aria-label="Sections">',
    '          <ul class="secnav__list">',
    ...[nav.overview, ...nav.children].map((entry) =>
      [
        "            <li>",
        `              <a class="secnav__link" href="${escapeHtml(entry.path)}"${entry.path === nav.currentPath ? ` aria-current="${current}"` : ""}>${escapeHtml(entry.title)}</a>`,
        "            </li>",
      ].join("\n"),
    ),
    "          </ul>",
    "        </nav>",
  ].join("\n");
}

/**
 * The contents rail of a post or a sub-page, or `""` for fewer than two
 * headings: a rail listing one section is a list of the page you are already
 * on. It is a plain list of anchors, because nothing marking the section you
 * are in could run without a script and the policy runs none.
 */
export function renderContents(headings: readonly BodyHeading[]): string {
  if (headings.length <= 1) return "";
  return [
    '          <aside class="toc" aria-label="Contents">',
    '            <div class="toc__panel panel">',
    '              <div class="panel__head">',
    '                <span class="lbl">Contents</span>',
    `                <span class="lbl panel__head-end">${pad2(headings.length)}</span>`,
    "              </div>",
    '              <ol class="toc__list">',
    ...headings.map((heading, index) =>
      [
        "                <li>",
        `                  <a class="toc__link" href="#${escapeHtml(heading.id)}">`,
        `                    <span class="toc__num">${pad2(index + 1)}</span>`,
        `                    <span>${heading.html}</span>`,
        "                  </a>",
        "                </li>",
      ].join("\n"),
    ),
    "              </ol>",
    "            </div>",
    "          </aside>",
  ].join("\n");
}

/** The Related list, or `""` when there are no links. */
export function renderRelated(links: readonly RelatedLink[]): string {
  if (links.length === 0) return "";
  return [
    '        <section class="related">',
    '          <h2 class="lbl">Related</h2>',
    '          <ul class="related__list">',
    ...links.map((link) =>
      [
        "            <li>",
        `              <a class="lnk" href="${escapeHtml(link.path)}">${escapeHtml(link.title)}</a>`,
        "            </li>",
      ].join("\n"),
    ),
    "          </ul>",
    "        </section>",
  ].join("\n");
}

/** The Verified rail row, or `""` when the page carries no `verified` date. */
export function renderVerifiedRow(
  date: string | undefined,
  indent: string,
): string {
  if (date === undefined) return "";
  return specItem(
    "Verified",
    `<time datetime="${escapeHtml(date)}">${escapeHtml(formatDisplayDate(date, "long"))}</time>`,
    indent,
  );
}

/** What a sub-page needs beyond its own fields, assembled by the build. */
export interface SubPageExtras {
  readonly project: Project;
  readonly sectionNav?: SectionNavData;
  readonly related: readonly RelatedLink[];
  /** Set on a `layout: decisions` page, one entry per ADR child in card order. */
  readonly adrCards?: readonly {
    readonly page: SubPage;
    readonly path: string;
    readonly successor?: { readonly title: string; readonly path: string };
  }[];
  /** Set on a superseded ADR page. */
  readonly successor?: { readonly title: string; readonly path: string };
  /** Set on a `layout: catalog` page; `appPaths` maps a repo URL to its project page. */
  readonly catalog?: {
    readonly snapshot: HomelabSnapshot;
    readonly appPaths: ReadonlyMap<string, string>;
  };
}

/** One key/value line in a spec list. The value is already-escaped markup. */
export function specItem(
  key: string,
  valueHtml: string,
  indent: string,
): string {
  return [
    `${indent}<div class="spec__item">`,
    `${indent}  <dt class="spec__key">${escapeHtml(key)}</dt>`,
    `${indent}  <dd class="spec__val">${valueHtml}</dd>`,
    `${indent}</div>`,
  ].join("\n");
}

function statusLabel(status: AdrStatus): string {
  return status === "superseded" ? "Superseded" : "Accepted";
}

/**
 * The Decisions index's cards, in the order the build hands them over.
 *
 * Each title is an `h2`: the cards are the page's own sections, siblings of the
 * body's, not children of one of its headings.
 */
function renderAdrCards(cards: NonNullable<SubPageExtras["adrCards"]>): string {
  if (cards.length === 0) return "";
  return [
    '        <ul class="adr-list" aria-label="Decision records">',
    ...cards.map(({ page, path, successor }) => {
      const status = page.status;
      return [
        "          <li>",
        '            <article class="adr-card">',
        `              <h2 class="adr-card__title"><a href="${escapeHtml(path)}">${escapeHtml(page.title)}</a></h2>`,
        `              <p class="adr-card__summary">${escapeHtml(page.summary)}</p>`,
        '              <p class="adr-card__meta">',
        ...(status === undefined
          ? []
          : [
              `                <span class="adr-card__status${status === "superseded" ? " adr-card__status--superseded" : ""}">${statusLabel(status)}</span>`,
            ]),
        ...(page.date === undefined
          ? []
          : [
              `                <time class="adr-card__date" datetime="${escapeHtml(page.date)}">${escapeHtml(formatDisplayDate(page.date))}</time>`,
            ]),
        ...(successor === undefined
          ? []
          : [
              `                <a class="adr-card__successor" href="${escapeHtml(successor.path)}">Replaced by ${escapeHtml(successor.title)} <span aria-hidden="true">→</span></a>`,
            ]),
        "              </p>",
        "            </article>",
        "          </li>",
      ].join("\n");
    }),
    "        </ul>",
  ].join("\n");
}

const CATEGORY_LABELS: Readonly<Record<HomelabCategory, string>> = {
  app: "App",
  network: "Network",
  delivery: "Delivery",
};

/** `https://github.com/Rue-Asha/Life-Manager` as `Rue-Asha/Life-Manager`. */
function repoLabel(url: string): string {
  return url.replace(/^https?:\/\/github\.com\//, "");
}

/**
 * The service catalog: where the snapshot came from, then one row per service.
 *
 * The first cell of a row is its row header, and an app's name links to the
 * project whose `repo` is the row's repository, else stays text (A5). The
 * scroll container is focusable and named because a region that only scrolls
 * with a pointer is out of reach of the keyboard.
 */
function renderCatalog(catalog: NonNullable<SubPageExtras["catalog"]>): string {
  const { snapshot, appPaths } = catalog;
  const { source } = snapshot;
  const rows = snapshot.services.map((service) => {
    const appPath =
      service.repo === undefined ? undefined : appPaths.get(service.repo);
    return [
      `              <tr id="${catalogRowId(service.name)}">`,
      appPath === undefined
        ? `                <th scope="row">${escapeHtml(service.name)}</th>`
        : `                <th scope="row"><a class="lnk" href="${escapeHtml(appPath)}">${escapeHtml(service.name)}</a></th>`,
      `                <td>${CATEGORY_LABELS[service.category]}</td>`,
      `                <td>${escapeHtml(service.purpose)}</td>`,
      `                <td>${escapeHtml(service.version ?? "")}</td>`,
      service.repo === undefined
        ? "                <td></td>"
        : `                <td><a class="lnk" href="${escapeHtml(service.repo)}" rel="noopener noreferrer">${escapeHtml(repoLabel(service.repo))} <span aria-hidden="true">↗</span></a></td>`,
      "              </tr>",
    ].join("\n");
  });

  return [
    `        <p class="catalog__source">Snapshot of <a class="lnk" href="${escapeHtml(`${source.url}/commit/${source.sha}`)}" rel="noopener noreferrer">${escapeHtml(`${source.repo}@${source.sha.slice(0, 7)}`)}</a>, synced <time datetime="${escapeHtml(snapshot.syncedAt)}">${escapeHtml(formatDisplayDate(snapshot.syncedAt, "long"))}</time></p>`,
    '        <div class="table-scroll" role="region" aria-label="Service catalog" tabindex="0">',
    '          <table class="catalog">',
    "            <thead>",
    "              <tr>",
    ...["Service", "Category", "Purpose", "Version", "Repo"].map(
      (heading) => `                <th scope="col">${heading}</th>`,
    ),
    "              </tr>",
    "            </thead>",
    "            <tbody>",
    ...rows,
    "            </tbody>",
    "          </table>",
    "        </div>",
  ].join("\n");
}

/** Where a rail row starts: inside the `dl` of the rail's panel. */
const RAIL_INDENT = "                  ";

/** The rail rows only a decision record carries: its status, date and successor. */
function adrRows(page: SubPage, extras: SubPageExtras): string[] {
  const indent = RAIL_INDENT;
  const { status, date } = page;
  if (status === undefined) return [];
  return [
    specItem("Status", statusLabel(status), indent),
    ...(date === undefined
      ? []
      : [
          specItem(
            "Date",
            `<time datetime="${escapeHtml(date)}">${escapeHtml(formatDisplayDate(date, "long"))}</time>`,
            indent,
          ),
        ]),
    ...(extras.successor === undefined
      ? []
      : [
          specItem(
            "Superseded by",
            `<a class="lnk" href="${escapeHtml(extras.successor.path)}">${escapeHtml(extras.successor.title)}</a>`,
            indent,
          ),
        ]),
  ];
}

/** The rail beside a sub-page's prose, or `""` when it has no rows to show. */
function renderRail(rows: readonly string[]): string {
  if (rows.length === 0) return "";
  return [
    '          <aside class="side">',
    '            <div class="panel side__panel">',
    '              <div class="panel__head"><span class="lbl">Details</span></div>',
    '              <div class="side__inner">',
    '                <dl class="spec">',
    ...rows,
    "                </dl>",
    "              </div>",
    "            </div>",
    "          </aside>",
  ].join("\n");
}

/**
 * A sub-page: its header and body below the owning project.
 *
 * It borrows the project page's frame (header panel, section nav, prose) so the
 * pages of one project read as one place. The page title names its project
 * too, because "Architecture" alone says nothing in a tab or a search result.
 */
export function renderSubPage(
  page: SubPage,
  bodyHtml: string,
  extras: SubPageExtras,
): PageDefinition {
  const { project } = extras;
  const back = `<a class="lbl back" href="${projectPath(project.slug)}"><span aria-hidden="true">←</span> ${escapeHtml(project.name)}</a>`;
  const nav = renderSectionNav(extras.sectionNav);
  const verified = renderVerifiedRow(page.verified, RAIL_INDENT);
  const rail = renderRail([
    ...adrRows(page, extras),
    ...(verified === "" ? [] : [verified]),
  ]);
  const contents = renderContents(extractHeadings(bodyHtml));
  const catalog =
    extras.catalog === undefined ? "" : renderCatalog(extras.catalog);
  const related = renderRelated(extras.related);
  const adrCards = renderAdrCards(extras.adrCards ?? []);

  return {
    outputPath: subPageOutputPath(page.projectSlug, page.segments),
    title: `${page.title} · ${project.name}`,
    description: page.summary,
    current: "projects",
    register: "editorial",
    main: [
      '      <article class="shell project">',
      `        ${back}`,
      '        <header class="project__head panel ticks">',
      '          <div class="panel__head">',
      `            <span class="lbl sig">${escapeHtml(project.name)}</span>`,
      "          </div>",
      '          <div class="project__head-body">',
      `            <h1 class="project__name">${escapeHtml(page.title)}</h1>`,
      `            <p class="project__summary">${escapeHtml(page.summary)}</p>`,
      "          </div>",
      "        </header>",
      ...(nav === "" ? [] : [nav]),
      '        <div class="project__body">',
      // The rail comes first in the markup for the reason the project page's
      // does: the narrow layout stacks it above the prose without reordering.
      ...(rail === "" ? [] : [rail]),
      '          <div class="prose">',
      bodyHtml.trimEnd(),
      "          </div>",
      ...(contents === "" ? [] : [contents]),
      "        </div>",
      ...(adrCards === "" ? [] : [adrCards]),
      ...(catalog === "" ? [] : [catalog]),
      ...(related === "" ? [] : [related]),
      '        <p class="back-end">',
      `          ${back}`,
      "        </p>",
      "      </article>",
    ].join("\n"),
  };
}
