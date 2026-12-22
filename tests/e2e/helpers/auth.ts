import { test, type Page } from "@playwright/test";

const email = process.env.AJAX_E2E_EMAIL?.trim();
const password = process.env.AJAX_E2E_PASSWORD;

export const hasE2ECredentials = Boolean(email && password);

export function skipWithoutE2ECredentials() {
  test.skip(
    !hasE2ECredentials,
    "Set AJAX_E2E_EMAIL and AJAX_E2E_PASSWORD to run credential-dependent e2e tests."
  );
}

export async function loginWithE2ECredentials(page: Page) {
  skipWithoutE2ECredentials();
  await page.goto("/login");
  await page.fill("input[name='pw-email']", email!);
  await page.fill("input[name='pw-password']", password!);
  await Promise.all([
    page.waitForURL("**/merchant", { timeout: 30000 }),
    page.click("button:has-text('Log in with password')"),
  ]);
}
