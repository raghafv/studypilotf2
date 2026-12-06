// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import type { Plugin } from "vite";

const extensionRoot = resolve(process.cwd(), "extension");
const previewShimPath = resolve(process.cwd(), "scripts/extension-preview-shim.js");
const mimeTypes: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

function extensionPreview(): Plugin {
  return {
    name: "studypilot-extension-preview",
    apply: "serve" as const,
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = new URL(req.url ?? "/", "http://localhost").pathname;

        if (pathname === "/") {
          res.statusCode = 200;
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.setHeader("Cache-Control", "no-store");
          res.end(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>StudyPilot Focus Preview</title><script type="module" src="/@vite/client"></script><style>html,body,#preview{width:100%;height:100%;margin:0;overflow:hidden}#preview{display:block;border:0}</style></head><body><iframe id="preview" title="StudyPilot Focus extension preview" src="/extension-preview/newtab.html"></iframe></body></html>`);
          return;
        }

        if (!pathname.startsWith("/extension-preview/")) return next();
        if (req.method !== "GET" && req.method !== "HEAD") {
          res.statusCode = 405;
          res.end("Method not allowed");
          return;
        }

        let relativePath: string;
        try {
          relativePath = decodeURIComponent(pathname.slice("/extension-preview/".length));
        } catch {
          res.statusCode = 400;
          res.end("Invalid path");
          return;
        }

        const filePath = relativePath === "preview-api.js"
          ? previewShimPath
          : resolve(extensionRoot, relativePath);
        if (filePath !== previewShimPath && !filePath.startsWith(`${extensionRoot}${sep}`)) {
          res.statusCode = 404;
          res.end("Not found");
          return;
        }

        try {
          const buffer = await readFile(filePath);
          const isHtml = relativePath === "newtab.html";
          // Binary-safe: only the HTML shell is patched as text, everything else (images,
          // fonts) must go out untouched or the wallpaper jpegs render corrupted.
          const content = isHtml
            ? buffer.toString("utf8").replace(
                '<script src="config.js"></script>',
                '<script src="preview-api.js"></script><script src="config.js"></script>',
              )
            : buffer;
          res.statusCode = 200;
          res.setHeader("Content-Type", mimeTypes[extname(filePath)] ?? "application/octet-stream");
          res.setHeader("Cache-Control", "no-store");
          res.end(req.method === "HEAD" ? undefined : content);
        } catch {
          res.statusCode = 404;
          res.end("Not found");
        }
      });
    },
    handleHotUpdate({ file, server }) {
      if (file === extensionRoot || file.startsWith(`${extensionRoot}${sep}`)) {
        server.ws.send({ type: "full-reload" });
      }
    },
  };
}

export default defineConfig({
  vite: {
    plugins: [extensionPreview()],
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
