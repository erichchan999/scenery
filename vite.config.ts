import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig } from "vitest/config";
import type { Plugin } from "vite";
import preact from "@preact/preset-vite";
import { viteSingleFile } from "vite-plugin-singlefile";

/**
 * A Content Security Policy for the page, written into it at build time.
 * The app's code is inlined into index.html, so the policy allows exactly
 * that script (by its hash) and no other: nothing injected into the page can
 * run, and the page can't send anything anywhere. Styles may be inline (the
 * app sets them as it draws); images only from the site itself or data: URIs
 * (a picture put in a note or comment is kept in the project as one); fonts
 * only from data: URIs (the app's own two are built into the page).
 * The one thing from elsewhere is Spotify's player, framed: a song put in a
 * note or comment is Spotify's own page, from open.spotify.com, loaded only
 * while that note or comment is on screen.
 */
export function securityPolicy(html: string) {
  // Browsers read every line end as \n before they check a script against its
  // hash, and on Windows Git may have given index.html \r\n.
  const scripts = [...html.replace(/\r\n?/g, "\n").matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).filter((s) => s.trim());
  const hashes = scripts.map((s) => `'sha256-${createHash("sha256").update(s, "utf8").digest("base64")}'`);
  return [
    "default-src 'none'",
    `script-src ${hashes.join(" ")}`,
    "style-src 'unsafe-inline'",
    "img-src 'self' data:",
    "frame-src https://open.spotify.com",
    "font-src data:",
    "manifest-src 'self'",
    "worker-src 'self'",
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "object-src 'none'",
  ].join("; ");
}

/** Adds the policy to the finished page on disk, after the code has been inlined into it. */
function contentSecurityPolicy(): Plugin {
  return {
    name: "scenery:csp",
    enforce: "post",
    writeBundle: {
      order: "post",
      handler(options) {
        const file = join(options.dir ?? "dist", "index.html");
        const html = readFileSync(file, "utf8");
        const policy = securityPolicy(html);
        if (!policy.includes("'sha256-")) throw new Error("Content Security Policy: no inline script found to allow.");
        const meta = `<meta http-equiv="Content-Security-Policy" content="${policy}">`;
        writeFileSync(file, html.replace(/(<meta charset="utf-8">)/i, `$1\n  ${meta}`));
      },
    },
  };
}

/** The browser tab's icon, the app's own mark: written into the page, where Vite would leave it a file beside it. */
function tabIcon(): Plugin {
  return {
    name: "scenery:icon",
    transformIndexHtml: {
      order: "pre",
      handler: (html) => html.replace("/src/logo.svg", `data:image/svg+xml,${encodeURIComponent(readFileSync("src/logo.svg", "utf8"))}`),
    },
  };
}

// The site is one self-contained page (dist/index.html) plus the files in
// public/: the install manifest, icons, the offline service worker and the
// host's headers. Paths are relative, so it works at a domain's root or in a
// subfolder, and index.html still opens straight from disk too.
export default defineConfig({
  base: "./",
  plugins: [tabIcon(), preact({ prerender: { enabled: false } }), viteSingleFile(), contentSecurityPolicy()],
  build: { outDir: "dist", emptyOutDir: true },
  test: { include: ["src/**/*.test.ts"] },
});
