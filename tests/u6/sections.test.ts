/**
 * The renderers behind the new project pages (S3 to S6, S16, A4): section nav,
 * ADR cards, Verified row, Related list, catalog table and sub-page contents
 * rail.
 *
 * Most scenarios read the pages the build writes for `fixtures/showcase-site`,
 * so what is asserted is what the build hands the renderers and what they print
 * together. Scenarios about a state the showcase fixture does not hold build a
 * smaller fixture (a project with one sub-page) or call the renderer directly
 * (an unmatched app row).
 */

import { describe, expect, it } from "vitest";

import { renderPost, renderProject } from "../../src/page-renderer/pages.ts";
import {
  renderRelated,
  renderSectionNav,
  renderSubPage,
  renderVerifiedRow,
} from "../../src/page-renderer/sections.ts";
import type { HomelabSnapshot, SubPage } from "../../src/types.ts";
import { aPost, aProject } from "../u1/helpers.ts";
import { buildFixture, readPage } from "./helpers.ts";

const BUILD_DATE = "2026-12-09";

let built: ReturnType<typeof buildFixture> | undefined;

/** The showcase fixture, built once per file. */
function showcase(): ReturnType<typeof buildFixture> {
  built ??= buildFixture("showcase-site", { buildDate: BUILD_DATE });
  return built;
}

async function page(sitePath: string): Promise<string> {
  return readPage((await showcase()).outputRoot, sitePath);
}

interface Anchor {
  readonly href: string;
  readonly text: string;
  readonly attributes: ReadonlyMap<string, string>;
}

/** Every `<a>` in a piece of markup, with its attributes and its plain text. */
function anchors(html: string): Anchor[] {
  return [...html.matchAll(/<a ([^>]*)>([\s\S]*?)<\/a>/g)].map((match) => {
    const attributes = new Map(
      [...(match[1] ?? "").matchAll(/([a-z-]+)="([^"]*)"/g)].map((pair) => [
        pair[1] ?? "",
        pair[2] ?? "",
      ]),
    );
    return {
      href: attributes.get("href") ?? "",
      text: (match[2] ?? "")
        .replace(/<[^>]*>/g, "")
        .replace(/\s+/g, " ")
        .trim(),
      attributes,
    };
  });
}

/** The first element of `tag` whose opening tag matches `open`, through its close. */
function element(html: string, tag: string, open: RegExp): string {
  const start = html.search(open);
  if (start < 0) return "";
  const end = html.indexOf(`</${tag}>`, start);
  return html.slice(start, end + tag.length + 3);
}

function sectionNav(html: string): string {
  return element(html, "nav", /<nav class="secnav" aria-label="Sections"/);
}

function navLinks(html: string): Anchor[] {
  return anchors(sectionNav(html)).filter(
    (anchor) => anchor.attributes.get("class") === "secnav__link",
  );
}

function aSubPage(overrides: Partial<SubPage> = {}): SubPage {
  return {
    projectSlug: "beta",
    segments: ["notes"],
    slug: "notes",
    title: "Notes",
    summary: "What was written down along the way.",
    related: [],
    body: "Body text.",
    sourcePath: "content/projects/beta/notes/index.md",
    ...overrides,
  };
}

/** The rail's key/value rows of a page, in order, with markup left in the value. */
function railRows(html: string): [string, string][] {
  const rail = element(html, "aside", /<aside class="side"/);
  return [
    ...rail.matchAll(
      /<dt class="spec__key">([^<]*)<\/dt>\s*<dd class="spec__val">([\s\S]*?)<\/dd>/g,
    ),
  ].map((row) => [row[1] ?? "", (row[2] ?? "").trim()]);
}

const HARBOR_NAV = [
  { text: "Overview", href: "/projects/harbor/" },
  { text: "Architecture", href: "/projects/harbor/architecture/" },
  { text: "Delivery", href: "/projects/harbor/delivery/" },
  { text: "Decisions", href: "/projects/harbor/decisions/" },
  { text: "Catalog", href: "/projects/harbor/catalog/" },
];

