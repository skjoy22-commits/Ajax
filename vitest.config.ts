import { defineConfig } from "vitest/config";
import path from "path";

// ইউনিট টেস্ট শুধু tests/*.test.ts — tests/e2e Playwright-এর (npx playwright test)
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    exclude: ["tests/e2e/**", "node_modules/**"],
  },
});
