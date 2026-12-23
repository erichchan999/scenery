import { defineConfig } from "@playwright/test";

// Browser tests run against the built single file, in three browsers: the
// installed Chrome, and Playwright's own builds of WebKit (what Safari is
// made on) and Firefox, which `npx playwright install webkit firefox` gets.
//
// The file tests (e2e/files.spec.ts) also need the same file served over
// http://localhost, because Chrome only lets pages from a server use its
// private file system, which those tests put in place of the real file dialogs.
export const SERVED_PORT = 4179;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true, // each test has a browser window of its own
  reporter: "list",
  use: {
    headless: true,
    viewport: { width: 1440, height: 900 },
    // Nothing slides or fades, so nothing's measured on its way.
    contextOptions: { reducedMotion: "reduce" },
  },
  projects: [
    { name: "chrome", use: { browserName: "chromium", channel: "chrome" } },
    // Saving into files on disk is only in Chrome. These two are slower with many tests going at once.
    { name: "webkit", use: { browserName: "webkit" }, testIgnore: "files.spec.ts", timeout: 60_000 },
    { name: "firefox", use: { browserName: "firefox" }, testIgnore: "files.spec.ts", timeout: 60_000 },
  ],
  webServer: {
    command: `npx vite preview --port ${SERVED_PORT} --strictPort`,
    url: `http://localhost:${SERVED_PORT}/`,
    reuseExistingServer: true,
    stdout: "ignore",
  },
});
