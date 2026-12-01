import { defineConfig } from "@playwright/test";

const baseURL = "http://localhost:3001";

export default defineConfig({
    testDir: "./e2e",
    testMatch: "**/*.pw.ts",
    use: {
        baseURL,
        browserName: "chromium",
    },
    webServer: {
        command: "npm run dev -- --strictPort",
        url: baseURL,
        env: {
            VITE_MOCK_CYPRESS: "true",
            VITE_API_URL: "http://localhost:8080/novari",
        },
    },
});