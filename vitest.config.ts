import { defineConfig } from "vitest/config";

// Unit tests for the pure logic (geometry, colour ramps, roles, markers). The
// UI and the API routes are covered by hand and would need a browser/DB stub.
export default defineConfig({
  test: {
    include: ["lib/**/*.test.ts"],
    environment: "node",
  },
});
