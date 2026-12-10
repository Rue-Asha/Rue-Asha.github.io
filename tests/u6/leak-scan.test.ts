/**
 * The topology leak scan (S9): what it flags in a snapshot and in a built tree.
 *
 * The built-tree cases read committed fixture trees laid out like `dist/`, so
 * the scan's file selection, data-URI handling and allowlist are tested without
 * a build. The scans of the committed snapshot and of the real built site live
 * with the content that produces them.
 */

import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

import { GUESTS, HOMELAB_REPO, HOMELAB_URL } from "../../src/homelab-sync.ts";
import {
  ALLOWED_LEAKS,
  formatLeakFinding,
  scanHtml,
  scanOutputTree,
  scanSnapshot,
  scanText,
} from "../../src/leak-scan.ts";
import { buildFixture, fixture } from "./helpers.ts";

describe("Leak scan flags each topology pattern", () => {
  it("Scenario: Leak scan flags each topology pattern", async () => {
    const findings = await scanOutputTree(fixture("leak-patterns"));

    expect(
      findings.map(({ file, pattern, match }) => [file, pattern, match]),
    ).toEqual([
      ["page.html", "ipv4", "192.168.0.17"],
      ["page.html", "mac", "aa:bb:cc:dd:ee:ff"],
      ["page.html", "vmid", "vmid 104"],
      ["page.html", "hostname-01", "runner01"],
      ["page.html", "home-arpa", "pihole.home.arpa"],
      ["page.html", "ts-net", "tail1234.ts.net"],
      ["page.html", "host-port", "example.lan:8080"],
      ["page.html", "port", "port 4173"],
    ]);
  });

  it("names the line a finding is on", () => {
    const findings = scanText("fine\nfine\nat 192.168.0.17 here\n", "p.html");

    expect(findings).toEqual([
      {
        file: "p.html",
        pattern: "ipv4",
        match: "192.168.0.17",
        location: "line 3",
      },
    ]);
  });

  it("reports an address range as one finding, with its prefix length", () => {
    const findings = scanText("<code>192.168.10.0/24</code>", "p.html");

    expect(findings.map((f) => f.match)).toEqual(["192.168.10.0/24"]);
  });

  it("formats a finding with the file, where, the pattern and the match", () => {
    const [finding] = scanText("a\nrunner01", "writing/x/index.html");

    expect(finding && formatLeakFinding(finding)).toBe(
      "writing/x/index.html [line 2] hostname-01: runner01",
    );
  });
});

describe("Leak scan reads the text of a built page", () => {
  it("Scenario: Leak scan reads the text of a built page", async () => {
    const { outputRoot } = await buildFixture("leak-code-fence");

    const findings = await scanOutputTree(outputRoot);

    expect(
      findings.map(({ file, pattern, match }) => [file, pattern, match]),
    ).toEqual([
      ["writing/fenced/index.html", "vmid", "vmid: 104"],
      ["writing/fenced/index.html", "vmid", "vmid = 104"],
    ]);
  });

  it("finds a value that sits across inline tags, entities and block boundaries", () => {
    const html = [
      "<p>host <code>runner</code><code>01</code></p>",
      "<p>addr 192.168&#46;0.17</p>",
      "<table><tr><th>Port</th><td>4173</td></tr></table>",
    ].join("\n");

    const findings = scanHtml(html, "p.html");

    expect(
      findings.map(({ pattern, match, location }) => [
        pattern,
        match,
        location,
      ]),
    ).toEqual([
      ["hostname-01", "runner01", "line 1"],
      ["ipv4", "192.168.0.17", "line 2"],
      ["port", "Port 4173", "line 3"],
    ]);
  });

  it("reports a hit once when the markup and the text both show it, and still reads attributes", () => {
    const html = '<a href="https://x.ts.net/">link</a> <p>y.ts.net</p>';

    const findings = scanHtml(html, "p.html");

    expect(findings.map((f) => [f.match, f.location])).toEqual([
      ["x.ts.net", "line 1"],
      ["y.ts.net", "line 1"],
    ]);
  });

  it("keeps the line of the source file when tags span lines", () => {
    const html = '<p\n  class="a">\n<span>vmid</span>: 104</p>';

    const [finding] = scanHtml(html, "p.html");

    expect(finding).toMatchObject({ match: "vmid: 104", location: "line 3" });
  });
});

