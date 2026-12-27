import { defineConfig } from "vite";
import base from "../../vite.config";

// Gameplay fixtures start at the menu. Only this loopback test server swaps
// the entry point. Login tests request the normal app with /?login.
export default defineConfig({
  ...base,
  plugins: [
    ...(base.plugins ?? []),
    {
      name: "playwright-gameplay-fixtures",
      apply: "serve",
      transformIndexHtml: {
        order: "pre",
        handler(html, context) {
          return context.originalUrl?.includes("?login")
            ? html
            : html.replace("/src/main.tsx", "/tests/ui/play.tsx");
        },
      },
    },
  ],
});
