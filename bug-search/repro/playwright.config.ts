import { defineConfig } from "@playwright/test";
import app from "../../playwright.config";

// The browser reproductions in this folder, run as the app's own browser
// tests are (same browsers, same built page). From the repository's root:
//   npm run build && npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-001
export default defineConfig({
  ...app,
  testDir: ".",
  testMatch: "**/*.spec.ts",
  webServer: { ...app.webServer, cwd: "../.." } as typeof app.webServer,
});
