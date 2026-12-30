import { Page } from "@playwright/test";

export function requireEnvCredential(name: "TEST_DEV_PW" | "TEST_ARUN_PW"): string {
  const val = process.env[name]?.trim();
  if (!val) {
    throw new Error(
      `Missing required Playwright test credential environment variable: ${name}. ` +
        `Export ${name} before running Playwright tests (never hardcode passwords in tests).`
    );
  }
  return val;
}

export async function loginRespectingThrottle(page: Page, username: string, password: string): Promise<void> {
  await page.goto("/login", { waitUntil: "networkidle" });
  await page.fill("#username", username);
  await page.fill("#password", password);
  await page.click('button[type="submit"]');

  const outcome = await Promise.race([
    page.waitForURL("**/dashboard", { timeout: 15000 }).then(() => "ok" as const),
    page
      .locator('[role="alert"]')
      .filter({ hasText: /throttled/i })
      .waitFor({ state: "visible", timeout: 15000 })
      .then(() => "throttled" as const),
  ]);

  if (outcome === "throttled") {
    const alertText =
      (await page.locator('[role="alert"]').filter({ hasText: /throttled/i }).first().textContent()) || "";
    const match = alertText.match(/(\d+)\s+seconds?/i);
    const waitSec = match ? Number(match[1]) + 2 : 62;
    await page.waitForTimeout(waitSec * 1000);
    await page.click('button[type="submit"]');
    await page.waitForURL("**/dashboard", { timeout: 15000 });
  }
}