describe("Projects with sub-pages show a section nav", () => {
  it("Scenario: Section nav lists Overview then children in order", async () => {
    for (const sitePath of [
      "/projects/harbor/",
      "/projects/harbor/architecture/",
      "/projects/harbor/decisions/",
    ]) {
      const links = navLinks(await page(sitePath)).map(({ text, href }) => ({
        text,
        href,
      }));

      expect(links, sitePath).toEqual(HARBOR_NAV);
    }
  });

  it("Scenario: Current page is marked in the section nav", async () => {
    const links = navLinks(await page("/projects/harbor/architecture/"));
    const marked = links.filter((link) => link.attributes.has("aria-current"));

    expect(marked).toHaveLength(1);
    expect(marked[0]?.text).toBe("Architecture");
    expect(marked[0]?.attributes.get("aria-current")).toBe("page");
  });

  it("marks Overview on the project page", async () => {
    const links = navLinks(await page("/projects/harbor/"));
    const marked = links.filter((link) => link.attributes.has("aria-current"));

    expect(marked.map((link) => link.text)).toEqual(["Overview"]);
    expect(marked[0]?.attributes.get("aria-current")).toBe("page");
  });

  it("Scenario: ADR page marks Decisions as current", async () => {
    const links = navLinks(
      await page("/projects/harbor/decisions/automatic-version-pins/"),
    );
    const marked = links.filter((link) => link.attributes.has("aria-current"));

    expect(marked.map((link) => link.text)).toEqual(["Decisions"]);
    expect(marked[0]?.attributes.get("aria-current")).toBe("true");
    expect(
      links.filter((link) => link.attributes.get("aria-current") === "page"),
    ).toEqual([]);
  });

  it("Scenario: Project with one sub-page still shows the nav", async () => {
    const { outputRoot } = await buildFixture("sections-one-child");

    for (const [sitePath, current] of [
      ["/projects/beta/", "Overview"],
      ["/projects/beta/notes/", "Notes"],
    ] as const) {
      const links = navLinks(await readPage(outputRoot, sitePath));

      expect(
        links.map(({ text, href }) => ({ text, href })),
        sitePath,
      ).toEqual([
        { text: "Overview", href: "/projects/beta/" },
        { text: "Notes", href: "/projects/beta/notes/" },
      ]);
      expect(
        links
          .filter((link) => link.attributes.has("aria-current"))
          .map((link) => link.text),
        sitePath,
      ).toEqual([current]);
    }
  });

  it("Scenario: Project without sub-pages renders as before", async () => {
    const html = await page("/projects/lantern/");

    expect(html).not.toContain("secnav");
    expect(html).not.toContain("related");
    expect(html).not.toContain("Verified");
    expect(html).toContain('class="project__head panel ticks"');
    expect(html).toContain('<span class="lbl">Spec</span>');
    expect(html).toContain('<dt class="spec__key">Tools</dt>');
    expect(anchors(element(html, "nav", /<nav class="nextnav"/))[0]).toEqual(
      expect.objectContaining({ href: "/projects/harbor/" }),
    );
  });

  it("renders nothing without nav data", () => {
    expect(renderSectionNav(undefined)).toBe("");
  });

  it("names the nav and keeps every title escaped", () => {
    const html = renderSectionNav({
      overview: { title: "Overview", path: "/projects/beta/" },
      children: [{ title: "Q&A <b>", path: "/projects/beta/qa/" }],
      currentPath: "/projects/beta/",
      mode: "page",
    });

    expect(html).toContain('<nav class="secnav" aria-label="Sections">');
    expect(html).toContain("Q&amp;A &lt;b&gt;");
    expect(html).not.toContain("<b>");
    expect(html).not.toContain("style=");
  });

  it("marks a current path that matches no entry as nothing", () => {
    const html = renderSectionNav({
      overview: { title: "Overview", path: "/projects/beta/" },
      children: [{ title: "Notes", path: "/projects/beta/notes/" }],
      currentPath: "/projects/beta/other/",
      mode: "page",
    });

    expect(html).not.toContain("aria-current");
  });
});

