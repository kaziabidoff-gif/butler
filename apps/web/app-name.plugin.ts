/**
 * index.html, the manifest and the service worker cannot import TypeScript, so they hold
 * %APP_NAME% and this puts the one constant in, both in the dev server and in the build.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Plugin } from "vite";
import { APP_NAME } from "../../packages/shared/src/butler/app";

const PUBLIC_FILES: Record<string, string> = {
  "manifest.webmanifest": "application/manifest+json",
  "sw.js": "text/javascript",
};

export const fillAppName = (text: string): string => text.replaceAll("%APP_NAME%", APP_NAME);

export function appName(): Plugin {
  let out = "dist";
  let publicDir = "public";
  return {
    name: "butler-app-name",
    configResolved(config) {
      out = resolve(config.root, config.build.outDir);
      publicDir = config.publicDir;
    },
    transformIndexHtml: fillAppName,
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const file = req.url?.split("?")[0]?.slice(1) ?? "";
        const type = PUBLIC_FILES[file];
        if (!type) return next();
        res.setHeader("content-type", type);
        res.end(fillAppName(readFileSync(resolve(publicDir, file), "utf8")));
      });
    },
    // Runs after the public folder has been copied.
    closeBundle() {
      for (const file of Object.keys(PUBLIC_FILES)) {
        const path = resolve(out, file);
        writeFileSync(path, fillAppName(readFileSync(path, "utf8")));
      }
    },
  };
}
