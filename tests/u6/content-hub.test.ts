/**
 * The homelab hub and its Architecture page on the built real site (S11, S12,
 * S21).
 *
 * These check the shape the content contract fixes — headings, lists, images,
 * links and frontmatter. Whether what the pages say is true is the reviewer's
 * check against the repos and `metrics.md` (design.md § Decisions), not this
 * file's.
 */

import { access, readFile } from "node:fs/promises";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { loadContent } from "../../src/content-source.ts";
import { REPO_ROOT, buildRealSite, readPage } from "./helpers.ts";

const HUB = "/projects/homelab/";
const HUB_SOURCE = "content/projects/homelab/index.md";

const SUB_PAGES = [
  "architecture",
  "delivery",
  "security",
  "decisions",
  "catalog",
] as const;

/** The hand-made diagrams that have to look like `vpn.svg` underneath. */
const C4_DIAGRAMS = [
  "content/projects/homelab/c4-container.svg",
  "content/projects/homelab/architecture/c4-context.svg",
];

/** The arc42-lite skeleton of the Architecture page, in order (design.md § Content contract). */
const ARCHITECTURE_HEADINGS = [
  "Goals and constraints",
  "Context",
  "Solution strategy",
  "Building blocks",
  "Deployment view",
  "Crosscutting concepts",
  "Risks and technical debt",
];

/**
 * The markup of one `h2` section, from its heading to the next `h2` or the end
 * of the article. Empty when the page has no such heading.
 */
function section(html: string, id: string): string {
  const open = `<h2 id="${id}">`;
  const start = html.indexOf(open);
  if (start === -1) return "";
  const rest = html.slice(start + open.length);
  const end = rest.search(/<h2[\s>]|<\/article>/);
  return end === -1 ? rest : rest.slice(0, end);
}

/** The date in the rail's Verified row, or undefined when the page has none. */
function verifiedDate(html: string): string | undefined {
  return /<dt class="spec__key">Verified<\/dt>\s*<dd class="spec__val"><time datetime="(\d{4}-\d{2}-\d{2})">/.exec(
    html,
  )?.[1];
}

/** The items of the first list in `html`, as markup, whitespace collapsed. */
function firstListItems(html: string): string[] {
  const list = /<(ul|ol)>([\s\S]*?)<\/\1>/.exec(html);
  if (list?.[2] === undefined) return [];
  return [...list[2].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) =>
    (m[1] ?? "").replace(/\s+/g, " "),
  );
}

/** Every `<img>` in `html` as its `src` and `alt`. */
function images(html: string): { src: string; alt: string }[] {
  return [...html.matchAll(/<img\b[^>]*>/g)].map(([tag]) => ({
    src: /\ssrc="([^"]*)"/.exec(tag)?.[1] ?? "",
    alt: /\salt="([^"]*)"/.exec(tag)?.[1] ?? "",
  }));
}

async function exists(target: string): Promise<boolean> {
  try {
    await access(target);
    return true;
  } catch {
    return false;
  }
}

/** Sentences of the page the hub replaced (S21); none may come back. */
const OLD_SENTENCES = [
  "There is no Docker and no CI in the deploy path",
  "One service is deployed this way today",
  "a deploy is a playbook run from my machine",
];

async function hubFrontMatter(): Promise<Readonly<Record<string, unknown>>> {
  const { items } = await loadContent({ repoRoot: REPO_ROOT });
  const hub = items.find((item) => item.path === HUB_SOURCE);
  if (hub === undefined) throw new Error(`${HUB_SOURCE} was not loaded`);
  return hub.frontMatter;
}

describe("The old homelab page is replaced", () => {
  it("Scenario: No sentence of the old page remains", async () => {
    const { outputRoot } = await buildRealSite();
    // The old text wrapped mid-sentence; compare on collapsed whitespace so a
    // sentence cannot hide behind a line break.
    const hub = (await readPage(outputRoot, HUB)).replace(/\s+/g, " ");

    expect(OLD_SENTENCES.filter((sentence) => hub.includes(sentence))).toEqual(
      [],
    );
  });

  it("Scenario: Homelab is the featured project on Home", async () => {
    const { outputRoot } = await buildRealSite();
    const home = await readPage(outputRoot, "/");
    const section =
      /<section[^>]*aria-labelledby="home-projects"[\s\S]*?<\/section>/.exec(
        home,
      )?.[0];
    const firstProject = /href="(\/projects\/[^"]+)"/.exec(
      section?.replace(/href="\/projects\/"/g, "") ?? "",
    )?.[1];

    expect(firstProject).toBe(HUB);
    expect((await hubFrontMatter())["featured"]).toBe(true);
  });
});

