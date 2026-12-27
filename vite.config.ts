import { defineConfig } from "vitest/config";
export default defineConfig({
  base: "./",
  plugins: [
    {
      name: "local-dev-websocket",
      apply: "serve",
      transformIndexHtml(html) {
        return html.replace(
          "connect-src 'self'",
          "connect-src 'self' ws://127.0.0.1:*",
        );
      },
    },
  ],
  server: { host: "127.0.0.1" },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("pixi")) return "pixi";
          if (id.includes("/data/maps/")) return "maps";
          if (id.includes("react")) return "react";
        },
      },
    },
  },
  test: {
    include: ["tests/**/*.test.ts", "tests/**/*.test.mjs"],
    maxWorkers: 2,
  },
});
