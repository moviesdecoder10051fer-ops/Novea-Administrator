import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import palettes from "../src/components/ui/palettes.json";
import { loginRespectingThrottle, requireEnvCredential } from "./test_helpers";

const SHOT_DIR = "../docs/screenshots/phase172-ui";

test.describe("Phase 1.7.2 Theme System, Borders, Contrast & Cross-User Persistence", () => {
  test("60 themes, 10 categories, Appearance gallery, persistence, cross-user isolation, borders, and responsive checks", async ({
    page,
  }) => {
    test.setTimeout(180000);
    const DEV_PW = requireEnvCredential("TEST_DEV_PW");
    const ARUN_PW = requireEnvCredential("TEST_ARUN_PW");
    fs.mkdirSync(SHOT_DIR, { recursive: true });

    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      const txt = msg.text();
      if (
        msg.type() === "error" &&
        !txt.includes("403 (Forbidden)") &&
        !txt.includes("429 (Too Many Requests)")
      ) {
        consoleErrors.push(txt);
      }
    });
    page.on("pageerror", (err) => consoleErrors.push(String(err)));

    // Registry assertions
    expect(palettes.length).toBe(60);
    expect(new Set(palettes.map((p) => p.id)).size).toBe(60);
    expect(new Set(palettes.map((p) => p.genre)).size).toBe(10);

    // 1. Login page checks (NOVEA wordmark, Developed by Martin, PalettePicker)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/login");
    await expect(page.getByText("NOVEA").first()).toBeVisible();
    await expect(page.getByText("Developed by Martin").first()).toBeVisible();
    await expect(page.getByTestId("login-palette-trigger")).toBeVisible();
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(SHOT_DIR, "01-login-theme-selector.png") });

    // Login as Developer
    await loginRespectingThrottle(page, "Developer", DEV_PW);

    // 2. Settings -> Appearance Gallery (all 60 themes inline, no modal)
    await page.goto("/settings");
    await page.getByRole("button", { name: "Appearance" }).click();
    await expect(page.getByTestId("display-mode-light")).toBeVisible();
    await expect(page.getByTestId("display-mode-dark")).toBeVisible();
    await expect(page.getByTestId("display-mode-system")).toBeVisible();
    await expect(page.getByTestId("current-theme-preview")).toBeVisible();
    await expect(page.getByTestId("theme-result-count")).toHaveText("60 of 60");

    // Filter by category & search
    await page.getByRole("button", { name: "Superhero", exact: true }).click();
    await expect(page.getByTestId("theme-result-count")).toHaveText("6 of 60");
    await page.getByTestId("theme-search-input").fill("Crimson");
    await expect(page.getByTestId("theme-result-count")).toHaveText("1 of 60");

    // Select Crimson Sentinel + Dark Mode
    await page.locator('[data-theme-id="crimson-sentinel"]').click();
    await page.getByTestId("display-mode-dark").click();
    await expect(page.locator("html")).toHaveAttribute("data-vmch", "crimson-sentinel");
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.screenshot({ path: path.join(SHOT_DIR, "02-appearance-crimson-dark.png") });

    // Verify computed border & background on card
    const cardStyles = await page.getByTestId("current-theme-preview").evaluate((el) => {
      const s = getComputedStyle(el);
      return { borderWidth: s.borderTopWidth, bg: s.backgroundColor, color: s.color };
    });
    expect(parseFloat(cardStyles.borderWidth)).toBeGreaterThanOrEqual(1);

    // Reload and verify persistence
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-vmch", "crimson-sentinel");
    await expect(page.locator("html")).toHaveClass(/dark/);

    // 3. Representative themes on Dashboard & Reports
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: "Administration Dashboard" })).toBeVisible();
    await expect(page.getByText("Total Employees")).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(SHOT_DIR, "03-dashboard-crimson-dark.png") });

    await page.goto("/settings");
    await page.getByRole("button", { name: "Appearance" }).click();
    await page.getByTestId("display-mode-light").click();
    await page.locator('[data-theme-id="surgical-teal"]').click();
    await expect(page.locator("html")).toHaveAttribute("data-vmch", "surgical-teal");
    await page.screenshot({ path: path.join(SHOT_DIR, "04-appearance-surgical-teal-light.png") });

    // Restore VMCH Classic for Developer
    await page.getByTestId("restore-classic-btn").click();
    await expect(page.locator("html")).toHaveAttribute("data-vmch", "vmch-classic");

    // 4. Mobile responsive check (390x844 & 360x800, zero horizontal overflow)
    for (const vp of [
      { width: 390, height: 844 },
      { width: 360, height: 800 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto("/settings");
      await page.getByRole("button", { name: "Appearance" }).click();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(overflow, `Horizontal overflow at ${vp.width}x${vp.height}`).toBe(false);
    }
    await page.screenshot({ path: path.join(SHOT_DIR, "05-appearance-mobile.png") });

    // 5. Cross-user isolation: Developer picks royal-sapphire, logs out, arun logs in -> does not get royal-sapphire
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('[data-theme-id="royal-sapphire"]').click();
    await expect(page.locator("html")).toHaveAttribute("data-vmch", "royal-sapphire");
    await page.waitForTimeout(300);

    await page.click('button:has-text("Developer")');
    await page.click('button:has-text("Sign Out")');
    await page.click('div[role="dialog"] button:has-text("Sign Out")');
    await page.waitForURL("**/login");

    await loginRespectingThrottle(page, "arun", ARUN_PW);
    await expect(page.locator("html")).not.toHaveAttribute("data-vmch", "royal-sapphire");

    expect(consoleErrors, `Console/page errors: ${consoleErrors.join("; ")}`).toEqual([]);
  });
});
