import { defineConfig } from "vitest/config";

// ইউনিট টেস্ট শুধু tests/*.test.ts — tests/e2e Playwright-এর (npx playwright test)
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    exclude: ["tests/e2e/**", "node_modules/**"],
  },
});
