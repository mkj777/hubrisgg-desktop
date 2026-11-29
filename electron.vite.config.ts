import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";
import { resolve } from "node:path";
import type { Plugin } from "vite";

// Only in the built app: the dev server needs inline scripts for React refresh.
const contentSecurityPolicy: Plugin = {
  name: "content-security-policy",
  apply: "build",
  transformIndexHtml: () => [
    {
      tag: "meta",
      attrs: {
        "http-equiv": "Content-Security-Policy",
        content: [
          "default-src 'self'",
          "script-src 'self'",
          "style-src 'self' 'unsafe-inline'",
          "font-src 'self'",
          "img-src 'self' data: https://api.hubris.gg",
          "connect-src https://api.hubris.gg https://ddragon.leagueoflegends.com",
        ].join("; "),
      },
      injectTo: "head-prepend",
    },
  ],
};

export default defineConfig({
  main: {},
  preload: {
    // A sandboxed preload has to be CommonJS.
    build: { rollupOptions: { output: { format: "cjs", entryFileNames: "index.cjs" } } },
  },
  renderer: {
    plugins: [react(), tailwindcss(), contentSecurityPolicy],
    resolve: { alias: { "@": resolve(import.meta.dirname, "src/renderer/src") } },
  },
});
