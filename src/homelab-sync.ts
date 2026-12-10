/**
 * HomelabSync — build `data/homelab.json` from the public Homelab repo (S8).
 *
 * The guests are the keys of `lxc_hosts` and `vm_hosts` in the repo's host
 * catalogue; the curated {@link GUESTS} map gives each one its display name,
 * category, purpose and, for apps, the repo and the pin variable the version is
 * read from. The guest keys are hostnames and never reach the snapshot, which
 * is what keeps the leak scan (S9) green by construction rather than by luck. A
 * guest the map does not know fails the sync instead of producing a row nobody
 * curated.
 *
 * The source is a local checkout (`git show <sha>:<file>`) or the public GitHub
 * API; everything is read at one resolved commit SHA, so the rows and the SHA
 * recorded beside them cannot come from two different commits. The snapshot is
 * written to a temp file and renamed, so any failure leaves the old one alone.
 */

import { execFile } from "node:child_process";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs, promisify } from "node:util";

import { load as loadYaml } from "js-yaml";

import { SNAPSHOT_PATH } from "./homelab-snapshot.ts";
import { todayIso } from "./site-builder.ts";
import type {
  HomelabCategory,
  HomelabService,
  HomelabSnapshot,
} from "./types.ts";

const execFileAsync = promisify(execFile);

export const HOMELAB_REPO = "Rue-Asha/Homelab-Managment";
export const HOMELAB_URL = `https://github.com/${HOMELAB_REPO}`;

const HOSTS_FILE = "terraform/environments/homelab/hosts.auto.tfvars";

function hostVarsFile(guest: string): string {
  return `ansible/inventory/host_vars/${guest}/vars.yml`;
}

/** What the curated map knows about one guest. */
export interface GuestEntry {
  readonly name: string;
  readonly category: HomelabCategory;
  /** One line, English, no host names, addresses or ports. */
  readonly purpose: string;
  /** Apps only. */
  readonly repo?: string;
  /** Apps only: the host-vars variable holding the pinned release. */
  readonly pinVariable?: string;
}

/** Keyed by the guest's key in the host catalogue. */
export const GUESTS: Readonly<Record<string, GuestEntry>> = {
  "life-manager01": {
    name: "Life Manager",
    category: "app",
    purpose: "Weekly-sprint planning with one backlog and a Today view.",
    repo: "https://github.com/Rue-Asha/Life-Manager",
    pinVariable: "life_manager_version",
  },
  "rues-arcade01": {
    name: "Rues Arcade",
    category: "app",
    purpose: "Party games for one shared device, passed around the table.",
    repo: "https://github.com/Rue-Asha/Rues-Arcade",
    pinVariable: "rues_arcade_version",
  },
  "rues-cooking-hub01": {
    name: "Rues Cooking Hub",
    category: "app",
    purpose: "Recipe archive with a weekly meal plan and a shopping list.",
    repo: "https://github.com/Rue-Asha/Rues-Cooking-Hub",
    pinVariable: "rues_cooking_hub_version",
  },
  "creative-archive01": {
    name: "Creative Archive",
    category: "app",
    purpose: "Private archive for music, anime and manga, books and fashion.",
    repo: "https://github.com/Rue-Asha/Creative-Archive",
    pinVariable: "creative_archive_version",
  },
  "notes-archive01": {
    name: "Notes Archive",
    category: "app",
    purpose:
      "Private notes with folders, tags, full-text search and a block editor.",
    repo: "https://github.com/Rue-Asha/Notes-Archive",
    pinVariable: "notes_archive_version",
  },
  pihole01: {
    name: "Pi-hole",
    category: "network",
    purpose: "DNS filtering and name resolution for the home network.",
  },
  tailscale01: {
    name: "Tailscale subnet router",
    category: "network",
    purpose:
      "Private access to the homelab from outside the LAN, and HTTPS names for the apps.",
  },
  runner01: {
    name: "Deploy runner",
    category: "delivery",
    purpose:
      "Self-hosted runner that plans, applies and deploys on merge to main, behind an egress firewall.",
  },
  check01: {
    name: "Check runner",
    category: "delivery",
    purpose:
      "Shared self-hosted runner for pull-request checks, one instance per repository, holding no credentials.",
  },
};

