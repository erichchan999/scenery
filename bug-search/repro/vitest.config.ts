import { defineConfig } from "vitest/config";

// The unit-level reproductions in this folder (the app's own tests are only
// those in src/). Run from the repository's root:
//   npx vitest run --config bug-search/repro/vitest.config.ts BUG-001
export default defineConfig({ test: { include: ["bug-search/repro/**/*.test.ts"] } });
