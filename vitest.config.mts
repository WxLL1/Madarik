import { fileURLToPath } from "node:url";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const rootAlias = {
  "@": fileURLToPath(new URL("./", import.meta.url)),
  "server-only": fileURLToPath(
    new URL("./lib/testing/server-only.ts", import.meta.url),
  ),
};

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: rootAlias,
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "node",
          environment: "node",
          include: ["lib/**/*.test.ts", "app/**/*.test.ts", "scripts/**/*.test.ts"],
          exclude: [
            "node_modules",
            ".next",
            "lib/hooks/**/*.test.ts",
            "lib/**/*.dom.test.ts",
          ],
        },
      },
      {
        extends: true,
        test: {
          name: "jsdom",
          environment: "jsdom",
          include: [
            "components/**/*.test.{ts,tsx}",
            "lib/hooks/**/*.test.{ts,tsx}",
            "lib/**/*.dom.test.{ts,tsx}",
          ],
          exclude: ["node_modules", ".next"],
          setupFiles: ["./lib/testing/vitest-dom-setup.ts"],
        },
      },
    ],
  },
});