describe("Sub-page template", () => {
  it("shows the project back link, the header and the body of a sub-page", async () => {
    const html = await page("/projects/harbor/delivery/");

    expect(anchors(element(html, "a", /<a class="lbl back"/))[0]).toEqual(
      expect.objectContaining({ href: "/projects/harbor/", text: "← Harbor" }),
    );
    expect(html).toContain('<h1 class="project__name">Delivery</h1>');
    expect(html).toContain(
      '<p class="project__summary">How a change gets from a pull request to a running app, with the numbers behind it.</p>',
    );
    expect(html).toContain('<div class="prose">');
    expect(html).toContain("A change is built and tested on a check runner.");
  });

  it("names the project in the page title", async () => {
    const html = await page("/projects/harbor/delivery/");

    expect(html).toContain("<title>Delivery · Harbor · Rue Asha</title>");
  });

  it("keeps the Projects entry of the primary nav current", async () => {
    const html = await page("/projects/harbor/delivery/");

    expect(html).toMatch(/<a [^>]*href="\/projects\/"[^>]*aria-current="page"/);
  });

  it("puts the header before the section nav and the nav before the body", async () => {
    const html = await page("/projects/harbor/architecture/");

    const head = html.indexOf('class="project__head');
    const nav = html.indexOf('class="secnav"');
    const body = html.indexOf('class="project__body"');
    expect(head).toBeGreaterThan(0);
    expect(nav).toBeGreaterThan(head);
    expect(body).toBeGreaterThan(nav);
  });

  it("ends with a second way back to the project", async () => {
    const html = await page("/projects/harbor/architecture/");

    const end = element(html, "p", /<p class="back-end"/);
    expect(anchors(end)[0]).toEqual(
      expect.objectContaining({ href: "/projects/harbor/" }),
    );
  });

  it("carries no inline style and no script", async () => {
    for (const sitePath of [
      "/projects/harbor/",
      "/projects/harbor/architecture/",
      "/projects/harbor/decisions/",
      "/projects/harbor/catalog/",
    ]) {
      const html = await page(sitePath);
      expect(html, sitePath).not.toMatch(/\sstyle=/);
      expect(html, sitePath).not.toContain("<script");
    }
  });
});

function adrCards(html: string): string[] {
  return [
    ...html.matchAll(/<article class="adr-card">[\s\S]*?<\/article>/g),
  ].map((match) => match[0]);
}

function cardTitle(card: string): Anchor | undefined {
  return anchors(element(card, "h2", /<h2 class="adr-card__title"/))[0];
}

