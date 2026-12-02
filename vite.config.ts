import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import type { PluginOption } from "vite";
import { defineConfig } from "vitest/config";

// BASE_PATH is injected at build time so static assets are emitted under the
// org's sub-path (e.g. /afk/assets/...). Must keep a trailing slash for Vite.
const rawBasePath = process.env.BASE_PATH?.trim() ?? "/";
const normalizedBasePath = rawBasePath.replace(/^\/+|\/+$/g, "");
const base = normalizedBasePath ? `/${normalizedBasePath}/` : "/";

export default defineConfig({
  base,
  cacheDir: process.env.VITE_MOCK_CYPRESS === "true" ? "node_modules/.vite-playwright" : undefined,
  resolve: {
    tsconfigPaths: true,
  },
  plugins: [
    tailwindcss(),
    !process.env.VITEST ? reactRouter() : null,
  ].filter(Boolean) as PluginOption[],
  test: {
    environment: "jsdom",
    setupFiles: ["./test/setup.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov"],
      include: ["app/**/*.{ts,tsx}"],
      exclude: [
        "**/*.test.*",
        "**/*.spec.*",
        "**/*.d.ts",
        "**/node_modules/**",
        "app/types/**",
        "app/routes.ts",
        "app/utils/cookie.ts",
        "app/utils/csp.ts",
        "app/utils/headerProperties.ts",
      ],
      thresholds: {
        lines: 70,
        statements: 70,
        functions: 70,
        branches: 60,
      },
    },
  },
  server: {
    proxy: {
      "/api": {
        target: "http://localhost:8080",
        changeOrigin: true,
      },
    },
    port: 3000,
    strictPort: true,
  },
});
