import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Client build: root index.html -> dist/. Files in public/ (bank, feedback, icons, _headers)
// are copied to dist/ unchanged. `npm run dev:ui` proxies /api to `wrangler dev` on :8787.
export default defineConfig({
  plugins: [react()],
  publicDir: "public",
  build: { outDir: "dist", emptyOutDir: true },
  server: { proxy: { "/api": "http://localhost:8787" } },
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
});
