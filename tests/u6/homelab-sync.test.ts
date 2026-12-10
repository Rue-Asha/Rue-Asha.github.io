/**
 * `npm run sync:homelab` (S8): the snapshot the sync writes from a Homelab checkout.
 *
 * The source is a throwaway git repository built from a committed fixture tree
 * in a temp directory, with an `origin/main` ref, so the sync reads exactly what
 * it reads from the real checkout: `git show <ref>:<file>`. Nothing here touches
 * the network or the real `data/homelab.json`; every `fetch` is a stub.
 */

import { execFile, execFileSync } from "node:child_process";
import {
  cp,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

import { afterAll, describe, expect, it, vi } from "vitest";

import { GUESTS, runSyncCli } from "../../src/homelab-sync.ts";
import { todayIso } from "../../src/site-builder.ts";
import type { HomelabSnapshot } from "../../src/types.ts";
import { REPO_ROOT, fixture } from "./helpers.ts";

const run = promisify(execFile);

const GIT_ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_SYSTEM: "/dev/null",
  GIT_AUTHOR_NAME: "Fixture",
  GIT_AUTHOR_EMAIL: "fixture@example.invalid",
  GIT_COMMITTER_NAME: "Fixture",
  GIT_COMMITTER_EMAIL: "fixture@example.invalid",
};

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, {
    cwd,
    env: GIT_ENV,
    encoding: "utf8",
  }).trim();
}

const temporaryDirectories: string[] = [];

afterAll(async () => {
  await Promise.all(
    temporaryDirectories.map((dir) =>
      rm(dir, { recursive: true, force: true }),
    ),
  );
});

async function temporaryDirectory(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "u6-sync-"));
  temporaryDirectories.push(dir);
  return dir;
}

/** A git repository holding the fixture tree, `main` and `origin/main` on one commit. */
async function checkout(fixtureName: string): Promise<string> {
  const repo = path.join(await temporaryDirectory(), "homelab");
  await cp(fixture(fixtureName), repo, { recursive: true });
  git(repo, "init", "-q", "-b", "main");
  git(repo, "add", ".");
  git(repo, "commit", "-q", "-m", "fixture");
  git(repo, "update-ref", "refs/remotes/origin/main", "HEAD");
  return repo;
}

const THREE_GUEST_VARS = "ansible/inventory/host_vars/life-manager01/vars.yml";

interface Outcome {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
  readonly fetchCalls: number;
}

async function sync(
  argv: readonly string[],
  deps: {
    readonly env?: Record<string, string>;
    readonly repoRoot?: string;
    readonly today?: string;
    readonly fetch?: typeof fetch;
  } = {},
): Promise<Outcome> {
  const stdout: string[] = [];
  const stderr: string[] = [];
  let fetchCalls = 0;
  const code = await runSyncCli(argv, {
    env: deps.env ?? {},
    repoRoot: deps.repoRoot ?? REPO_ROOT,
    today: deps.today,
    fetch:
      deps.fetch ??
      (() => {
        fetchCalls += 1;
        return Promise.reject(
          new Error("a local sync must not use the network"),
        );
      }),
    log: (line) => stdout.push(line),
    error: (line) => stderr.push(line),
  });
  return {
    code,
    stdout: stdout.join("\n"),
    stderr: stderr.join("\n"),
    fetchCalls,
  };
}

async function readSnapshot(file: string): Promise<HomelabSnapshot> {
  return JSON.parse(await readFile(file, "utf8")) as HomelabSnapshot;
}