describe("Decisions index lists its ADR pages as cards", () => {
  it("Scenario: Decisions index lists ADR children as cards", async () => {
    const html = await page("/projects/harbor/decisions/");
    const cards = adrCards(html);

    expect(cards).toHaveLength(3);
    expect(html).toMatch(
      /<ul class="adr-list" aria-label="Decision records">\s*<li>\s*<article class="adr-card">/,
    );
    const expected = [
      {
        slug: "automatic-version-pins",
        title: "Automatic version pins",
        summary:
          "A release opens a pull request that bumps the pin, and a green pull request merges itself.",
        status: '<span class="adr-card__status">Accepted</span>',
        time: '<time class="adr-card__date" datetime="2026-05-18">18 MAY 2026</time>',
      },
      {
        slug: "manual-version-pins",
        title: "Manual version pins",
        summary:
          "App versions are edited by hand in the inventory when a release is ready.",
        status:
          '<span class="adr-card__status adr-card__status--superseded">Superseded</span>',
        time: '<time class="adr-card__date" datetime="2026-02-10">10 FEB 2026</time>',
      },
      {
        slug: "one-container-per-app",
        title: "One container per app",
        summary:
          "Every app runs in its own lightweight container instead of sharing a virtual machine.",
        status: '<span class="adr-card__status">Accepted</span>',
        time: '<time class="adr-card__date" datetime="2026-01-12">12 JAN 2026</time>',
      },
    ];
    for (const { slug, title, summary, status, time } of expected) {
      const card = cards.find((candidate) =>
        candidate.includes(`/decisions/${slug}/`),
      );
      expect(card, slug).toBeDefined();
      expect(cardTitle(card ?? ""), slug).toEqual(
        expect.objectContaining({
          href: `/projects/harbor/decisions/${slug}/`,
          text: title,
        }),
      );
      expect(card, slug).toContain(
        `<p class="adr-card__summary">${summary}</p>`,
      );
      expect(card, slug).toContain(status);
      expect(card, slug).toContain(time);
      expect(card?.includes("adr-card__successor"), slug).toBe(
        slug === "manual-version-pins",
      );
    }
  });

  it("Scenario: ADR cards order by order then date", async () => {
    const cards = adrCards(await page("/projects/harbor/decisions/"));

    // An explicit order wins, then the earlier date; slug order would give
    // automatic, manual, one-container.
    expect(cards.map((card) => cardTitle(card)?.text)).toEqual([
      "Automatic version pins",
      "One container per app",
      "Manual version pins",
    ]);
  });

  it("Scenario: Superseded ADR is labelled and links to its successor", async () => {
    const decisions = await page("/projects/harbor/decisions/");
    const card = adrCards(decisions).find((candidate) =>
      candidate.includes("/decisions/manual-version-pins/"),
    );

    expect(card).toContain(
      '<span class="adr-card__status adr-card__status--superseded">Superseded</span>',
    );
    expect(anchors(card ?? "").at(-1)).toEqual(
      expect.objectContaining({
        href: "/projects/harbor/decisions/automatic-version-pins/",
        text: "Replaced by Automatic version pins →",
      }),
    );
    expect(
      anchors(card ?? "")
        .at(-1)
        ?.attributes.get("class"),
    ).toBe("adr-card__successor");

    const adr = await page("/projects/harbor/decisions/manual-version-pins/");
    const rows = railRows(adr);
    expect(rows.map(([key]) => key)).toContain("Status");
    expect(Object.fromEntries(rows)["Status"]).toBe("Superseded");
    const successor = anchors(Object.fromEntries(rows)["Superseded by"] ?? "");
    expect(successor).toEqual([
      expect.objectContaining({
        href: "/projects/harbor/decisions/automatic-version-pins/",
        text: "Automatic version pins",
      }),
    ]);
  });

  it("gives an accepted ADR page its status and date and no successor row", async () => {
    const rows = railRows(
      await page("/projects/harbor/decisions/automatic-version-pins/"),
    );

    expect(rows.map(([key]) => key)).toEqual(["Status", "Date"]);
    expect(Object.fromEntries(rows)["Status"]).toBe("Accepted");
    expect(Object.fromEntries(rows)["Date"]).toBe(
      '<time datetime="2026-05-18">18 MAY 2026</time>',
    );
  });

  it("lists cards only on the decisions page", async () => {
    for (const sitePath of [
      "/projects/harbor/",
      "/projects/harbor/architecture/",
      "/projects/harbor/decisions/manual-version-pins/",
      "/projects/harbor/catalog/",
    ]) {
      expect(await page(sitePath), sitePath).not.toContain("adr-list");
    }
  });

  it("gives pages that are not decision records no Status or Date row", async () => {
    for (const sitePath of [
      "/projects/harbor/architecture/",
      "/projects/harbor/decisions/",
    ]) {
      const keys = railRows(await page(sitePath)).map(([key]) => key);
      expect(keys, sitePath).not.toContain("Status");
      expect(keys, sitePath).not.toContain("Date");
    }
  });

  it("renders no list for a decisions page without cards", () => {
    const html = renderSubPage(
      aSubPage({ layout: "decisions" }),
      "<p>Body.</p>",
      { project: aProject({ slug: "beta" }), related: [], adrCards: [] },
    ).main;

    expect(html).not.toContain("adr-list");
  });
});