const CATEGORY_ORDER: readonly HomelabCategory[] = [
  "app",
  "network",
  "delivery",
];

/** A sync failure with a message meant for the terminal. */
export class SyncError extends Error {}

/** One Homelab commit, readable file by file. */
export interface HomelabSource {
  /** The full SHA the ref resolved to; every read is at this commit. */
  readonly sha: string;
  /** The file's text, or `undefined` when the commit has no such file. */
  read(file: string): Promise<string | undefined>;
}

function reasonOf(cause: unknown): string {
  const stderr = (cause as { stderr?: unknown }).stderr;
  if (typeof stderr === "string" && stderr.trim() !== "") {
    return stderr.trim().split("\n")[0] ?? "";
  }
  return cause instanceof Error ? cause.message : String(cause);
}

async function git(repo: string, args: readonly string[]): Promise<string> {
  try {
    const { stdout } = await execFileAsync("git", ["-C", repo, ...args], {
      maxBuffer: 8 * 1024 * 1024,
    });
    return stdout;
  } catch (cause) {
    throw new SyncError(
      `Homelab is unreachable: git ${args.join(" ")} in ${repo} failed: ${reasonOf(cause)}`,
    );
  }
}

/** Read Homelab from a local checkout at `ref`, as `git show` sees it. */
export async function openCheckout(
  repo: string,
  ref: string,
): Promise<HomelabSource> {
  const sha = (
    await git(repo, ["rev-parse", "--verify", `${ref}^{commit}`])
  ).trim();
  return {
    sha,
    async read(file) {
      const listed = await git(repo, [
        "ls-tree",
        "--name-only",
        sha,
        "--",
        file,
      ]);
      if (listed.trim() === "") return undefined;
      return git(repo, ["show", `${sha}:${file}`]);
    },
  };
}

const GITHUB_API = `https://api.github.com/repos/${HOMELAB_REPO}`;

/** Read Homelab through the public GitHub API, unauthenticated, at `ref`. */
export async function openGithub(
  ref: string,
  fetchImpl: typeof fetch,
): Promise<HomelabSource> {
  async function get(url: string): Promise<Response> {
    try {
      return await fetchImpl(url, {
        headers: {
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
        },
      });
    } catch (cause) {
      throw new SyncError(
        `Homelab is unreachable: GET ${url} failed: ${reasonOf(cause)}`,
      );
    }
  }

  function unexpected(url: string, response: Response): SyncError {
    return new SyncError(
      `Homelab is unreachable: GET ${url} answered ${String(response.status)}.`,
    );
  }

  const commitUrl = `${GITHUB_API}/commits/${encodeURI(ref)}`;
  const commit = await get(commitUrl);
  if (!commit.ok) throw unexpected(commitUrl, commit);
  const { sha } = (await commit.json()) as { sha?: unknown };
  if (typeof sha !== "string") {
    throw new SyncError(`GET ${commitUrl} answered without a commit sha.`);
  }

  return {
    sha,
    async read(file) {
      const url = `${GITHUB_API}/contents/${file}?ref=${sha}`;
      const response = await get(url);
      if (response.status === 404) return undefined;
      if (!response.ok) throw unexpected(url, response);
      const { type, encoding, content } = (await response.json()) as {
        type?: unknown;
        encoding?: unknown;
        content?: unknown;
      };
      if (
        type !== "file" ||
        encoding !== "base64" ||
        typeof content !== "string"
      ) {
        throw new SyncError(`GET ${url} did not answer with a base64 file.`);
      }
      return Buffer.from(content, "base64").toString("utf8");
    },
  };
}

interface Token {
  readonly kind: "string" | "ident" | "punct";
  readonly text: string;
}

/** Whitespace and comments are skipped by the first alternatives; the last one swallows what no rule wants. */
const TOKEN =
  /\s+|#[^\n]*|\/\/[^\n]*|\/\*[\s\S]*?\*\/|"((?:[^"\\\n]|\\.)*)"|([A-Za-z_][\w-]*)|([{}[\]()=])|[\s\S]/g;