describe("Leak scan ignores versions, dates and fonts", () => {
  it("Scenario: Leak scan ignores versions, dates and fonts", async () => {
    const findings = await scanOutputTree(fixture("leak-clean"));

    expect(findings.map(formatLeakFinding)).toEqual([]);
  });

  it("reads past data: payloads but not past text beside them", () => {
    const findings = scanText(
      'src="data:font/woff2;base64,AAAA/runner01/BBBB" and runner01',
      "p.html",
    );

    expect(findings.map((f) => f.match)).toEqual(["runner01"]);
  });
});

describe("Leak scan flags other spellings of vmid, hostname and port", () => {
  it("Scenario: Leak scan flags other spellings of vmid, hostname and port", () => {
    const text = [
      "vm_id = 104",
      'vmid = "104"',
      '{"vmid": "104"}',
      "ctid: 105",
      "k3s01",
      "pve2-01",
      "port: 8080",
      "port = 8080",
      '{"port": 8080}',
    ].join("\n");

    const findings = scanText(text, "p.html");

    expect(findings.map(({ pattern, match }) => [pattern, match])).toEqual([
      ["vmid", "vm_id = 104"],
      ["vmid", 'vmid = "104'],
      ["vmid", 'vmid": "104'],
      ["vmid", "ctid: 105"],
      ["hostname-01", "k3s01"],
      ["hostname-01", "pve2-01"],
      ["port", "port: 8080"],
      ["port", "port = 8080"],
      ["port", 'port": 8080'],
    ]);
  });

  it("leaves digits that merely follow a word like these alone", () => {
    const text = [
      "ISO8601, RFC2606 and m2m100.",
      "Support 100 users at Portfolio 2026.",
      "A port of call 2026.",
      "The vmid scheme has no 2 digits left.",
    ].join("\n");

    expect(scanText(text, "p.html")).toEqual([]);
  });
});

/** Deterministic hex strings (mulberry32), so the same ones are scanned on every run. */
function seededHex(seed: number, count: number, length: number): string[] {
  let state = seed;
  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Array.from({ length: count }, () =>
    Array.from({ length }, () =>
      "0123456789abcdef".charAt(Math.floor(next() * 16)),
    ).join(""),
  );
}

const hostnameFindings = (text: string): string[] =>
  scanText(text, "p.html")
    .filter((finding) => finding.pattern === "hostname-01")
    .map((finding) => finding.match);

describe("Leak scan does not flag commit SHAs", () => {
  it("Scenario: Leak scan does not flag commit SHAs", () => {
    const full = "a000000000000000000000000000000000000e01";
    const html = [
      `<a href="https://github.com/Rue-Asha/Homelab-Managment/commit/${full}">Rue-Asha/Homelab-Managment@b1c2e07</a>`,
      "<p>Pinned at B1C2E07, short and upper case.</p>",
    ].join("\n");

    expect(scanHtml(html, "catalog/index.html")).toEqual([]);
    expect(hostnameFindings("b1c2e07")).toEqual([]);
    expect(hostnameFindings(full)).toEqual([]);
    expect(
      scanSnapshot({ source: { sha: full } }).map(formatLeakFinding),
    ).toEqual([]);

    for (const length of [7, 40]) {
      const shas = seededHex(20261210, 2000, length);
      // Without the guard these are the ones that read as a hostname: a letter
      // first, then `0` and a digit last. The generator has to produce some.
      expect(
        shas.filter((sha) => /^[a-f].*0\d$/.test(sha)).length,
      ).toBeGreaterThan(20);

      const hits = shas.filter((sha) => hostnameFindings(sha).length > 0);

      expect(hits, `${String(length)} characters`).toEqual([]);
    }

    for (const host of ["runner01", "k3s01", "pve2-01", "pihole01", "a01"]) {
      expect(hostnameFindings(host), host).toEqual([host]);
    }
    for (const host of ["runner01", "k3s01", "pve2-01", "pihole01"]) {
      expect(hostnameFindings(`${host} was at b1c2e07`), host).toEqual([host]);
      expect(hostnameFindings(`${host}@${full}`), host).toEqual([host]);
      expect(
        hostnameFindings(`Rue-Asha/Homelab-Managment@b1c2e07 ${host}`),
        host,
      ).toEqual([host]);
    }

    // A hostname whose first label happens to be hex is still a hostname; only
    // a hex run that stands alone as a token is a SHA.
    for (const host of [
      "deadbeef-01",
      "defaced-01",
      "c0ffee00-01",
      "decade-01",
    ]) {
      expect(hostnameFindings(host), host).toEqual([host]);
    }
    expect(hostnameFindings("abcdef0-pve01")).toEqual(["abcdef0-pve01"]);
  });
});