describe("Sync writes the snapshot from a local checkout ref", () => {
  it("Scenario: Sync writes the snapshot from a local checkout ref", async () => {
    const repo = await checkout("sync-three");
    const out = path.join(await temporaryDirectory(), "homelab.json");

    const before = todayIso();
    const outcome = await sync(["--repo", repo, "--ref", "main", "--out", out]);
    const after = todayIso();

    expect(outcome.code).toBe(0);
    expect(outcome.fetchCalls).toBe(0);
    const snapshot = await readSnapshot(out);
    expect(snapshot.source.sha).toBe(git(repo, "rev-parse", "main"));
    expect(snapshot.source.sha).toMatch(/^[0-9a-f]{40}$/);
    expect([before, after]).toContain(snapshot.syncedAt);
    expect(snapshot.services.map((s) => [s.name, s.category])).toEqual([
      ["Life Manager", "app"],
      ["Pi-hole", "network"],
      ["Deploy runner", "delivery"],
    ]);
    for (const service of snapshot.services) {
      expect(service.purpose).toMatch(/^\S[^\n]*$/);
    }
    const [app, network, delivery] = snapshot.services;
    expect(app).toMatchObject({
      repo: "https://github.com/Rue-Asha/Life-Manager",
      version: "v1.2.3",
    });
    for (const row of [network, delivery]) {
      expect(row).not.toHaveProperty("repo");
      expect(row).not.toHaveProperty("version");
    }
  });

  it("records the public source and writes prettier-stable JSON", async () => {
    const repo = await checkout("sync-three");
    const out = path.join(await temporaryDirectory(), "homelab.json");

    await sync(["--repo", repo, "--out", out], { today: "2026-12-09" });

    const text = await readFile(out, "utf8");
    const snapshot = JSON.parse(text) as HomelabSnapshot;
    expect(snapshot.source).toMatchObject({
      repo: "Rue-Asha/Homelab-Managment",
      url: "https://github.com/Rue-Asha/Homelab-Managment",
    });
    expect(snapshot.syncedAt).toBe("2026-12-09");
    expect(text).toBe(`${JSON.stringify(snapshot, null, 2)}\n`);
  });

  it("keeps guest keys, addresses and sizes out of the snapshot", async () => {
    const repo = await checkout("sync-three");
    const out = path.join(await temporaryDirectory(), "homelab.json");

    await sync(["--repo", repo, "--out", out]);

    const text = await readFile(out, "utf8");
    for (const key of Object.keys(GUESTS)) {
      expect(text).not.toContain(key);
    }
    expect(text).not.toContain("192.0.2");
  });

  it("covers all nine guests of the real host catalogue, sorted app, network, delivery, then name", async () => {
    const repo = await checkout("sync-nine");
    const out = path.join(await temporaryDirectory(), "homelab.json");

    const outcome = await sync(["--repo", repo, "--out", out]);

    expect(outcome.code).toBe(0);
    const { services } = await readSnapshot(out);
    expect(services.map((s) => `${s.category}:${s.name}`)).toEqual([
      "app:Creative Archive",
      "app:Life Manager",
      "app:Notes Archive",
      "app:Rues Arcade",
      "app:Rues Cooking Hub",
      "network:Pi-hole",
      "network:Tailscale subnet router",
      "delivery:Check runner",
      "delivery:Deploy runner",
    ]);
    expect(
      services.filter((s) => s.category === "app").map((s) => s.version),
    ).toEqual(["v0.3.0", "v0.11.0", "v0.4.0", "v0.7.4", "v0.4.0"]);
  });

  it("curates every guest of the host catalogue the sync knows about", () => {
    expect(Object.keys(GUESTS).sort()).toEqual([
      "check01",
      "creative-archive01",
      "life-manager01",
      "notes-archive01",
      "pihole01",
      "rues-arcade01",
      "rues-cooking-hub01",
      "runner01",
      "tailscale01",
    ]);
    for (const entry of Object.values(GUESTS)) {
      expect(entry.purpose).toMatch(/^[A-Z][^\n]*\.$/);
      expect(entry.repo !== undefined).toBe(entry.category === "app");
      expect(entry.pinVariable !== undefined).toBe(entry.category === "app");
    }
  });
});

