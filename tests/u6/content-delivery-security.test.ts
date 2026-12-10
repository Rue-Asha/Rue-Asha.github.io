/**
 * The Delivery and Security sub-pages of the homelab (S13, S14, S17), read from
 * the real content tree built into a temporary output root.
 *
 * These tests hold the shape the content contract fixes: the headings in order,
 * the flow diagram and its structure, and a "Numbers" list in which every value
 * names its date and method. Whether the facts are true is the reviewer's check
 * against the repos (design.md § Decisions), not something a test can pin.
 */

import { access, readFile } from "node:fs/promises";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { formatLeakFinding, scanText } from "../../src/leak-scan.ts";
import { REPO_ROOT, buildRealSite, readPage } from "./helpers.ts";

const DELIVERY = "/projects/homelab/delivery/";
const SECURITY = "/projects/homelab/security/";
const FLOW_SVG = "content/projects/homelab/delivery/delivery-flow.svg";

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

/** The items of the first list in a section, as plain text. */
function firstListItems(markup: string): string[] {
  const list = /<ul>([\s\S]*?)<\/ul>/.exec(markup)?.[1] ?? "";
  return [...list.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) =>
    stripTags(m[1] ?? ""),
  );
}

async function exists(target: string): Promise<boolean> {
  try {
    await access(target);
    return true;
  } catch {
    return false;
  }
}

describe("Delivery page explains the path to production", () => {
  it("Scenario: Delivery page carries its sections and flow diagram", async () => {
    const { outputRoot } = await buildRealSite();
    const html = await readPage(outputRoot, DELIVERY);

    expect(headings(html)).toEqual(
      expect.arrayContaining([
        "Two runners",
        "From pull request to deploy",
        "From release to running app",
        "CI test overhaul",
        "Numbers",
        "Known gaps",
      ]),
    );
    const order = [
      "Two runners",
      "From pull request to deploy",
      "From release to running app",
      "CI test overhaul",
      "Numbers",
      "Known gaps",
    ].map((title) => headings(html).indexOf(title));
    expect(order).toEqual([...order].sort((a, b) => a - b));

    const image = /<img\b[^>]*\bsrc="delivery-flow\.svg"[^>]*>/.exec(
      section(html, "From release to running app"),
    )?.[0];
    expect(image).toBeDefined();
    expect(/\balt="([^"]*)"/.exec(image ?? "")?.[1]?.trim()).toMatch(/\S/);
    expect(
      await exists(
        path.join(outputRoot, "projects/homelab/delivery/delivery-flow.svg"),
      ),
    ).toBe(true);
  });
});

/**
 * What a metric item still owes, or `undefined` when it is complete: a value, a
 * `measured <date>` and a `method:` with words after it, or the words `not
 * measured` or `pending` followed by a reason. "pending" alone is none of them.
 */
function metricProblem(item: string): string | undefined {
  const reason =
    /\b(?:not measured|pending)\b[\s:,;\u2014-]+\S+(?:\s+\S+){2,}/.test(item);
  if (reason) return undefined;
  if (/\bnot measured\b/.test(item)) return "not measured without a reason";

  const head = item.split(/\bmeasured \d/)[0] ?? "";
  const value = /\d/.test(head.replace(/\d{4}-\d{2}-\d{2}/g, ""));
  const date = /\bmeasured \d{4}-\d{2}-\d{2}\b/.test(item);
  const method = /\bmethod:\s*\S+(?:\s+\S+){2,}/.test(item);
  if (value && date && method) return undefined;
  return `needs ${[
    value ? "" : "a value",
    date ? "" : "a measured date",
    method ? "" : "a method",
  ]
    .filter(Boolean)
    .join(", ")}`;
}

