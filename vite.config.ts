import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // The data chunk (all discs and songs) is ~320 KB gzipped, loaded once and cached.
  build: { target: "es2023", chunkSizeWarningLimit: 1200 },
  test: { include: ["src/**/*.test.ts"] },
});