describe("Sync defaults to origin/main of the local checkout", () => {
  it("Scenario: Sync defaults to origin/main of the local checkout", async () => {
    const repo = await checkout("sync-three");
    const originSha = git(repo, "rev-parse", "origin/main");
    await writeFile(
      path.join(repo, THREE_GUEST_VARS),
      "---\nlife_manager_version: v8.8.8\n",
    );
    git(repo, "commit", "-q", "-am", "local main moved on");
    const mainSha = git(repo, "rev-parse", "main");
    git(repo, "checkout", "-q", "-b", "work");
    await writeFile(
      path.join(repo, THREE_GUEST_VARS),
      "---\nlife_manager_version: v9.9.9\n",
    );
    git(repo, "commit", "-q", "-am", "work in progress");
    const headSha = git(repo, "rev-parse", "HEAD");
    expect(new Set([originSha, mainSha, headSha]).size).toBe(3);
    const out = path.join(await temporaryDirectory(), "homelab.json");

    const outcome = await sync(["--repo", repo, "--out", out]);

    expect(outcome.code).toBe(0);
    const snapshot = await readSnapshot(out);
    expect(snapshot.source.sha).toBe(originSha);
    expect(snapshot.services[0]?.version).toBe("v1.2.3");
  });

  it("Scenario: Sync writes to the --out file, else to data/homelab.json", async () => {
    const repo = await checkout("sync-three");
    const repoRoot = await temporaryDirectory();
    const out = path.join(await temporaryDirectory(), "elsewhere.json");

    const named = await sync(["--repo", repo, "--out", out], { repoRoot });

    expect(named.code).toBe(0);
    expect((await readSnapshot(out)).source.sha).toBe(
      git(repo, "rev-parse", "origin/main"),
    );
    expect(await readdir(repoRoot)).toEqual([]);

    const defaulted = await sync(["--repo", repo], { repoRoot });

    expect(defaulted.code).toBe(0);
    expect(
      (await readSnapshot(path.join(repoRoot, "data", "homelab.json"))).source
        .sha,
    ).toBe(git(repo, "rev-parse", "origin/main"));
  });

  it("Scenario: Sync dates the snapshot with the Berlin day", async () => {
    const repo = await checkout("sync-three");
    const out = path.join(await temporaryDirectory(), "homelab.json");

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-09T23:30:00Z"));
    let outcome: Outcome;
    try {
      outcome = await sync(["--repo", repo, "--out", out]);
    } finally {
      vi.useRealTimers();
    }

    expect(outcome.code).toBe(0);
    expect((await readSnapshot(out)).syncedAt).toBe("2026-12-10");
  });

  it("takes the checkout from HOMELAB_REPO and writes data/homelab.json below the repo root when no flag is given", async () => {
    const repo = await checkout("sync-three");
    const repoRoot = await temporaryDirectory();

    const outcome = await sync([], {
      env: { HOMELAB_REPO: repo },
      repoRoot,
    });

    expect(outcome.code).toBe(0);
    const snapshot = await readSnapshot(
      path.join(repoRoot, "data", "homelab.json"),
    );
    expect(snapshot.source.sha).toBe(git(repo, "rev-parse", "origin/main"));
    expect(outcome.stdout).toContain("data/homelab.json");
  });
});

describe("Unknown guest fails the sync", () => {
  it("Scenario: Unknown guest fails the sync", async () => {
    const repo = await checkout("sync-unknown-guest");
    const dir = await temporaryDirectory();
    const out = path.join(dir, "homelab.json");
    await writeFile(out, '{"previous":"snapshot"}\n');

    const outcome = await sync(["--repo", repo, "--out", out]);

    expect(outcome.code).not.toBe(0);
    expect(outcome.stderr).toContain("mystery01");
    expect(await readFile(out, "utf8")).toBe('{"previous":"snapshot"}\n');
    expect(await readdir(dir)).toEqual(["homelab.json"]);
  });
});

describe("Unknown guest in vm_hosts fails the sync", () => {
  it("Scenario: Unknown guest in vm_hosts fails the sync", async () => {
    const repo = await checkout("sync-vm-guest");
    const dir = await temporaryDirectory();
    const out = path.join(dir, "homelab.json");
    await writeFile(out, '{"previous":"snapshot"}\n');

    const outcome = await sync(["--repo", repo, "--out", out]);

    expect(outcome.code).not.toBe(0);
    expect(outcome.stderr).toContain("arcade02");
    expect(outcome.stderr).toContain("vm_hosts");
    expect(outcome.stderr).not.toContain("retropie01");
    expect(await readFile(out, "utf8")).toBe('{"previous":"snapshot"}\n');
  });
});

describe("App without a version pin fails the sync", () => {
  it("Scenario: App without a version pin fails the sync", async () => {
    const repo = await checkout("sync-missing-pin");
    const dir = await temporaryDirectory();
    const out = path.join(dir, "homelab.json");
    await writeFile(out, '{"previous":"snapshot"}\n');

    const outcome = await sync(["--repo", repo, "--out", out]);

    expect(outcome.code).not.toBe(0);
    expect(outcome.stderr).toContain("life-manager01");
    expect(outcome.stderr).toContain("life_manager_version");
    expect(await readFile(out, "utf8")).toBe('{"previous":"snapshot"}\n');
    expect(await readdir(dir)).toEqual(["homelab.json"]);
  });

  it("fails the same way when the guest has no host vars file at all", async () => {
    const repo = await checkout("sync-missing-hostvars");
    const out = path.join(await temporaryDirectory(), "homelab.json");

    const outcome = await sync(["--repo", repo, "--out", out]);

    expect(outcome.code).not.toBe(0);
    expect(outcome.stderr).toContain("life-manager01");
    expect(outcome.stderr).toContain("life_manager_version");
    await expect(readFile(out)).rejects.toThrow();
  });
});

