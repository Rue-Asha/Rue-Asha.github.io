/**
 * The stylesheet's rules for the pieces this change adds (S3 to S7, S16, A4):
 * the section nav, the ADR cards, the Related list, prose and catalog tables,
 * the sub-page contents rail and diagram images.
 *
 * The stylesheet is read from disk as text, as in `tests/u5/stylesheet.test.ts`.
 * What a rule looks like on a page is judged from screenshots; what is checked
 * here is the contract a screenshot cannot hold still: which declarations the
 * rules carry and which values they are allowed to use.
 */

import { beforeAll, describe, expect, it } from "vitest";

import { readStylesheet, withoutComments } from "../u5/helpers.ts";

interface Rule {
  /** The selector list, each entry with its whitespace collapsed. */
  readonly selectors: readonly string[];
  readonly body: string;
}

/** Split a selector list on the commas that are not inside parentheses. */
function selectorList(text: string): string[] {
  const selectors: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of text) {
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (char === "," && depth === 0) {
      selectors.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  selectors.push(current);
  return selectors.map((s) => s.replace(/\s+/g, " ").trim());
}

/**
 * Every style rule, including those inside an `@media` block. The stylesheet has
 * no nesting, so a rule is a selector list followed by one brace pair, and the
 * at-rule's own brace is never part of a match.
 */
function allRules(css: string): Rule[] {
  return [...withoutComments(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((match) => ({
      selectors: selectorList(match[1] ?? ""),
      body: (match[2] ?? "").replace(/\s+/g, " ").trim(),
    }))
    .filter((rule) => !rule.selectors.some((s) => s.startsWith("@")));
}

/** The bodies of every rule whose selector list names `selector` exactly. */
function bodiesFor(rules: readonly Rule[], selector: string): string[] {
  return rules
    .filter((rule) => rule.selectors.includes(selector))
    .map((rule) => rule.body);
}

/** The value of `property` in a rule body, or `undefined`. */
function declared(body: string, property: string): string | undefined {
  for (const declaration of body.split(";")) {
    const colon = declaration.indexOf(":");
    if (colon === -1) continue;
    if (declaration.slice(0, colon).trim() === property) {
      return declaration.slice(colon + 1).trim();
    }
  }
  return undefined;
}

/**
 * The selectors that make up this change's UI, one pattern per piece. A rule
 * belongs to the piece when any selector in its list matches.
 */
const NEW_PIECES: readonly (readonly [string, RegExp])[] = [
  ["section nav", /\.secnav/],
  ["ADR cards", /\.adr-(?:card|list)/],
  ["Related list", /\.related/],
  ["table container", /\.table-scroll/],
  ["catalog", /\.catalog/],
  ["prose tables", /\.prose (?:table|th|td|thead|tbody|tr|\.num|\.center)\b/],
  [
    "sub-page contents rail",
    /\.project__body:has\(> \.toc\)|\.project__body > (?:\.toc|\.prose:first-child ~ \.toc)/,
  ],
  ["diagram images", /\.prose (?:figure|img|a:has|a:hover > img)/],
];

/** Hex, functional and the common named colours; `transparent`, `currentColor` and `var()` are not. */
const COLOUR_LITERAL =
  /#[0-9a-f]{3,8}\b|(?<![\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(|(?<![\w-])(?:white|black|red|green|blue|gray|grey|silver|teal|navy|maroon|olive|lime|aqua|fuchsia|purple|yellow|orange)(?![\w-])/i;

let rules: Rule[] = [];
let css = "";

beforeAll(async () => {
  css = await readStylesheet();
  rules = allRules(css);
});

describe("Section nav scrolls instead of wrapping", () => {
  it("Scenario: Section nav scrolls instead of wrapping", () => {
    const list = bodiesFor(rules, ".secnav__list");
    expect(list, ".secnav__list is not a rule").not.toHaveLength(0);

    const values = (property: string): (string | undefined)[] =>
      list.map((body) => declared(body, property)).filter(Boolean);
    expect(values("display")).toContain("flex");
    expect(values("flex-wrap")).toEqual(["nowrap"]);
    expect(values("overflow-x")).toEqual(["auto"]);
  });
});

describe("Table container, header and numeric cells are styled", () => {
  it("Scenario: Table container, header and numeric cells are styled", () => {
    const container = bodiesFor(rules, ".prose .table-scroll");
    expect(container, ".prose .table-scroll is not a rule").not.toHaveLength(0);
    expect(container.map((body) => declared(body, "overflow-x"))).toContain(
      "auto",
    );

    const header = bodiesFor(rules, ".prose th");
    const cell = bodiesFor(rules, ".prose td");
    expect(header, ".prose th is not a rule").not.toHaveLength(0);
    expect(cell, ".prose td is not a rule").not.toHaveLength(0);
    expect(header.join(" ")).not.toBe(cell.join(" "));

    expect(
      bodiesFor(rules, ".prose .num").map((body) =>
        declared(body, "text-align"),
      ),
    ).toContain("right");
  });
});

/**
 * The pixel check — `scrollWidth <= clientWidth` at 375 px with a table wider
 * than the viewport — has no browser tier here and stays the UI unit's measured
 * screenshot evidence. What a unit test can hold is the stylesheet half of it.
 */
describe("Wide table at 375 px scrolls inside its container", () => {
  it("Scenario: Wide table at 375 px scrolls inside its container", () => {
    // Every rule for the container, the width queries included: a phone
    // breakpoint that turned the scrolling off would be the fault itself.
    const container = bodiesFor(rules, ".prose .table-scroll");
    const overflow = container
      .map((body) => declared(body, "overflow-x"))
      .filter(Boolean);
    expect(overflow).toEqual(["auto"]);

    // Without inline-size containment the table's own width is the
    // container's minimum, the single-column track grows to it and the page
    // scrolls instead of the container.
    expect(container.map((body) => declared(body, "contain"))).toContain(
      "inline-size",
    );

    // The table fills its container at least, keeps its words whole rather
    // than the prose column's break-anywhere, and its columns of sentences keep
    // a minimum width, so on a phone it is wider than the container and scrolls.
    const table = bodiesFor(rules, ".prose table");
    expect(table.map((body) => declared(body, "width"))).toContain("100%");
    expect(table.map((body) => declared(body, "overflow-wrap"))).toContain(
      "normal",
    );
    const cellMinimum = rules
      .filter((rule) => rule.selectors.some((s) => s.startsWith(".prose td")))
      .map((rule) => declared(rule.body, "min-width"))
      .filter(Boolean);
    expect(cellMinimum, "no prose cell keeps a minimum width").not.toHaveLength(
      0,
    );
  });
});

describe("New rules use only existing tokens", () => {
  it("Scenario: New rules use only existing tokens", () => {
    const owned = (pattern: RegExp): Rule[] =>
      rules.filter((rule) => rule.selectors.some((s) => pattern.test(s)));

    // Present first: a piece with no rules would pass every check below.
    for (const [piece, pattern] of NEW_PIECES) {
      expect(owned(pattern), `no rule styles the ${piece}`).not.toHaveLength(0);
    }

    const newRules = rules.filter((rule) =>
      NEW_PIECES.some(([, pattern]) =>
        rule.selectors.some((s) => pattern.test(s)),
      ),
    );
    for (const rule of newRules) {
      const where = rule.selectors.join(", ");
      expect(rule.body, `${where} writes a colour literal`).not.toMatch(
        COLOUR_LITERAL,
      );
      const family = declared(rule.body, "font-family");
      if (family !== undefined) {
        expect(["var(--mono)", "var(--sans)", "inherit"]).toContain(family);
      }
    }

    // The one animation the site has stays the only one.
    expect(
      [...withoutComments(css).matchAll(/@keyframes\s+([\w-]+)/g)].map(
        (match) => match[1],
      ),
    ).toEqual(["pulse"]);

    // A transition on a new rule reuses a duration and an easing the rest of
    // the stylesheet already uses, so the new pieces move the way the old ones do.
    const timings = (rule: Rule): string[] => {
      const value = declared(rule.body, "transition");
      if (value === undefined) return [];
      return value.split(",").map((part) => part.trim());
    };
    const existing = rules.filter((rule) => !newRules.includes(rule));
    const durations = new Set<string>();
    const easings = new Set<string>();
    for (const part of existing.flatMap(timings)) {
      const [, duration, easing] = part.split(/\s+/);
      if (duration !== undefined) durations.add(duration);
      if (easing !== undefined) easings.add(easing);
    }
    expect(durations.size).toBeGreaterThan(0);

    for (const rule of newRules) {
      for (const part of timings(rule)) {
        const [, duration, easing] = part.split(/\s+/);
        expect(durations, `${part} uses a new duration`).toContain(duration);
        expect(easings, `${part} uses a new easing`).toContain(easing);
      }
    }
  });
});