function isPunct(token: Token | undefined, text: string): boolean {
  return token?.kind === "punct" && token.text === text;
}

function tokenize(tfvars: string): Token[] {
  const tokens: Token[] = [];
  for (const match of tfvars.matchAll(TOKEN)) {
    if (match[1] !== undefined) tokens.push({ kind: "string", text: match[1] });
    else if (match[2] !== undefined)
      tokens.push({ kind: "ident", text: match[2] });
    else if (match[3] !== undefined)
      tokens.push({ kind: "punct", text: match[3] });
  }
  return tokens;
}

/** The keys of one top-level map of a tokenized `.tfvars`, in file order; `undefined` when the file has no such map. */
function mapKeys(tokens: Token[], map: string): string[] | undefined {
  const start = tokens.findIndex(
    (token, i) =>
      token.kind === "ident" &&
      token.text === map &&
      isPunct(tokens[i + 1], "=") &&
      isPunct(tokens[i + 2], "{"),
  );
  if (start === -1) return undefined;

  const keys: string[] = [];
  let depth = 1;
  for (let i = start + 3; depth > 0; i += 1) {
    const token = tokens[i];
    if (token === undefined) {
      throw new SyncError(`${HOSTS_FILE}: ${map} is never closed.`);
    }
    if (token.kind === "punct") {
      if ("{[(".includes(token.text)) depth += 1;
      else if ("}])".includes(token.text)) depth -= 1;
    } else if (
      depth === 1 &&
      isPunct(tokens[i + 1], "=") &&
      isPunct(tokens[i + 2], "{")
    ) {
      keys.push(token.text);
    }
  }
  return keys;
}

/** Every guest of a `.tfvars` text: the `lxc_hosts` keys, then any `vm_hosts` keys, each with the map it sits in. */
function guestKeys(tfvars: string): Array<[string, string]> {
  const tokens = tokenize(tfvars);
  const lxc = mapKeys(tokens, "lxc_hosts");
  if (lxc === undefined) {
    throw new SyncError(`${HOSTS_FILE} has no lxc_hosts map.`);
  }
  const vm = mapKeys(tokens, "vm_hosts") ?? [];
  return [
    ...lxc.map((key): [string, string] => [key, "lxc_hosts"]),
    ...vm.map((key): [string, string] => [key, "vm_hosts"]),
  ];
}

async function pinnedVersion(
  source: HomelabSource,
  guest: string,
  pinVariable: string,
): Promise<string | undefined> {
  const file = hostVarsFile(guest);
  const text = await source.read(file);
  if (text === undefined) return undefined;
  let vars: unknown;
  try {
    vars = loadYaml(text);
  } catch (cause) {
    throw new SyncError(`${file} is not valid YAML: ${reasonOf(cause)}`);
  }
  const value = (vars as Record<string, unknown> | null)?.[pinVariable];
  return typeof value === "string" && value.trim() !== ""
    ? value.trim()
    : undefined;
}