describe("Metrics are measured once and dated", () => {
  it("accepts a complete item and rejects an item that owes a part", () => {
    const complete =
      "Runs: 84 runs since 2026-10-04 \u2014 measured 2026-12-09; method: every run from the GitHub API, median over green runs.";

    expect(metricProblem(complete)).toBeUndefined();
    expect(
      metricProblem(
        "Rollbacks: not measured, the logs are gone for most runs.",
      ),
    ).toBeUndefined();
    expect(metricProblem("Median after the overhaul: pending")).toBe(
      "needs a value, a measured date, a method",
    );
    expect(metricProblem("Rollbacks: not measured")).toBe(
      "not measured without a reason",
    );
    expect(metricProblem("Rollbacks: not measured.")).toBe(
      "not measured without a reason",
    );
    expect(metricProblem(complete.replace("measured 2026-12-09", ""))).toBe(
      "needs a measured date",
    );
    expect(metricProblem(complete.replace(/method:.*/, "method:"))).toBe(
      "needs a method",
    );
    expect(metricProblem(complete.replace("84 runs", "many runs"))).toBe(
      "needs a value",
    );
  });

  it("accepts pending with a reason, and pending without one still fails", () => {
    expect(
      metricProblem("Median after the overhaul: pending until 5 PRs exist"),
    ).toBeUndefined();
    expect(
      metricProblem(
        "Median after the overhaul: pending \u2014 fewer than 5 PRs",
      ),
    ).toBeUndefined();
    expect(metricProblem("Median after the overhaul: pending.")).toBe(
      "needs a value, a measured date, a method",
    );
    expect(metricProblem("Median after the overhaul: pending soon")).toBe(
      "needs a value, a measured date, a method",
    );
  });

  it("Scenario: Every metric names its date and method", async () => {
    const { outputRoot } = await buildRealSite();
    const items = firstListItems(
      section(await readPage(outputRoot, DELIVERY), "Numbers"),
    );

    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      expect(metricProblem(item), item).toBeUndefined();
    }

    const after = items.filter(
      (item) =>
        item.includes("Creative-Archive") &&
        item.includes("after the overhaul"),
    );
    expect(after).toHaveLength(1);
    const basedOn = /\b(\d+) PRs\b/.exec(after[0] ?? "")?.[1];
    expect(
      /\bpending\b/.test(after[0] ?? "") || Number(basedOn) >= 5,
      after[0],
    ).toBe(true);
  });
});

describe("Homelab pages read well and diagrams match the site", () => {
  it("Scenario: Delivery flow diagram carries the reference SVG's structure", async () => {
    const svg = await readFile(path.join(REPO_ROOT, FLOW_SVG), "utf8");

    const root = /<svg\b[^>]*>/.exec(svg)?.[0] ?? "";
    expect(root).toMatch(/\brole="img"/);
    const afterRoot = svg.slice(svg.indexOf(root) + root.length).trimStart();
    expect(afterRoot).toMatch(/^<title>[^<]*\S[^<]*<\/title>/);
    expect(svg).toContain("data:font/woff2");

    const urls = [...svg.matchAll(/https?:\/\/[^\s"')]+/g)].map((m) => m[0]);
    expect(urls.filter((url) => url !== "http://www.w3.org/2000/svg")).toEqual(
      [],
    );
    const references = [...svg.matchAll(/url\(([^)]*)\)/g)].map(
      (m) => m[1] ?? "",
    );
    expect(
      references.filter(
        (ref) => !/^(?:data:|#)/.test(ref.replace(/['"]/g, "")),
      ),
    ).toEqual([]);
  });

  it("the delivery page and its diagram carry no topology", async () => {
    const { outputRoot } = await buildRealSite();
    const page = await readPage(outputRoot, DELIVERY);
    const svg = await readFile(path.join(REPO_ROOT, FLOW_SVG), "utf8");

    const findings = [
      ...scanText(page, DELIVERY),
      ...scanText(svg, FLOW_SVG),
    ].map(formatLeakFinding);

    expect(findings).toEqual([]);
  });
});

describe("Security page explains the controls", () => {
  it("Scenario: Security page carries its sections", async () => {
    const { outputRoot } = await buildRealSite();
    const html = await readPage(outputRoot, SECURITY);

    const expected = [
      "Shared security baseline",
      "Rulesets",
      "Deploy runner egress",
      "Secrets",
      "Network access",
      "Agent hooks and gates",
    ];
    expect(headings(html)).toEqual(expect.arrayContaining(expected));
    const order = expected.map((title) => headings(html).indexOf(title));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(html).toContain('href="https://github.com/Rue-Asha/ci"');
  });

  it("the security page carries no topology", async () => {
    const { outputRoot } = await buildRealSite();

    const findings = scanText(
      await readPage(outputRoot, SECURITY),
      SECURITY,
    ).map(formatLeakFinding);

    expect(findings).toEqual([]);
  });
});