describe("Unreachable Homelab fails the sync", () => {
  it("Scenario: Unreachable Homelab fails the sync", async () => {
    const dir = await temporaryDirectory();
    const out = path.join(dir, "homelab.json");
    await writeFile(out, '{"previous":"snapshot"}\n');
    const missing = path.join(dir, "no-such-checkout");

    const outcome = await sync(["--repo", missing, "--out", out]);

    expect(outcome.code).not.toBe(0);
    expect(outcome.stderr).toContain(missing);
    expect(await readFile(out, "utf8")).toBe('{"previous":"snapshot"}\n');
    expect(outcome.fetchCalls).toBe(0);
  });

  it("fails when the ref does not exist in the checkout", async () => {
    const repo = await checkout("sync-three");
    const out = path.join(await temporaryDirectory(), "homelab.json");

    const outcome = await sync([
      "--repo",
      repo,
      "--ref",
      "no-such-ref",
      "--out",
      out,
    ]);

    expect(outcome.code).not.toBe(0);
    expect(outcome.stderr).toContain("no-such-ref");
    await expect(readFile(out)).rejects.toThrow();
  });

  it("fails on a flag it does not know", async () => {
    const outcome = await sync(["--nope"]);

    expect(outcome.code).not.toBe(0);
    expect(outcome.stderr).toContain("--nope");
  });
});

const API = "https://api.github.com/repos/Rue-Asha/Homelab-Managment";
const API_SHA = "0123456789abcdef0123456789abcdef01234567";

interface Call {
  readonly url: string;
  readonly headers: Headers;
}

/** Answers the two GitHub endpoints the sync reads, from a fixture tree, and records every call. */
function githubStub(fixtureName: string): {
  readonly calls: Call[];
  readonly fetch: typeof fetch;
} {
  const calls: Call[] = [];
  const answer = (status: number, body: unknown): Response =>
    new Response(JSON.stringify(body), { status });
  const stub: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, headers: new Headers(init?.headers) });
    if (url === `${API}/commits/main` || url === `${API}/commits/release`) {
      return answer(200, { sha: API_SHA });
    }
    const file = url.match(
      new RegExp(`^${API}/contents/([^?]+)\\?ref=${API_SHA}$`),
    )?.[1];
    if (file === undefined) return answer(404, { message: "Not Found" });
    const text = await readFile(
      path.join(fixture(fixtureName), file),
      "utf8",
    ).catch(() => undefined);
    if (text === undefined) return answer(404, { message: "Not Found" });
    return answer(200, {
      type: "file",
      encoding: "base64",
      content: Buffer.from(text).toString("base64").replace(/.{60}/g, "$&\n"),
    });
  };
  return { calls, fetch: stub };
}