describe("The hub presents the case", () => {
  it("Scenario: Hub opens with a pitch and dated results", async () => {
    const { outputRoot } = await buildRealSite();
    const hub = await readPage(outputRoot, HUB);
    const summary =
      /<p class="project__summary">([\s\S]*?)<\/p>/.exec(hub)?.[1]?.trim() ??
      "";
    const results = firstListItems(section(hub, "results"));

    expect(summary).toMatch(/[.!?]$/);
    expect(summary.split(/(?<=[.!?])\s+(?=[A-Z])/)).toHaveLength(1);
    expect(results.length).toBeGreaterThanOrEqual(3);
    expect(results.length).toBeLessThanOrEqual(4);
    for (const item of results) {
      expect(item).toMatch(/measured \d{4}-\d{2}-\d{2}/);
      // The digit has to be the result's own number, not the date's.
      expect(item.replace(/measured \d{4}-\d{2}-\d{2}/g, "")).toMatch(/\d/);
    }
  });

  it("Scenario: Hub shows the container diagram and stack table", async () => {
    const { outputRoot } = await buildRealSite();
    const hub = await readPage(outputRoot, HUB);
    const diagram = images(section(hub, "how-it-fits-together")).find(
      (image) => image.src === "c4-container.svg",
    );
    const stack = section(hub, "stack");
    const head = /<thead>([\s\S]*?)<\/thead>/.exec(stack)?.[1] ?? "";
    const body = /<tbody>([\s\S]*?)<\/tbody>/.exec(stack)?.[1] ?? "";

    expect(diagram?.alt.trim()).toBeTruthy();
    expect(
      await exists(path.join(outputRoot, "projects/homelab/c4-container.svg")),
    ).toBe(true);
    expect(
      [...head.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => m[1]),
    ).toEqual(["Tool", "Purpose"]);
    expect(body.match(/<tr>/g)?.length ?? 0).toBeGreaterThanOrEqual(5);
  });

  it("Scenario: Hub links every sub-page and the evidence", async () => {
    const { outputRoot } = await buildRealSite();
    const hub = await readPage(outputRoot, HUB);
    const readMore = section(hub, "read-more");
    const evidence = section(hub, "evidence");

    expect(
      SUB_PAGES.filter(
        (sub) => !readMore.includes(`href="/projects/homelab/${sub}/"`),
      ),
    ).toEqual([]);
    expect(evidence).toContain(
      'href="https://github.com/Rue-Asha/Homelab-Managment"',
    );
    expect(evidence).toContain('href="https://github.com/Rue-Asha/ci"');
    expect(evidence).toMatch(
      /href="https:\/\/github\.com\/Rue-Asha\/[^/"]+\/blob\/main\/\.github\/workflows\/[^"]+"/,
    );
    expect((await hubFrontMatter())["verified"]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(verifiedDate(hub)).toBe((await hubFrontMatter())["verified"]);
  });
});

describe("The diagrams match the site", () => {
  it("Scenario: C4 diagrams carry the reference SVG's structure", async () => {
    for (const file of C4_DIAGRAMS) {
      const svg = (await readFile(path.join(REPO_ROOT, file), "utf8")).trim();
      const root = /^<svg\b[^>]*>/.exec(svg)?.[0] ?? "";
      const references = [
        ...svg.matchAll(/\bhref="([^"]*)"|\burl\(\s*['"]?([^'")]*)/g),
      ].map((m) => m[1] ?? m[2] ?? "");
      const withoutNamespace = svg.replace(
        ' xmlns="http://www.w3.org/2000/svg"',
        "",
      );

      expect(root, file).toMatch(/\srole="img"/);
      expect(svg.slice(root.length).trimStart(), file).toMatch(
        /^<title>[^<]+<\/title>/,
      );
      expect(svg.includes("url(data:font/woff2;base64,"), file).toBe(true);
      expect(
        references.filter(
          (ref) => !ref.startsWith("#") && !ref.startsWith("data:"),
        ),
        file,
      ).toEqual([]);
      expect(/https?:\/\/|<script\b/i.test(withoutNamespace), file).toBe(false);
    }
  });
});

describe("The Architecture page follows arc42-lite", () => {
  it("Scenario: Architecture page carries the arc42-lite sections", async () => {
    const { outputRoot } = await buildRealSite();
    const page = await readPage(outputRoot, "/projects/homelab/architecture/");
    const headings = [...page.matchAll(/<h2 id="[^"]*">([\s\S]*?)<\/h2>/g)].map(
      (m) => m[1],
    );
    const diagram = images(section(page, "context")).find(
      (image) => image.src === "c4-context.svg",
    );
    const strategy = firstListItems(section(page, "solution-strategy"));

    expect(
      headings.filter((heading) =>
        ARCHITECTURE_HEADINGS.includes(heading ?? ""),
      ),
    ).toEqual(ARCHITECTURE_HEADINGS);
    expect(diagram?.alt.trim()).toBeTruthy();
    expect(strategy.length).toBeGreaterThanOrEqual(1);
    expect(strategy.length).toBeLessThanOrEqual(6);
  });
});
