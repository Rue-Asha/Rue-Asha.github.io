/**
 * Prose tables (S7): the markup `MarkupRenderer` emits for a Markdown table.
 *
 * Real `markdown-it`, like the renderer's other suites. The styling these
 * classes receive is the stylesheet's and is covered there; what is checked here
 * is that the markup carries them and carries nothing the content-security
 * policy would block.
 */

import { beforeAll, describe, expect, it } from "vitest";

import {
  type MarkupRenderer,
  createMarkupRenderer,
} from "../../src/markup-renderer.ts";

let renderer: MarkupRenderer;

beforeAll(async () => {
  renderer = await createMarkupRenderer();
});

const ALIGNED_TABLE = [
  "| Tool | Runs | Note |",
  "| :--- | ---: | :---: |",
  "| Proxmox | 12 | host |",
  "| Ansible | 3 | push |",
].join("\n");

function tableMarkup(html: string): string {
  const start = html.indexOf("<table");
  const end = html.indexOf("</table>") + "</table>".length;
  return html.slice(start, end);
}

describe("Prose table is wrapped in a scroll container", () => {
  it("Scenario: Prose table is wrapped in a scroll container", async () => {
    const html = await renderer.render(
      ["| a | b |", "| - | - |", "| 1 | 2 |"].join("\n"),
    );

    expect(html).toMatch(
      /<div class="table-scroll"[^>]*>\s*<table>[\s\S]*<\/table>\s*<\/div>/,
    );
  });

  it("Scenario: Prose table scroll container is keyboard-reachable and named", async () => {
    const html = await renderer.render(
      ["| a | b |", "| - | - |", "| 1 | 2 |"].join("\n"),
    );

    expect(html).toContain(
      '<div class="table-scroll" role="region" aria-label="Table" tabindex="0">',
    );
  });

  it("names the region after the nearest heading above the table", async () => {
    const html = await renderer.render(
      [
        "## Runs",
        "",
        "### Last `week` & *more*",
        "",
        "| a |",
        "| - |",
        "| 1 |",
        "",
        "## Plans",
        "",
        "| b |",
        "| - |",
        "| 2 |",
        "",
        "Closing text and a later heading.",
        "",
        "## After",
      ].join("\n"),
    );

    expect(
      [
        ...html.matchAll(/<div class="table-scroll"[^>]*aria-label="([^"]*)"/g),
      ].map((m) => m[1]),
    ).toEqual(["Last week &amp; more", "Plans"]);
  });

  it("escapes a heading's quotes in the name and ignores a heading below the table", async () => {
    const html = await renderer.render(
      ['## Say "hi" <now>', "", "| a |", "| - |", "| 1 |", "", "## Below"].join(
        "\n",
      ),
    );

    expect(html).toContain('aria-label="Say &quot;hi&quot; &lt;now&gt;"');
    expect(html).not.toContain('aria-label="Below"');
  });

  it("wraps each table in its own container", async () => {
    const html = await renderer.render(
      [
        "| a |",
        "| - |",
        "| 1 |",
        "",
        "Between the two.",
        "",
        "| b |",
        "| - |",
        "| 2 |",
      ].join("\n"),
    );

    expect(html.match(/<div class="table-scroll"[^>]*>/g)).toHaveLength(2);
    expect(html.match(/<\/table>\s*<\/div>/g)).toHaveLength(2);
    expect(html).toContain("<p>Between the two.</p>");
  });
});

describe("Numeric columns right-align without inline styles", () => {
  it("Scenario: Numeric columns right-align without inline styles", async () => {
    const table = tableMarkup(await renderer.render(ALIGNED_TABLE));

    expect(table).toContain('<th class="num">Runs</th>');
    expect(table.match(/<td class="num">/g)).toHaveLength(2);
    expect(table).toContain('<th class="center">Note</th>');
    expect(table.match(/<td class="center">/g)).toHaveLength(2);
    expect(table).not.toContain("style");
  });

  it("leaves unaligned and left-aligned columns without a class", async () => {
    const table = tableMarkup(
      await renderer.render(
        ["| a | b |", "| - | :- |", "| 1 | 2 |"].join("\n"),
      ),
    );

    expect(table).toContain("<th>a</th>");
    expect(table).toContain("<th>b</th>");
    expect(table).toContain("<td>1</td>");
    expect(table).toContain("<td>2</td>");
    expect(table).not.toContain("style");
    expect(table).not.toContain("class=");
  });

  it("keeps escaped cell content inside an aligned cell", async () => {
    const table = tableMarkup(
      await renderer.render(
        ["| n |", "| -: |", "| <b>1</b> & `x` |"].join("\n"),
      ),
    );

    expect(table).toContain(
      '<td class="num">&lt;b&gt;1&lt;/b&gt; &amp; <code>x</code></td>',
    );
  });
});
