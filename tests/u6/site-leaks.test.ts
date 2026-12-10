/**
 * The built real site against the leak scan (S9).
 *
 * The fixtures in `leak-scan.test.ts` prove the scanner finds a leak; this
 * proves the site we publish has none. It builds the real content tree into a
 * temporary output root, so it does not depend on an earlier `npm run check`,
 * and the only hits it lets through are the Tailscale post's documented example
 * ranges on that post's own files (Gate 1, A1).
 */

import { describe, expect, it } from "vitest";

import { formatLeakFinding, scanOutputTree } from "../../src/leak-scan.ts";
import { buildRealSite } from "./helpers.ts";

describe("No topology leaks into the built site", () => {
  it("Scenario: Built site has no topology", async () => {
    const { outputRoot } = await buildRealSite();

    const findings = (await scanOutputTree(outputRoot)).map(formatLeakFinding);

    expect(findings).toEqual([]);
  });
});