describe("Verified dates are shown in the rail", () => {
  it("Scenario: Verified date shows in the rail", async () => {
    const project = railRows(await page("/projects/harbor/"));
    const subPage = railRows(await page("/projects/harbor/architecture/"));

    expect(Object.fromEntries(project)["Verified"]).toBe(
      '<time datetime="2026-09-18">18 SEPTEMBER 2026</time>',
    );
    expect(Object.fromEntries(subPage)["Verified"]).toBe(
      '<time datetime="2026-09-15">15 SEPTEMBER 2026</time>',
    );
  });

  it("puts Verified after the rows the page already had", async () => {
    expect(
      railRows(await page("/projects/harbor/")).map(([key]) => key),
    ).toEqual(["Year", "Type", "Tools", "Links", "Verified"]);
  });

  it("Scenario: Absent verified shows no badge and no warning", async () => {
    const { manifest } = await showcase();
    const delivery = await page("/projects/harbor/delivery/");
    const lantern = await page("/projects/lantern/");

    expect(delivery).not.toContain("Verified");
    expect(lantern).not.toContain("Verified");
    expect(railRows(lantern).map(([key]) => key)).toEqual([
      "Year",
      "Type",
      "Tools",
      "Links",
    ]);
    expect(manifest.warnings).toEqual([]);
  });

  it("draws no rail on a sub-page that has nothing to put in it", async () => {
    expect(await page("/projects/harbor/delivery/")).not.toContain(
      '<aside class="side">',
    );
  });

  it("puts Verified under a decision record's own rows", async () => {
    const html = await page("/projects/harbor/decisions/");

    expect(railRows(html)).toEqual([
      ["Verified", '<time datetime="2026-09-20">20 SEPTEMBER 2026</time>'],
    ]);
  });

  it("renders nothing without a date and a time element with one", () => {
    const indent = "  ";

    expect(renderVerifiedRow(undefined, indent)).toBe("");
    expect(renderVerifiedRow("2026-12-01", indent)).toBe(
      [
        '  <div class="spec__item">',
        '    <dt class="spec__key">Verified</dt>',
        '    <dd class="spec__val"><time datetime="2026-12-01">01 DECEMBER 2026</time></dd>',
        "  </div>",
      ].join("\n"),
    );
  });
});

/** The links of the Related list on a page, in order. */
function relatedLinks(html: string): Anchor[] {
  return anchors(element(html, "section", /<section class="related"/));
}

describe("Related lists link site-internal pages", () => {
  it("Scenario: Related list shows each target's title", async () => {
    const html = await page("/projects/harbor/");

    expect(
      relatedLinks(html).map(({ href, text }) => ({ href, text })),
    ).toEqual([
      {
        href: "/projects/harbor/decisions/automatic-version-pins/",
        text: "Automatic version pins",
      },
      { href: "/writing/keeping-harbor-small/", text: "Keeping Harbor small" },
    ]);
    expect(html).toMatch(
      /<section class="related">\s*<h2 class="lbl">Related<\/h2>\s*<ul class="related__list">\s*<li>\s*<a /,
    );
  });

  it("Scenario: Post renders its related list", async () => {
    const html = await page("/writing/keeping-harbor-small/");

    expect(
      relatedLinks(html).map(({ href, text }) => ({ href, text })),
    ).toEqual([
      { href: "/projects/harbor/", text: "Harbor" },
      {
        href: "/projects/harbor/decisions/one-container-per-app/",
        text: "One container per app",
      },
    ]);
  });

  it("shows a sub-page's related list under its body", async () => {
    const html = await page("/projects/harbor/architecture/");

    expect(relatedLinks(html).map(({ text }) => text)).toEqual([
      "One container per app",
    ]);
    expect(html.indexOf('class="related"')).toBeGreaterThan(
      html.indexOf('class="project__body"'),
    );
  });

  it("puts the list after the body and before the way on", async () => {
    const project = await page("/projects/harbor/");
    const post = await page("/writing/keeping-harbor-small/");

    expect(project.indexOf('class="related"')).toBeGreaterThan(
      project.indexOf('class="project__body"'),
    );
    expect(project.indexOf('class="related"')).toBeLessThan(
      project.indexOf('class="nextnav"'),
    );
    expect(post.indexOf('class="related"')).toBeGreaterThan(
      post.indexOf('class="post__body"'),
    );
    // The fixture has one post, so there is no neighbour rail to come before.
    expect(post.indexOf('class="related"')).toBeLessThan(
      post.indexOf('class="back-end"'),
    );
  });

  it("draws no list on a page without related links", async () => {
    for (const sitePath of [
      "/projects/lantern/",
      "/projects/harbor/delivery/",
    ]) {
      expect(await page(sitePath), sitePath).not.toContain("related");
    }
  });

  it("renders nothing without links and escapes the titles it has", () => {
    expect(renderRelated([])).toBe("");

    const html = renderRelated([{ path: "/a/", title: "Q&A <b>" }]);
    expect(html).toContain("Q&amp;A &lt;b&gt;");
    expect(html).not.toContain("<b>");
  });

  it("takes the list through renderPost, renderProject and renderSubPage", () => {
    const links = [{ path: "/projects/beta/", title: "Beta" }];
    const project = aProject({ slug: "beta", name: "Beta" });

    for (const { main } of [
      renderPost(aPost(), "<p>Body.</p>", [], {}, links),
      renderProject(project, "<p>Body.</p>", 0, undefined, { related: links }),
      renderSubPage(aSubPage(), "<p>Body.</p>", { project, related: links }),
    ]) {
      expect(relatedLinks(main)).toEqual([
        expect.objectContaining({ href: "/projects/beta/", text: "Beta" }),
      ]);
    }
  });
});

