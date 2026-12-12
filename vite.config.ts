import { defineConfig } from "vite";
export default defineConfig({
  base: "./",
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
  test: { include: ["tests/**/*.test.ts"], maxWorkers:2 },
} as Parameters<typeof defineConfig>[0]);
