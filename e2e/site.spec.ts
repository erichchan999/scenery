// The website extras: installing as an app, opening offline, the security
// policy, the host's headers file, and that opening the page from disk still works.

import { test as base, expect } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
import { test, SERVED, browserOf, openSampleBoard, prepare } from "./fakeFiles";
import { APP } from "./fixtures";

test("Chrome can install it as an app: a valid manifest, with every icon", async ({ served: page }) => {
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "manifest.webmanifest");
  const manifest = await page.evaluate(async () => (await fetch("manifest.webmanifest")).json());
  expect(manifest).toMatchObject({ name: "Scenery", short_name: "Scenery", display: "standalone", start_url: "./", scope: "./" });
  for (const icon of manifest.icons as { src: string; sizes: string }[]) {
    const size = await page.evaluate(async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      return `${img.naturalWidth}x${img.naturalHeight}`;
    }, icon.src);
    expect(size, icon.src).toBe(icon.sizes);
  }
  if (browserOf(page) !== "chromium") return;
  // Chrome's own verdict. (Test browsers are private windows, which can't install anything.)
  const cdp = await page.context().newCDPSession(page);
  const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
  expect(installabilityErrors.map((e) => e.errorId).filter((id) => id !== "in-incognito")).toEqual([]);
});

base("once visited, it opens and works with no network", async ({ page, context }) => {
  base.skip(browserOf(page) === "firefox", "Firefox's offline worker can still reach the network in a test.");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    // The deliberate probe below fails, and Chrome logs that. So does WebKit, not saying which it was.
    if (m.type() === "error" && !m.location().url.endsWith("/not-there.txt") && !m.text().includes("Response served by service worker is an error")) errors.push(m.text());
  });
  await prepare(page);
  await page.goto(SERVED);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  // Really offline, for the offline worker too: something never fetched before can't be had.
  expect(await page.evaluate(() => fetch("not-there.txt").then((r) => r.status, () => "unreachable"))).toBe("unreachable");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Scenery" })).toBeVisible();
  // Boards are files on your disk, so they open and save offline too.
  await openSampleBoard(page);
  expect(errors).toEqual([]);
});

base("the page runs only its own code, and can't send anything to another site", async ({ page }) => {
  await page.goto(SERVED);
  await expect(page.getByRole("heading", { name: "Scenery" })).toBeVisible();
  const blocked = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        document.addEventListener("securitypolicyviolation", (e) => resolve(e.effectiveDirective), { once: true });
        const s = document.createElement("script");
        s.textContent = "window.__injected = true";
        document.head.append(s);
      }),
  );
  expect(blocked).toBe("script-src-elem");
  expect(await page.evaluate(() => "__injected" in window)).toBe(false);
  // The policy stops it before any request is made.
  expect(await page.evaluate(() => fetch("https://example.com/").then(() => "sent", () => "blocked"))).toBe("blocked");
});

base("opened straight from disk, it still works, without the website extras", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto(APP);
  await expect(page.getByRole("heading", { name: "Scenery" })).toBeVisible();
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

base("the built site has everything Cloudflare Pages needs", () => {
  expect(readdirSync("dist").sort()).toEqual(
    ["_headers", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "index.html", "licenses.txt", "manifest.webmanifest", "sw.js"].sort(),
  );
  const headers = readFileSync("dist/_headers", "utf8");
  expect(headers).toContain("frame-ancestors 'none'");
  expect(headers).toContain("X-Content-Type-Options: nosniff");
  expect(readFileSync("dist/index.html", "utf8")).toMatch(/Content-Security-Policy" content="default-src 'none'; script-src 'sha256-/);
});