/** Read the host catalogue and the pins at the source's commit and assemble the snapshot. */
export async function readHomelabSnapshot(
  source: HomelabSource,
  syncedAt: string,
): Promise<HomelabSnapshot> {
  if (!/^[0-9a-f]{40}$/.test(source.sha)) {
    throw new SyncError(`"${source.sha}" is not a full commit SHA.`);
  }
  const tfvars = await source.read(HOSTS_FILE);
  if (tfvars === undefined) {
    throw new SyncError(`${HOSTS_FILE} does not exist at ${source.sha}.`);
  }

  const known: Array<[string, GuestEntry]> = [];
  const unknown: string[] = [];
  for (const [key, map] of guestKeys(tfvars)) {
    const entry = Object.hasOwn(GUESTS, key) ? GUESTS[key] : undefined;
    if (entry === undefined)
      unknown.push(map === "lxc_hosts" ? key : `${key} (${map})`);
    else known.push([key, entry]);
  }
  if (unknown.length > 0) {
    throw new SyncError(
      `Guest ${unknown.join(", ")} is in the host catalogue but not in the curated map; add it to GUESTS in src/homelab-sync.ts.`,
    );
  }
  if (known.length === 0) {
    throw new SyncError(`${HOSTS_FILE} lists no guests.`);
  }

  const services: HomelabService[] = [];
  const unpinned: string[] = [];
  for (const [key, entry] of known) {
    if (entry.category !== "app" || !entry.repo || !entry.pinVariable) {
      services.push({
        name: entry.name,
        category: entry.category,
        purpose: entry.purpose,
      });
      continue;
    }
    const version = await pinnedVersion(source, key, entry.pinVariable);
    if (version === undefined) {
      unpinned.push(`${key} (${entry.pinVariable})`);
      continue;
    }
    services.push({
      name: entry.name,
      category: entry.category,
      purpose: entry.purpose,
      repo: entry.repo,
      version,
    });
  }
  if (unpinned.length > 0) {
    throw new SyncError(
      `App guest has no value for its version pin: ${unpinned.join(", ")}.`,
    );
  }

  services.sort(
    (a, b) =>
      CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category) ||
      (a.name < b.name ? -1 : a.name > b.name ? 1 : 0),
  );
  return {
    source: { repo: HOMELAB_REPO, url: HOMELAB_URL, sha: source.sha },
    syncedAt,
    services,
  };
}

/** Write via a temp file in the same directory and rename, so a failed write leaves `file` alone. */
async function writeSnapshotFile(
  file: string,
  snapshot: HomelabSnapshot,
): Promise<void> {
  const temp = `${file}.${String(process.pid)}.tmp`;
  try {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(temp, `${JSON.stringify(snapshot, null, 2)}\n`);
    await rename(temp, file);
  } catch (cause) {
    await rm(temp, { force: true });
    throw new SyncError(`Cannot write ${file}: ${reasonOf(cause)}`);
  }
}

const USAGE =
  "Usage: npm run sync:homelab -- [--repo <path>] [--ref <ref>] [--out <file>]";

export interface SyncCliDeps {
  readonly env: Readonly<Record<string, string | undefined>>;
  /** The default `--out` lives below it, as `data/homelab.json`. */
  readonly repoRoot: string;
  /** Used for the GitHub source; the global `fetch` when absent. */
  readonly fetch?: typeof fetch;
  /** `YYYY-MM-DD`; today in Berlin when absent. */
  readonly today?: string;
  readonly log: (line: string) => void;
  readonly error: (line: string) => void;
}

/** `npm run sync:homelab`: returns the process exit code. */
export async function runSyncCli(
  argv: readonly string[],
  deps: SyncCliDeps,
): Promise<number> {
  try {
    let values: { repo?: string; ref?: string; out?: string };
    try {
      ({ values } = parseArgs({
        args: [...argv],
        options: {
          repo: { type: "string" },
          ref: { type: "string" },
          out: { type: "string" },
        },
      }));
    } catch (cause) {
      throw new SyncError(`${reasonOf(cause)}\n${USAGE}`);
    }

    const repo = values.repo ?? deps.env["HOMELAB_REPO"];
    const source = repo
      ? await openCheckout(repo, values.ref ?? "origin/main")
      : await openGithub(values.ref ?? "main", deps.fetch ?? fetch);
    const snapshot = await readHomelabSnapshot(
      source,
      deps.today ?? todayIso(),
    );
    const out = path.resolve(
      values.out ?? path.join(deps.repoRoot, SNAPSHOT_PATH),
    );
    await writeSnapshotFile(out, snapshot);
    deps.log(
      `Wrote ${out} (${String(snapshot.services.length)} guests, ${snapshot.source.repo}@${snapshot.source.sha.slice(0, 7)}, synced ${snapshot.syncedAt}).`,
    );
    return 0;
  } catch (cause) {
    deps.error(
      cause instanceof SyncError
        ? `sync:homelab failed: ${cause.message}`
        : String(
            cause instanceof Error ? (cause.stack ?? cause.message) : cause,
          ),
    );
    return 1;
  }
}