/** The catalog table's rows: the row id and the text of every cell. */
function catalogRows(html: string): { id: string; cells: string[] }[] {
  const table = element(html, "table", /<table class="catalog"/);
  return [...table.matchAll(/<tr id="([^"]*)">([\s\S]*?)<\/tr>/g)].map(
    (row) => ({
      id: row[1] ?? "",
      cells: [
        ...(row[2] ?? "").matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g),
      ].map((cell) =>
        (cell[1] ?? "")
          .replace(/<[^>]*>/g, "")
          .replace(/\s+/g, " ")
          .trim(),
      ),
    }),
  );
}

describe("The catalog page renders the snapshot", () => {
  it("Scenario: Catalog table renders the snapshot", async () => {
    const html = await page("/projects/harbor/catalog/");

    const source = element(html, "p", /<p class="catalog__source"/);
    expect(source.replace(/<[^>]*>/g, "")).toBe(
      "Snapshot of Rue-Asha/Harbor@89abcde, synced 20 SEPTEMBER 2026",
    );
    expect(anchors(source)).toEqual([
      expect.objectContaining({
        href: "https://github.com/Rue-Asha/Harbor/commit/89abcdef0123456789abcdef0123456789abcdef",
        text: "Rue-Asha/Harbor@89abcde",
      }),
    ]);
    expect(source).toContain(
      '<time datetime="2026-09-20">20 SEPTEMBER 2026</time>',
    );

    expect(html).toMatch(
      /<div class="table-scroll"[^>]*>\s*<table class="catalog">/,
    );
    expect(html.indexOf('class="catalog__source"')).toBeLessThan(
      html.indexOf('class="table-scroll"'),
    );
    const head = element(html, "thead", /<thead>/);
    expect(
      [...head.matchAll(/<th scope="col">([^<]*)<\/th>/g)].map(
        (cell) => cell[1],
      ),
    ).toEqual(["Service", "Category", "Purpose", "Version", "Repo"]);

    expect(catalogRows(html)).toEqual([
      {
        id: "service-lantern",
        cells: [
          "Lantern",
          "App",
          "Weekly planner with one backlog and a Today view.",
          "v2.4.1",
          "Rue-Asha/Lantern ↗",
        ],
      },
      {
        id: "service-ledger",
        cells: [
          "Ledger",
          "App",
          "Household accounts with monthly summaries.",
          "v0.9.0",
          "Rue-Asha/Ledger ↗",
        ],
      },
      {
        id: "service-gateway",
        cells: [
          "Gateway",
          "Network",
          "Subnet router into the private overlay network.",
          "",
          "",
        ],
      },
      {
        id: "service-resolver",
        cells: [
          "Resolver",
          "Network",
          "Name resolution and ad filtering for the home network.",
          "",
          "",
        ],
      },
      {
        id: "service-build-runner",
        cells: [
          "Build runner",
          "Delivery",
          "Runs the checks for every pull request.",
          "",
          "",
        ],
      },
      {
        id: "service-deploy-runner",
        cells: [
          "Deploy runner",
          "Delivery",
          "Applies infrastructure and app changes behind an approval.",
          "",
          "",
        ],
      },
    ]);
  });

  it("Scenario: App catalog rows link to their project pages", async () => {
    const html = await page("/projects/harbor/catalog/");
    const table = element(html, "table", /<table class="catalog"/);
    const nameCell = (id: string): string =>
      element(
        element(table, "tr", new RegExp(`<tr id="${id}"`)),
        "th",
        /<th scope="row"/,
      );

    expect(anchors(nameCell("service-lantern"))).toEqual([
      expect.objectContaining({ href: "/projects/lantern/", text: "Lantern" }),
    ]);
    // No project page names Ledger's repository, so the row stays plain text.
    expect(anchors(nameCell("service-ledger"))).toEqual([]);
    expect(nameCell("service-ledger")).toContain("Ledger");
    for (const id of ["service-gateway", "service-build-runner"]) {
      expect(anchors(nameCell(id)), id).toEqual([]);
    }
  });

  it("links an app row's repository outside the site", async () => {
    const html = await page("/projects/harbor/catalog/");
    const row = element(
      element(html, "table", /<table class="catalog"/),
      "tr",
      /<tr id="service-lantern"/,
    );

    expect(anchors(row).at(-1)).toEqual(
      expect.objectContaining({
        href: "https://github.com/Rue-Asha/Lantern",
        text: "Rue-Asha/Lantern ↗",
      }),
    );
    expect(anchors(row).at(-1)?.attributes.get("rel")).toBe(
      "noopener noreferrer",
    );
  });

  it("makes the scrolling table reachable and named for keyboard and screen reader users", async () => {
    const html = await page("/projects/harbor/catalog/");

    expect(html).toContain(
      '<div class="table-scroll" role="region" aria-label="Service catalog" tabindex="0">',
    );
    expect(html).toContain('<th scope="row">');
  });

  it("draws the catalog under the intro and before the way back", async () => {
    const html = await page("/projects/harbor/catalog/");

    expect(html.indexOf('class="catalog__source"')).toBeGreaterThan(
      html.indexOf('class="project__body"'),
    );
    expect(html.indexOf('class="table-scroll"')).toBeLessThan(
      html.indexOf('class="back-end"'),
    );
  });

  it("draws a catalog only on the catalog page", async () => {
    for (const sitePath of [
      "/projects/harbor/",
      "/projects/harbor/architecture/",
      "/projects/harbor/decisions/",
    ]) {
      const html = await page(sitePath);
      expect(html, sitePath).not.toContain("catalog__source");
      expect(html, sitePath).not.toContain('class="catalog"');
    }
  });

  it("escapes what the snapshot says and links an unmatched app as text", () => {
    const snapshot: HomelabSnapshot = {
      source: {
        repo: "Rue-Asha/Harbor",
        url: "https://github.com/Rue-Asha/Harbor",
        sha: "0123456789abcdef0123456789abcdef01234567",
      },
      syncedAt: "2026-12-01",
      services: [
        {
          name: "Q&A",
          category: "app",
          purpose: "Does <i>things</i>.",
          repo: "https://github.com/Rue-Asha/qa",
          version: "v1.0.0",
        },
      ],
    };
    const html = renderSubPage(
      aSubPage({ layout: "catalog" }),
      "<p>Intro.</p>",
      {
        project: aProject({ slug: "beta" }),
        related: [],
        catalog: { snapshot, appPaths: new Map() },
      },
    ).main;

    expect(html).toContain('<tr id="service-q-a">');
    expect(html).toContain('<th scope="row">Q&amp;A</th>');
    expect(html).toContain("Does &lt;i&gt;things&lt;/i&gt;.");
    expect(html).not.toContain("<i>");
    expect(html).not.toContain('<th scope="row"><a');
  });

  it("renders no catalog without snapshot data", () => {
    const html = renderSubPage(
      aSubPage({ layout: "catalog" }),
      "<p>Intro.</p>",
      { project: aProject({ slug: "beta" }), related: [] },
    ).main;

    expect(html).not.toContain("catalog__source");
    expect(html).not.toContain('class="catalog"');
  });
});

