/**
 * The repo's declared harness (S22): the `## Harness` section of AGENTS.md, the
 * proof scripts in `package.json`, the formatter's ignore list and the preview
 * server behind `npm run preview`.
 */

import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { connect, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { getFileInfo } from "prettier";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { previewPort, startPreview } from "../../src/preview-server.ts";

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);

async function readRepoFile(relativePath: string): Promise<string> {
  return readFile(path.join(REPO_ROOT, relativePath), "utf8");
}

function harnessLines(markdown: string): string[] {
  const lines = markdown.split("\n");
  const start = lines.indexOf("## Harness");
  if (start === -1) return [];
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line.startsWith("## "));
  return (end === -1 ? rest : rest.slice(0, end))
    .map((line) => line.replace(/^- /, "").replaceAll("`", "").trim())
    .filter((line) => line !== "");
}

async function packageScripts(): Promise<Record<string, string>> {
  const manifest = JSON.parse(await readRepoFile("package.json")) as {
    scripts: Record<string, string>;
  };
  return manifest.scripts;
}

describe("the declared harness", () => {
  it("Scenario: Harness section names the five keys", async () => {
    const lines = harnessLines(await readRepoFile("AGENTS.md"));

    expect(lines).toEqual(
      expect.arrayContaining([
        "proof: npm run proof",
        "proof-full: npm run proof:full",
        "run: npm run build && npm run preview → http://localhost:4173",
        "ship: pr",
        "release: none",
      ]),
    );
  });

  it("Scenario: Proof scripts chain check, tests and the CI checks", async () => {
    const scripts = await packageScripts();

    expect(scripts["proof"]).toBe("npm run check && npm test");
    expect(scripts["proof:full"]).toBe(
      "npm run proof && npm run typecheck && npm run lint && npm run format:check",
    );
  });

  it("Scenario: Unit suite prints every passed test name", async () => {
    const test = (await packageScripts())["test"] ?? "";

    expect(test.startsWith("vitest run")).toBe(true);
    expect(test).toContain("--coverage");
    expect(test).toContain("--reporter=verbose");
  });

  it("Scenario: Planning and graph files are outside the formatter", async () => {
    const ignorePath = path.join(REPO_ROOT, ".prettierignore");
    const paths = [
      "openspec/changes/homelab-showcase/tasks.md",
      "graphify-out/graph.json",
      "tests/u6/fixtures/nested-site/index.md",
    ];

    for (const relativePath of paths) {
      const info = await getFileInfo(path.join(REPO_ROOT, relativePath), {
        ignorePath,
      });
      expect(info.ignored, relativePath).toBe(true);
    }
  });
});

const PAGES: Readonly<Record<string, string>> = {
  "index.html": "<h1>Home</h1>",
  "projects/index.html": "<h1>Projects</h1>",
  "writing/tailscale-subnet-router/vpn.svg":
    '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
  "404.html": "<h1>Not found</h1>",
};

async function freePort(): Promise<number> {
  const probe = createServer();
  await new Promise<void>((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise<void>((resolve) => probe.close(() => resolve()));
  return port;
}

/** The status line the server answers a raw `GET <target>` with; `no response` when it stays silent. */
function rawStatusLine(port: number, target: string): Promise<string> {
  return new Promise((resolve) => {
    const socket = connect(port, "127.0.0.1", () => {
      socket.write(
        `GET ${target} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n`,
      );
    });
    let received = "";
    const timer = setTimeout(() => {
      socket.destroy();
    }, 1500);
    socket.on("data", (chunk: Buffer) => {
      received += chunk.toString("latin1");
    });
    socket.on("close", () => {
      clearTimeout(timer);
      resolve(received.split("\r\n")[0] || "no response");
    });
  });
}

describe("the preview server", () => {
  let base: string;
  let server: Server | undefined;

  beforeEach(async () => {
    base = await mkdtemp(path.join(tmpdir(), "u6-preview-"));
    for (const [file, content] of Object.entries(PAGES)) {
      const target = path.join(base, "dist", file);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, content, "utf8");
    }
    await writeFile(path.join(base, "secret.txt"), "outside the tree", "utf8");
  });

  afterEach(async () => {
    const running = server;
    server = undefined;
    if (running) {
      await new Promise<void>((resolve) => running.close(() => resolve()));
    }
    await rm(base, { recursive: true, force: true });
  });

  async function serve(): Promise<string> {
    server = await startPreview(path.join(base, "dist"), { PORT: "0" });
    const { port } = server.address() as AddressInfo;
    return `http://127.0.0.1:${String(port)}`;
  }

  it("Scenario: Preview serves a built page", async () => {
    const origin = await serve();

    const response = await fetch(`${origin}/projects/`);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^text\/html/);
    expect(await response.text()).toBe(PAGES["projects/index.html"]);
  });

  it("Scenario: Preview redirects a directory path to its trailing slash", async () => {
    const origin = await serve();

    const bare = await fetch(`${origin}/projects`, { redirect: "manual" });
    const query = await fetch(`${origin}/projects?tab=a`, {
      redirect: "manual",
    });

    expect(bare.status).toBe(301);
    expect(bare.headers.get("location")).toBe("/projects/");
    expect(query.status).toBe(301);
    expect(query.headers.get("location")).toBe("/projects/?tab=a");
  });

  it("serves a file path without redirecting", async () => {
    const origin = await serve();

    const response = await fetch(
      `${origin}/writing/tailscale-subnet-router/vpn.svg`,
      { redirect: "manual" },
    );

    expect(response.status).toBe(200);
  });

  it("Scenario: Preview serves co-located assets with their type", async () => {
    const origin = await serve();

    const response = await fetch(
      `${origin}/writing/tailscale-subnet-router/vpn.svg`,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/svg+xml");
  });

  it("Scenario: Preview answers a missing path with the 404 page", async () => {
    const origin = await serve();

    const response = await fetch(`${origin}/no-such-page/`);

    expect(response.status).toBe(404);
    expect(await response.text()).toBe(PAGES["404.html"]);
  });

  it("Scenario: Preview listens on localhost at PORT", async () => {
    const port = await freePort();

    expect(previewPort({ PORT: "4711" })).toBe(4711);
    expect(previewPort({})).toBe(4173);

    server = await startPreview(path.join(base, "dist"), {
      PORT: String(port),
    });

    expect(server.address()).toEqual({
      address: "127.0.0.1",
      family: "IPv4",
      port,
    });
  });

  it("does not serve files outside the output tree", async () => {
    const origin = await serve();

    const response = await fetch(`${origin}/..%2fsecret.txt`);

    expect(response.status).toBe(404);
    expect(await response.text()).not.toContain("outside the tree");
  });

  it("Scenario: Preview answers an unparseable request target with 400 and keeps serving", async () => {
    const origin = await serve();
    const { port } = new URL(origin);

    // fetch rewrites these targets, so they go out as raw request lines.
    const statuses = await Promise.all(
      ["//[", "//", "http://[", "//%zz"].map((target) =>
        rawStatusLine(Number(port), target),
      ),
    );

    expect(statuses).toEqual(Array<string>(4).fill("HTTP/1.1 400 Bad Request"));
    const after = await fetch(`${origin}/projects/`);
    expect(after.status).toBe(200);
  });
});