describe("Sync reads Homelab through the GitHub API", () => {
  it("Scenario: Sync reads Homelab through the GitHub API", async () => {
    const github = githubStub("sync-three");
    const out = path.join(await temporaryDirectory(), "homelab.json");

    const outcome = await sync(["--out", out], { fetch: github.fetch });

    expect(outcome.code).toBe(0);
    const snapshot = await readSnapshot(out);
    expect(snapshot.source.sha).toBe(API_SHA);
    expect(snapshot.services).toMatchObject([
      { name: "Life Manager", version: "v1.2.3" },
      { name: "Pi-hole" },
      { name: "Deploy runner" },
    ]);
    expect(github.calls[0]?.url).toBe(`${API}/commits/main`);
    expect(github.calls.length).toBeGreaterThan(2);
  });

  it("reads every file at the resolved SHA, unauthenticated, from the public API only", async () => {
    const github = githubStub("sync-three");
    const out = path.join(await temporaryDirectory(), "homelab.json");

    await sync(["--out", out], { fetch: github.fetch });

    for (const call of github.calls) {
      expect(call.url.startsWith(`${API}/`)).toBe(true);
      expect(call.headers.has("authorization")).toBe(false);
    }
    const contents = github.calls.filter((c) => c.url.includes("/contents/"));
    expect(contents.map((c) => c.url)).toEqual([
      `${API}/contents/terraform/environments/homelab/hosts.auto.tfvars?ref=${API_SHA}`,
      `${API}/contents/ansible/inventory/host_vars/life-manager01/vars.yml?ref=${API_SHA}`,
    ]);
  });

  it("uses --ref as the GitHub ref", async () => {
    const github = githubStub("sync-three");
    const out = path.join(await temporaryDirectory(), "homelab.json");

    const outcome = await sync(["--ref", "release", "--out", out], {
      fetch: github.fetch,
    });

    expect(outcome.code).toBe(0);
    expect(github.calls[0]?.url).toBe(`${API}/commits/release`);
  });

  it("fails as unreachable when the fetch rejects, leaving the snapshot alone", async () => {
    const dir = await temporaryDirectory();
    const out = path.join(dir, "homelab.json");
    await writeFile(out, '{"previous":"snapshot"}\n');

    const outcome = await sync(["--out", out], {
      fetch: () => Promise.reject(new TypeError("fetch failed")),
    });

    expect(outcome.code).not.toBe(0);
    expect(outcome.stderr).toContain("fetch failed");
    expect(await readFile(out, "utf8")).toBe('{"previous":"snapshot"}\n');
    expect(await readdir(dir)).toEqual(["homelab.json"]);
  });

  it("fails when GitHub answers with an error status", async () => {
    const out = path.join(await temporaryDirectory(), "homelab.json");

    const outcome = await sync(["--out", out], {
      fetch: () =>
        Promise.resolve(new Response("rate limited", { status: 403 })),
    });

    expect(outcome.code).not.toBe(0);
    expect(outcome.stderr).toContain("403");
    await expect(readFile(out)).rejects.toThrow();
  });

  it("fails naming a ref GitHub does not know", async () => {
    const github = githubStub("sync-three");
    const out = path.join(await temporaryDirectory(), "homelab.json");

    const outcome = await sync(["--ref", "no-such-ref", "--out", out], {
      fetch: github.fetch,
    });

    expect(outcome.code).not.toBe(0);
    expect(outcome.stderr).toContain("no-such-ref");
  });

  it("reports a missing pin the same way as from a checkout", async () => {
    const github = githubStub("sync-missing-hostvars");
    const out = path.join(await temporaryDirectory(), "homelab.json");

    const outcome = await sync(["--out", out], { fetch: github.fetch });

    expect(outcome.code).not.toBe(0);
    expect(outcome.stderr).toContain("life-manager01");
    expect(outcome.stderr).toContain("life_manager_version");
  });
});

describe("The sync script", () => {
  it("is wired as npm run sync:homelab", async () => {
    const pkg = JSON.parse(
      await readFile(path.join(REPO_ROOT, "package.json"), "utf8"),
    ) as { scripts: Record<string, string> };

    expect(pkg.scripts["sync:homelab"]).toBe(
      "node --import tsx scripts/sync-homelab.ts",
    );
  });

  it("exits non-zero with the reason on stderr and writes nothing when the checkout is missing", async () => {
    const dir = await temporaryDirectory();
    const out = path.join(dir, "homelab.json");

    const failure = await run(
      process.execPath,
      [
        "--import",
        "tsx",
        "scripts/sync-homelab.ts",
        "--repo",
        path.join(dir, "no-such-checkout"),
        "--out",
        out,
      ],
      { cwd: REPO_ROOT },
    ).then(
      () => undefined,
      (error: { code: number; stderr: string }) => error,
    );

    expect(failure?.code).toBe(1);
    expect(failure?.stderr).toContain("no-such-checkout");
    expect(await readdir(dir)).toEqual([]);
  });

  it("writes the snapshot when run against a local checkout", async () => {
    const repo = await checkout("sync-three");
    const out = path.join(await temporaryDirectory(), "homelab.json");

    await run(
      process.execPath,
      [
        "--import",
        "tsx",
        "scripts/sync-homelab.ts",
        "--repo",
        repo,
        "--out",
        out,
      ],
      { cwd: REPO_ROOT },
    );

    const snapshot = await readSnapshot(out);
    expect(snapshot.source.sha).toBe(git(repo, "rev-parse", "origin/main"));
    expect(snapshot.services).toHaveLength(3);
  });
});