/** The contents rail of a page with its own indentation, or `""`. */
function contents(html: string): string {
  const rail = element(html, "aside", /<aside class="toc"/);
  if (rail === "") return "";
  const start = html.indexOf(rail);
  return html.slice(html.lastIndexOf("\n", start) + 1, start) + rail;
}

/** `renderPost`'s contents rail for two headings, recorded before it was shared. */
const POST_CONTENTS = [
  '          <aside class="toc" aria-label="Contents">',
  '            <div class="toc__panel panel">',
  '              <div class="panel__head">',
  '                <span class="lbl">Contents</span>',
  '                <span class="lbl panel__head-end">02</span>',
  "              </div>",
  '              <ol class="toc__list">',
  "                <li>",
  '                  <a class="toc__link" href="#first-section">',
  '                    <span class="toc__num">01</span>',
  "                    <span>First section</span>",
  "                  </a>",
  "                </li>",
  "                <li>",
  '                  <a class="toc__link" href="#second-section">',
  '                    <span class="toc__num">02</span>',
  "                    <span>Second <code>section</code></span>",
  "                  </a>",
  "                </li>",
  "              </ol>",
  "            </div>",
  "          </aside>",
].join("\n");

describe("Sub-pages show a contents rail", () => {
  it("Scenario: Sub-page with several sections shows a contents rail", async () => {
    const html = await page("/projects/harbor/architecture/");
    const rail = contents(html);

    expect(html.match(/<aside class="toc"/g)).toHaveLength(1);
    expect(rail).toContain('<aside class="toc" aria-label="Contents">');
    const links = anchors(rail);
    expect(links.map((link) => link.href)).toEqual([
      "#context",
      "#building-blocks",
      "#deployment-view",
    ]);
    expect(links.map((link) => link.attributes.get("class"))).toEqual([
      "toc__link",
      "toc__link",
      "toc__link",
    ]);
    expect(links.map((link) => link.text)).toEqual([
      "01 Context",
      "02 Building blocks",
      "03 Deployment view",
    ]);
    expect(rail).toContain('<span class="lbl panel__head-end">03</span>');
    // The anchors lead to headings the body really has.
    for (const id of ["context", "building-blocks", "deployment-view"]) {
      expect(html).toContain(`<h2 id="${id}">`);
    }
  });

  it("Scenario: Sub-page with one section shows no contents rail", async () => {
    expect(await page("/projects/harbor/delivery/")).not.toContain(
      '<aside class="toc"',
    );
    expect(await page("/projects/harbor/catalog/")).not.toContain(
      '<aside class="toc"',
    );
  });

  it("shows the rail on a decision record, after the prose", async () => {
    const html = await page("/projects/harbor/decisions/manual-version-pins/");

    expect(anchors(contents(html)).map((link) => link.href)).toEqual([
      "#context",
      "#options-considered",
      "#decision",
      "#consequences",
    ]);
    expect(html.indexOf('<aside class="toc"')).toBeGreaterThan(
      html.indexOf('<div class="prose">'),
    );
    expect(html.indexOf('<aside class="toc"')).toBeLessThan(
      html.indexOf('class="back-end"'),
    );
  });

  it("keeps the project page, which is not a sub-page, without one", async () => {
    expect(await page("/projects/harbor/")).not.toContain('<aside class="toc"');
  });

  it("Scenario: Post contents rail is unchanged", () => {
    const { main } = renderPost(aPost(), "<p>Body.</p>", [
      { id: "first-section", html: "First section" },
      { id: "second-section", html: "Second <code>section</code>" },
    ]);

    expect(contents(main)).toBe(POST_CONTENTS);
  });

  it("gives a sub-page the same rail markup a post gets", () => {
    const { main } = renderSubPage(
      aSubPage(),
      '<h2 id="first-section">First section</h2><h2 id="second-section">Second <code>section</code></h2>',
      { project: aProject({ slug: "beta" }), related: [] },
    );

    expect(contents(main)).toBe(POST_CONTENTS);
  });
});
