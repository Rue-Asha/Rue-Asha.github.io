/**
 * The Decisions index and its decision records on the built real site (S15).
 *
 * These hold the shape the content contract fixes: a card per ADR slug on the
 * index, the four MADR-lite headings in order on every record, and the
 * Tailscale HTTPS record telling its revert. Whether a record is true is the
 * reviewer's check against the PRs, docs and specs it cites (design.md §
 * Decisions), not something a test can pin.
 */

import { describe, expect, it } from "vitest";

import { buildRealSite, readPage } from "./helpers.ts";

const DECISIONS = "/projects/homelab/decisions/";

/** design.md § Content contract, ADR slugs. */
const ADR_SLUGS = [
  "lxc-per-app",
  "terraform-provisions-ansible-configures",
  "self-hosted-runners",
  "apply-behind-approval",
  "version-pin-prs",
  "tailscale-https",
  "shared-security-baseline",
  "ci-test-overhaul",
  "agent-hooks-over-prose",
] as const;

const MADR_HEADINGS = [
  "Context",
  "Options considered",
  "Decision",
  "Consequences",
];

const HOMELAB_PULLS = "https://github.com/Rue-Asha/Homelab-Managment/pull";

function adrPath(slug: string): string {
  return `${DECISIONS}${slug}/`;
}

function stripTags(html: string): string {
  return html
    .replace(/<[^>]+>/g, "")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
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

/** The page's own prose, without the rails, cards or related list around it. */
function body(html: string): string {
  const start = html.indexOf('<div class="prose">');
  if (start === -1) return "";
  const rest = html.slice(start);
  const end = rest.search(
    /<aside class="toc"|<section class="related"|<\/article>/,
  );
  return end === -1 ? rest : rest.slice(0, end);
}

/** Every paragraph and list item of `markup`, as plain text. */
function blocks(markup: string): string[] {
  return [...markup.matchAll(/<(p|li)>([\s\S]*?)<\/\1>/g)].map((m) =>
    stripTags(m[2] ?? ""),
  );
}

describe("Decisions are recorded as ADR pages", () => {
  it("Scenario: Nine ADR pages exist with MADR-lite sections", async () => {
    const { outputRoot } = await buildRealSite();
    const index = await readPage(outputRoot, DECISIONS);

    const cardLinks = [
      ...index.matchAll(
        /<article class="adr-card">\s*<h2 class="adr-card__title"><a href="([^"]*)">/g,
      ),
    ].map((m) => m[1]);
    expect(cardLinks).toEqual(expect.arrayContaining(ADR_SLUGS.map(adrPath)));

    for (const slug of ADR_SLUGS) {
      const html = await readPage(outputRoot, adrPath(slug));
      expect(headings(html), slug).toEqual(MADR_HEADINGS);
    }
  });

  it("Scenario: Tailscale HTTPS ADR records the revert", async () => {
    const { outputRoot } = await buildRealSite();
    const html = await readPage(outputRoot, adrPath("tailscale-https"));

    expect(stripTags(section(html, "Options considered"))).toContain(
      "Let's Encrypt",
    );
    const revertWithReason = blocks(body(html)).filter(
      (text) => /\breverted\b/i.test(text) && /\bbecause\b/i.test(text),
    );
    expect(revertWithReason.length).toBeGreaterThan(0);
    expect(html).toContain(`href="${HOMELAB_PULLS}/83"`);
    expect(html).toContain(`href="${HOMELAB_PULLS}/84"`);
  });

  it("every card carries its status, its date and a one-sentence decision", async () => {
    const { outputRoot } = await buildRealSite();
    const index = await readPage(outputRoot, DECISIONS);
    const cards = [
      ...index.matchAll(/<article class="adr-card">([\s\S]*?)<\/article>/g),
    ].map((m) => m[1] ?? "");

    expect(cards.length).toBeGreaterThanOrEqual(ADR_SLUGS.length);
    for (const card of cards) {
      const summary = stripTags(
        /<p class="adr-card__summary">([\s\S]*?)<\/p>/.exec(card)?.[1] ?? "",
      );
      expect(summary, card).toMatch(/\S\.$/);
      expect(summary, card).not.toMatch(/[.!?]\s+[A-Z]/);
      expect(card).toMatch(/<span class="adr-card__status">Accepted<\/span>/);
      expect(card).toMatch(
        /<time class="adr-card__date" datetime="\d{4}-\d{2}-\d{2}">/,
      );
    }
  });

  it("every record is verified and cites its evidence on GitHub", async () => {
    const { outputRoot } = await buildRealSite();

    for (const slug of ADR_SLUGS) {
      const html = await readPage(outputRoot, adrPath(slug));
      expect(html, slug).toMatch(
        /<dt class="spec__key">Verified<\/dt>\s*<dd class="spec__val"><time datetime="\d{4}-\d{2}-\d{2}">/,
      );
      const external = [...body(html).matchAll(/href="(https?:[^"]*)"/g)].map(
        (m) => m[1] ?? "",
      );
      expect(external.length, slug).toBeGreaterThan(0);
      for (const url of external) {
        expect(url, slug).toMatch(/^https:\/\/github\.com\/Rue-Asha\//);
      }
    }
  });
});
