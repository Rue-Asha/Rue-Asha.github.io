/**
 * A static server over the built `dist/`, for looking at the site on localhost
 * before it ships. It mirrors what GitHub Pages does with the output: a
 * directory path serves its `index.html` (and without its trailing slash
 * redirects to the slash form, so the page's relative assets resolve), and any
 * miss answers with the site's own `404.html` and status 404.
 */

import { readFile, stat } from "node:fs/promises";
import { createServer, type Server, type ServerResponse } from "node:http";
import path from "node:path";

export const PREVIEW_HOST = "127.0.0.1";
export const DEFAULT_PREVIEW_PORT = 4173;

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

interface Served {
  readonly body: Buffer | string;
  readonly type: string;
  readonly directory: boolean;
}

export function previewPort(env: NodeJS.ProcessEnv): number {
  return env["PORT"] ? Number(env["PORT"]) : DEFAULT_PREVIEW_PORT;
}

async function readServed(
  root: string,
  pathname: string,
): Promise<Served | undefined> {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return undefined;
  }
  const file = path.join(root, decoded);
  if (file !== root && !file.startsWith(root + path.sep)) return undefined;

  const info = await stat(file).catch(() => undefined);
  const directory = info?.isDirectory() ?? false;
  const target = directory ? path.join(file, "index.html") : file;
  const body = await readFile(target).catch(() => undefined);
  if (!body) return undefined;
  return {
    body,
    directory,
    type:
      CONTENT_TYPES[path.extname(target).toLowerCase()] ??
      "application/octet-stream",
  };
}

async function respond(
  root: string,
  requestUrl: string,
  response: ServerResponse,
): Promise<void> {
  if (!URL.canParse(requestUrl, "http://localhost")) {
    response.writeHead(400, { "content-type": "text/plain; charset=utf-8" });
    response.end("Bad request");
    return;
  }
  const { pathname, search } = new URL(requestUrl, "http://localhost");
  const found = await readServed(root, pathname);
  if (found?.directory && !pathname.endsWith("/")) {
    response.writeHead(301, { location: `${pathname}/${search}` });
    response.end();
    return;
  }
  if (found) {
    response.writeHead(200, { "content-type": found.type });
    response.end(found.body);
    return;
  }
  const notFound = (await readServed(root, "/404.html")) ?? {
    body: "Not found",
    type: "text/plain; charset=utf-8",
    directory: false,
  };
  response.writeHead(404, { "content-type": notFound.type });
  response.end(notFound.body);
}

export function startPreview(
  root: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<Server> {
  const outputRoot = path.resolve(root);
  const server = createServer((request, response) => {
    void respond(outputRoot, request.url ?? "/", response);
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(previewPort(env), PREVIEW_HOST, () => {
      server.off("error", reject);
      resolve(server);
    });
  });
}
