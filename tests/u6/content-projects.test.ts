/**
 * The five app pages, the rewritten "This site" page and the related links on
 * two posts, on the built real site (S16, S18 to S21).
 *
 * These hold the shape the template fixes: headings in order, the rail row,
 * the links into the homelab and the catalog, the ordering of the Projects
 * index. Whether what the pages say is true is the reviewer's check against
 * each repo's `origin/main` (design.md § Decisions), not something a test can
 * pin; the one exception is the post bodies, which the change must not touch.
 */

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";

import matter from "gray-matter";
import { describe, expect, it } from "vitest";

import { loadContent } from "../../src/content-source.ts";
import { formatLeakFinding, scanText } from "../../src/leak-scan.ts";
import { REPO_ROOT, buildRealSite, readPage } from "./helpers.ts";

/** The template headings of design.md § Content contract, in order. */
const TEMPLATE = [
  "Problem",
  "What it does",
  "Stack",
  "Technically interesting",
  "Testing and releases",
  "Runs on",
  "Status",
];

/** The five apps: page slug and the service name the snapshot's catalog row carries. */
const APPS = [
  { slug: "life-manager", name: "Life Manager" },
  { slug: "rues-arcade", name: "Rues Arcade" },
  { slug: "rues-cooking-hub", name: "Rues Cooking Hub" },
  { slug: "creative-archive", name: "Creative Archive" },
  { slug: "notes-archive", name: "Notes Archive" },
] as const;

const THIS_SITE = "rue-asha-github-io";
const CATALOG = "/projects/homelab/catalog/";

interface SnapshotService {
  readonly name: string;
  readonly category: string;
  readonly repo?: string;
}

async function snapshotServices(): Promise<SnapshotService[]> {
  const raw = await readFile(path.join(REPO_ROOT, "data/homelab.json"), "utf8");
  return (JSON.parse(raw) as { services: SnapshotService[] }).services;
}

function stripTags(html: string): string {
  return html
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** The body headings, in document order, as plain text. */
function headings(html: string): string[] {
  return [...html.matchAll(/<h2 id="[^"]*">([\s\S]*?)<\/h2>/g)].map((m) =>
    stripTags(m[1] ?? ""),
  );
}

/** The markup from the heading named `title` up to the next `h2`. */
function section(html: string, title: string): string {
  const match = [...html.matchAll(/<h2 id="[^"]*">([\s\S]*?)<\/h2>/g)].find(
    (m) => stripTags(m[1] ?? "") === title,
  );
  if (match === undefined) return "";
  const start = match.index + match[0].length;
  const next = html.indexOf("<h2", start);
  return html.slice(start, next === -1 ? undefined : next);
}

/** The date in the rail's Verified row, or undefined when the page has none. */
function verifiedDate(html: string): string | undefined {
  return /<dt class="spec__key">Verified<\/dt>\s*<dd class="spec__val"><time datetime="(\d{4}-\d{2}-\d{2})">/.exec(
    html,
  )?.[1];
}

/** The `href` of every link in the Related list, in order. */
function relatedLinks(html: string): string[] {
  const list = /<section class="related">([\s\S]*?)<\/section>/.exec(html)?.[1];
  return [...(list ?? "").matchAll(/<a\b[^>]*\shref="([^"]*)"/g)].map(
    (m) => m[1] ?? "",
  );
}

/** The article's prose as plain text, without the rail and the Related list. */
function prose(html: string): string {
  const match =
    /<div class="prose">([\s\S]*?)(?:<section class="related">|<\/article>)/.exec(
      html,
    );
  return stripTags(match?.[1] ?? "");
}

async function frontMatterOf(source: string) {
  const { items } = await loadContent({ repoRoot: REPO_ROOT });
  const item = items.find((candidate) => candidate.path === source);
  if (item === undefined) throw new Error(`${source} was not loaded`);
  return item.frontMatter;
}

describe("The app pages follow one template", () => {
  it("Scenario: Five app pages carry the template headings", async () => {
    const { outputRoot } = await buildRealSite();

    for (const { slug } of APPS) {
      const page = await readPage(outputRoot, `/projects/${slug}/`);

      expect(headings(page), slug).toEqual(TEMPLATE);
      expect(verifiedDate(page), slug).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(relatedLinks(page).length, slug).toBeGreaterThan(0);
    }
  });

  it("Scenario: Runs on links the homelab and the catalog row", async () => {
    const { outputRoot } = await buildRealSite();
    const catalog = await readPage(outputRoot, CATALOG);

    for (const { slug } of APPS) {
      const runsOn = section(
        await readPage(outputRoot, `/projects/${slug}/`),
        "Runs on",
      );

      expect(runsOn, slug).toContain('href="/projects/homelab/"');
      expect(runsOn, slug).toContain(`href="${CATALOG}#service-${slug}"`);
      expect(catalog, slug).toContain(`id="service-${slug}"`);
    }
  });

  it("Scenario: Real catalog lists every guest with app links", async () => {
    const { outputRoot } = await buildRealSite();
    const catalog = await readPage(outputRoot, CATALOG);
    const services = await snapshotServices();
    const rows = [
      ...catalog.matchAll(/<tr id="(service-[^"]*)">([\s\S]*?)<\/tr>/g),
    ];

    expect(rows).toHaveLength(services.length);

    for (const { slug, name } of APPS) {
      const row = rows.find((candidate) => candidate[1] === `service-${slug}`);
      const link =
        /<th scope="row"><a\b[^>]*\shref="([^"]*)">([^<]*)<\/a><\/th>/.exec(
          row?.[2] ?? "",
        );

      expect(link?.[1], slug).toBe(`/projects/${slug}/`);
      expect(link?.[2], slug).toBe(name);

      // The row is matched to the page by repo URL, so the two must agree to the letter.
      const repo = services.find((service) => service.name === name)?.repo;
      const frontMatter = await frontMatterOf(
        `content/projects/${slug}/index.md`,
      );
      expect(frontMatter["repo"], slug).toBe(repo);
    }
  });

  it("App page sources pass the leak scan", async () => {
    const findings = [];
    for (const slug of [...APPS.map((app) => app.slug), THIS_SITE]) {
      const file = `content/projects/${slug}/index.md`;
      const text = await readFile(path.join(REPO_ROOT, file), "utf8");
      findings.push(...scanText(text, file));
    }

    expect(findings.map(formatLeakFinding)).toEqual([]);
  });
});

