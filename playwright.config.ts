import { defineConfig } from "@playwright/test";

// Browser tests run against the built single file, opened from disk in the
// installed Chrome: the same way you use it.
//
// The file tests (e2e/files.spec.ts) also need the same file served over
// http://localhost, because Chrome only lets pages from a server use its
// private file system, which those tests put in place of the real file dialogs.
export const SERVED_PORT = 4179;

export default defineConfig({
  testDir: "e2e",
  reporter: "list",
  use: {
    channel: "chrome",
    headless: true,
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: `npx vite preview --port ${SERVED_PORT} --strictPort`,
    url: `http://localhost:${SERVED_PORT}/`,
    reuseExistingServer: true,
    stdout: "ignore",
  },
});