describe("Leak scan covers snapshot values it doesn't know", () => {
  it("Scenario: Leak scan covers snapshot values it doesn't know", async () => {
    const snapshot: unknown = JSON.parse(
      await readFile(`${fixture("leak-snapshot")}/homelab.json`, "utf8"),
    );

    const findings = scanSnapshot(snapshot);

    expect(
      findings.map(({ file, location, pattern, match }) => [
        file,
        location,
        pattern,
        match,
      ]),
    ).toEqual([
      ["data/homelab.json", "notes", "ipv4", "192.168.0.5"],
      ["data/homelab.json", "id", "number", "104"],
      [
        "data/homelab.json",
        "services[0].aliases[1]",
        "home-arpa",
        "pihole.home.arpa",
      ],
    ]);
  });

  it("flags a number wherever it sits, and nothing for booleans, null or plain strings", () => {
    expect(scanSnapshot({ a: [1, { b: 2.5 }], ok: true, none: null })).toEqual([
      expect.objectContaining({ location: "a[0]", match: "1" }),
      expect.objectContaining({ location: "a[1].b", match: "2.5" }),
    ]);
    expect(scanSnapshot({ name: "Pi-hole", syncedAt: "2026-12-09" })).toEqual(
      [],
    );
  });

  it("finds nothing in what the curated map can produce", () => {
    const snapshot = {
      source: {
        repo: HOMELAB_REPO,
        url: HOMELAB_URL,
        sha: "0123456789abcdef0123456789abcdef01234567",
      },
      syncedAt: "2026-12-09",
      services: Object.values(GUESTS).map(
        ({ name, category, purpose, repo }) => ({
          name,
          category,
          purpose,
          ...(repo ? { repo, version: "v10.20.30" } : {}),
        }),
      ),
    };

    expect(scanSnapshot(snapshot).map(formatLeakFinding)).toEqual([]);
  });
});

describe("Tailscale post examples are allowed only on that post", () => {
  it("Scenario: Tailscale post examples are allowed only on that post", async () => {
    const findings = await scanOutputTree(fixture("leak-tailscale"));

    expect(findings.map(({ file, match }) => [file, match])).toEqual([
      ["other/index.html", "192.168.10.0"],
    ]);
  });

  it("does not allow the example range on another post", async () => {
    const findings = await scanOutputTree(fixture("leak-tailscale-other-post"));

    expect(findings.map(({ file, match }) => [file, match])).toEqual([
      ["writing/other-post/index.html", "192.168.10.0/24"],
    ]);
  });

  it("does not allow any other address on the Tailscale post", async () => {
    const findings = await scanOutputTree(fixture("leak-tailscale-other-ip"));

    expect(findings.map(({ file, match }) => [file, match])).toEqual([
      ["writing/tailscale-subnet-router/index.html", "192.168.10.5"],
    ]);
  });

  it("allows exactly the two ranges on the post's page and diagram, each with a reason", () => {
    expect(
      ALLOWED_LEAKS.map(({ file, match }) => `${file} ${match}`).sort(),
    ).toEqual([
      "writing/tailscale-subnet-router/index.html 100.64.0.0/10",
      "writing/tailscale-subnet-router/index.html 192.168.10.0/24",
      "writing/tailscale-subnet-router/vpn.svg 100.64.0.0/10",
      "writing/tailscale-subnet-router/vpn.svg 192.168.10.0/24",
    ]);
    for (const { reason } of ALLOWED_LEAKS) {
      expect(reason).not.toBe("");
    }
  });
});

describe("Leak scan reads HTML, XML and SVG files, at any depth", () => {
  it("skips other file types and reports paths relative to the tree root", async () => {
    const findings = await scanOutputTree(fixture("leak-filetypes"));

    expect(findings.map(({ file, pattern }) => [file, pattern])).toEqual([
      ["deep/er/page.html", "vmid"],
      ["diagram.svg", "mac"],
      ["sitemap.xml", "ipv4"],
    ]);
  });
});
