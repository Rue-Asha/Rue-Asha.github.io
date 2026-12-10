/**
 * LeakScan — find topology in the snapshot and in the built site (S9).
 *
 * The public site must never carry an address, a vmid, a MAC, an internal
 * hostname, a tailnet name or a port. The scan looks at values, not at known
 * keys, so a field added to the snapshot later is covered without touching this
 * file, and it reads the text of a built tree, not the sources that produced it.
 * A finding names the file, the pattern and the matched text; nothing here
 * decides what to do about one.
 */

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import { SNAPSHOT_PATH } from "./homelab-snapshot.ts";

export interface LeakPattern {
  readonly name: string;
  readonly regex: RegExp;
}

/**
 * The address pattern takes an optional prefix length, so a documented range is
 * one match and the allowlist can name it as written (`192.168.10.0/24`).
 * The hostname pattern skips a token that is seven or more hex digits and
 * nothing else, which is a commit SHA (the catalog prints one). A hostname
 * spelled only in hex digits (`decade01`) therefore goes unflagged, and a SHA
 * directly followed by a hyphen (`b1c2e07-based`) is flagged again.
 */
export const LEAK_PATTERNS: readonly LeakPattern[] = [
  { name: "ipv4", regex: /\b(?:\d{1,3}\.){3}\d{1,3}(?:\/\d{1,2})?\b/gi },
  { name: "mac", regex: /\b[0-9a-f]{2}(?:[:-][0-9a-f]{2}){5}\b/gi },
  { name: "vmid", regex: /\b(?:[a-z]+_)*(?:vm_?id|ct_?id)\b\D{0,6}\d{2,6}/gi },
  {
    name: "hostname-01",
    regex: /\b(?![0-9a-f]{7,}(?![a-z0-9-]))[a-z](?:[a-z0-9-]*[a-z-])?0\d\b/gi,
  },
  { name: "home-arpa", regex: /[a-z0-9-]+\.home\.arpa\b/gi },
  { name: "ts-net", regex: /[a-z0-9-]+\.ts\.net\b/gi },
  {
    name: "host-port",
    regex: /\b(?:localhost|[a-z0-9-]+(?:\.[a-z0-9-]+)+):\d{2,5}\b/gi,
  },
  { name: "port", regex: /\bports?[\s:="'()[\]]+\d{2,5}\b/gi },
];

export interface LeakFinding {
  /** The output path below the tree root, or the snapshot's own path. */
  readonly file: string;
  /** A pattern name from {@link LEAK_PATTERNS}, or `number` for a snapshot number. */
  readonly pattern: string;
  readonly match: string;
  /** `line N` in a text; the JSON path in a snapshot. */
  readonly location: string;
}

/** A hit that is documented and therefore not a finding. */
export interface LeakAllowance {
  readonly file: string;
  readonly match: string;
  readonly reason: string;
}

const TAILSCALE_POST = "writing/tailscale-subnet-router";

/** The Tailscale post's example ranges, on that post's own files only (Gate 1, A1). */
export const ALLOWED_LEAKS: readonly LeakAllowance[] = [
  `${TAILSCALE_POST}/index.html`,
  `${TAILSCALE_POST}/vpn.svg`,
].flatMap((file) =>
  ["192.168.10.0/24", "100.64.0.0/10"].map((match) => ({
    file,
    match,
    reason: "Documented example range of the Tailscale subnet router post.",
  })),
);

interface PatternMatch {
  readonly pattern: string;
  readonly match: string;
  readonly index: number;
}

function matchPatterns(text: string): PatternMatch[] {
  return LEAK_PATTERNS.flatMap(({ name, regex }) =>
    [...text.matchAll(regex)].map((m) => ({
      pattern: name,
      match: m[0],
      index: m.index,
    })),
  ).sort((a, b) => a.index - b.index);
}

/** Embedded fonts and images are payloads, not prose. The pattern stops at whitespace, so replacing one never moves a line number. */
const DATA_URI = /\bdata:[^\s"'()<>]+/gi;

interface LocatedMatch {
  readonly pattern: string;
  readonly match: string;
  readonly line: number;
}

function locatedMatches(text: string): LocatedMatch[] {
  const stripped = text.replace(DATA_URI, "data:");
  return matchPatterns(stripped).map(({ pattern, match, index }) => ({
    pattern,
    match,
    line: stripped.slice(0, index).split("\n").length,
  }));
}

function toFinding(
  { pattern, match, line }: LocatedMatch,
  file: string,
): LeakFinding {
  return { file, pattern, match, location: `line ${String(line)}` };
}

/** Scan one text, reading past `data:` payloads. */
export function scanText(text: string, file: string): LeakFinding[] {
  return locatedMatches(text).map((hit) => toFinding(hit, file));
}

/** Tags that sit inside a word's neighbourhood: a highlighter or a link splits text with them, a reader sees none. */
const INLINE_TAG =
  /<\/?(?:a|abbr|b|cite|code|del|em|i|ins|kbd|mark|q|s|samp|small|span|strong|sub|sup|u|var)\b[^>]*>/gi;

/** Any other tag or comment; text on its two sides is two cells, items or paragraphs. */
const ANY_TAG = /<!--[\s\S]*?-->|<[^>]*>/g;

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decodeEntities(text: string): string {
  return text.replace(
    /&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi,
    (entity, decimal?: string, hex?: string, name?: string) => {
      const code =
        decimal !== undefined
          ? Number.parseInt(decimal, 10)
          : hex !== undefined
            ? Number.parseInt(hex, 16)
            : undefined;
      if (code !== undefined) {
        return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
      }
      return NAMED_ENTITIES[(name ?? "").toLowerCase()] ?? entity;
    },
  );
}

/** What a tag leaves behind: its line breaks, so a line number still counts the source file's lines, and a space unless it is inline. */
function tagResidue(tag: string, inline: boolean): string {
  return (inline ? "" : " ") + "\n".repeat(tag.split("\n").length - 1);
}

/** The text a reader sees on an HTML page: tags removed, entities decoded, one source line per line, runs of blanks folded. */
export function htmlText(html: string): string {
  return decodeEntities(
    html
      .replace(INLINE_TAG, (tag) => tagResidue(tag, true))
      .replace(ANY_TAG, (tag) => tagResidue(tag, false))
      .replace(/[ \t]{2,}/g, " "),
  );
}

/**
 * Scan an HTML page twice: its markup, which carries the attributes a reader
 * never sees as text (`href`, `alt`, `title`), and its text, which a highlighter
 * has split into `<span>`s a pattern cannot bridge. A hit both views show is one
 * finding.
 */
export function scanHtml(html: string, file: string): LeakFinding[] {
  const seen = new Set<string>();
  return [...locatedMatches(html), ...locatedMatches(htmlText(html))]
    .filter(({ pattern, match, line }) => {
      const key = `${pattern}\0${match}\0${String(line)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.line - b.line)
    .map((hit) => toFinding(hit, file));
}

/** Scan every string value of a parsed snapshot, and flag every number. */
export function scanSnapshot(
  snapshot: unknown,
  file: string = SNAPSHOT_PATH,
): LeakFinding[] {
  const findings: LeakFinding[] = [];

  function visit(value: unknown, at: string): void {
    const location = at === "" ? "(root)" : at;
    if (typeof value === "string") {
      for (const { pattern, match } of matchPatterns(value)) {
        findings.push({ file, pattern, match, location });
      }
    } else if (typeof value === "number") {
      findings.push({
        file,
        pattern: "number",
        match: String(value),
        location,
      });
    } else if (Array.isArray(value)) {
      value.forEach((item: unknown, i) => {
        visit(item, `${at}[${String(i)}]`);
      });
    } else if (typeof value === "object" && value !== null) {
      for (const [key, item] of Object.entries(value)) {
        visit(item, at === "" ? key : `${at}.${key}`);
      }
    }
  }

  visit(snapshot, "");
  return findings;
}

const SCANNED_EXTENSIONS = new Set([".html", ".xml", ".svg"]);

async function scannedFiles(root: string, dir = ""): Promise<string[]> {
  const entries = await readdir(path.join(root, dir), { withFileTypes: true });
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const files: string[] = [];
  for (const entry of entries) {
    const relative = dir === "" ? entry.name : `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      files.push(...(await scannedFiles(root, relative)));
    } else if (SCANNED_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      files.push(relative);
    }
  }
  return files;
}

/** Scan the HTML, XML and SVG files of a built tree, an HTML page by its markup and its text; documented hits are left out. */
export async function scanOutputTree(root: string): Promise<LeakFinding[]> {
  const findings: LeakFinding[] = [];
  for (const file of await scannedFiles(root)) {
    const text = await readFile(path.join(root, file), "utf8");
    const found =
      path.extname(file).toLowerCase() === ".html"
        ? scanHtml(text, file)
        : scanText(text, file);
    for (const finding of found) {
      const allowed = ALLOWED_LEAKS.some(
        (a) => a.file === finding.file && a.match === finding.match,
      );
      if (!allowed) findings.push(finding);
    }
  }
  return findings;
}

/** One finding as a single line, in the shape of a field error. */
export function formatLeakFinding(finding: LeakFinding): string {
  return `${finding.file} [${finding.location}] ${finding.pattern}: ${finding.match}`;
}
