import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Unit tests for the pure logic (geometry, colour ramps, roles, markers,
// routing, the demo seeds). The UI and the API routes are covered by hand and
// would need a browser/DB stub.
export default defineConfig({
  resolve: {
    // The app's own alias (`@/lib/geo`), so a test can import a module that
    // imports the demo seeds' GeoJSON the same way the app does.
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)) },
  },
  test: {
    include: ["lib/**/*.test.ts"],
    environment: "node",
  },
});
