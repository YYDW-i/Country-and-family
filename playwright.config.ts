import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/ui",
  outputDir: "test-results/playwright",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:5174",
    viewport: { width: 1440, height: 960 },
    launchOptions: {
      executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
      args: ["--no-sandbox"],
    },
  },
  webServer: {
    command:
      "npm run dev -- --config tests/ui/vite.playwright.ts --port 5174 --strictPort",
    url: "http://127.0.0.1:5174",
    reuseExistingServer: false,
  },
  reporter: "list",
});