describe("The projects keep the existing ordering", () => {
  const ORDER = [
    "Homelab",
    "Creative Archive",
    "Life Manager",
    "Notes Archive",
    "This site",
    "Rues Arcade",
    "Rues Cooking Hub",
  ];

  it("Scenario: Projects index orders the seven projects", async () => {
    const { outputRoot } = await buildRealSite();

    const index = await readPage(outputRoot, "/projects/");
    const names = [
      ...index.matchAll(/<h2 class="unit__name">([\s\S]*?)<\/h2>/g),
    ].map((m) => stripTags(m[1] ?? ""));
    expect(names).toEqual(ORDER);

    const home = await readPage(outputRoot, "/");
    const selected =
      /<section[^>]*aria-labelledby="home-projects"[\s\S]*?<\/section>/.exec(
        home,
      )?.[0] ?? "";
    const homeNames = [
      ...selected.matchAll(/<span class="row__name">([\s\S]*?)<\/span>/g),
    ].map((m) => stripTags(m[1] ?? ""));
    expect(homeNames).toEqual(ORDER.slice(0, 3));
  });
});

describe('The "This site" page is rewritten on the template', () => {
  it("Scenario: This site page carries the template and the build extension", async () => {
    const { outputRoot } = await buildRealSite();
    const page = await readPage(outputRoot, `/projects/${THIS_SITE}/`);
    const text = prose(page);

    expect(headings(page)).toEqual(TEMPLATE);
    expect(verifiedDate(page)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(stripTags(section(page, "Runs on"))).toContain("GitHub Pages");
    expect(text).toMatch(/sub-pages/i);
    expect(text).toMatch(/\bverified\b/i);
    expect(text).toMatch(/\brelated\b/i);
    expect(text).toMatch(/\bsnapshot\b/i);
    expect(text).toMatch(/leak scan/i);
  });
});

const POSTS = [
  {
    slug: "tailscale-subnet-router",
    related: [
      "/projects/homelab/architecture/",
      "/projects/homelab/decisions/tailscale-https/",
      "/projects/homelab/security/",
    ],
  },
  {
    slug: "my-own-ai-workflow",
    related: [
      "/projects/homelab/decisions/agent-hooks-over-prose/",
      "/projects/homelab/security/",
    ],
  },
] as const;

/**
 * What the two posts were on `origin/main` before this change, recorded once so
 * the test needs no git ref: the SHA-256 of the text after the frontmatter
 * (gray-matter's `content`, byte for byte) and the JSON of the frontmatter
 * without `related`. A post edit that is not a `related:` list changes one of
 * them and this fails; an intended edit to a post updates the record here.
 */
const BASE_POSTS = {
  "tailscale-subnet-router": {
    bodySha256:
      "8aa1e87f0f367d237be7707fb76df13643d2c172f6a05820b137d1045f164a10",
    frontmatter:
      '{"title":"Getting into my homelab from anywhere","summary":"Why I use Tailscale to reach my self-hosted services, how it differs from a commercial VPN provider, and what I learned about how VPNs actually work.","date":"2026-10-19T00:00:00.000Z"}',
  },
  "my-own-ai-workflow": {
    bodySha256:
      "7b1c575a049ab69b888bbb62ba5e22987ca487e99356b0710eef2b630bc4b7c0",
    frontmatter:
      '{"title":"My own AI workflow","summary":"Why vibe coding wasn\'t enough, what I took from AI-DLC and a talk on agent harnesses, and the workflow I ended up building for one person.","date":"2026-10-17T00:00:00.000Z"}',
  },
} as const;

describe("The posts gain related links and nothing else", () => {
  it("Scenario: Posts link their related homelab pages", async () => {
    const { outputRoot } = await buildRealSite();

    for (const { slug, related } of POSTS) {
      const page = await readPage(outputRoot, `/writing/${slug}/`);

      expect([...relatedLinks(page)].sort(), slug).toEqual([...related].sort());
    }
  });

  it("Scenario: Post bodies are untouched", () => {
    for (const { slug } of POSTS) {
      const current = matter(
        readFileSync(
          path.join(REPO_ROOT, `content/posts/${slug}/index.md`),
          "utf8",
        ),
      );
      const rest = Object.fromEntries(
        Object.entries(current.data).filter(([key]) => key !== "related"),
      );

      expect(
        createHash("sha256").update(current.content).digest("hex"),
        slug,
      ).toBe(BASE_POSTS[slug].bodySha256);
      expect(JSON.stringify(rest), slug).toBe(BASE_POSTS[slug].frontmatter);
    }
  });
});
