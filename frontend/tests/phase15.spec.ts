import { expect, test } from "@playwright/test";
import fs from "fs";
import path from "path";

const SCREENSHOT_DIR = path.resolve(__dirname, "../../docs/screenshots/phase15");
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

test.describe("VMCH Phase 1.5 Verification", () => {
  test("Branding, Developer Console RBAC, Single-Page Employee Creation, and Responsive Viewports", async ({ page }) => {
    // 1. Login Page Branding
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "VMCH" })).toBeVisible();
    await expect(page.getByText("NOVEA").first()).toBeVisible();
    await expect(page.getByText("Developed by Martin").first()).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "01-login-vmch-novea.png") });

    // Login as Developer Admin
    await page.fill("#username", "admin");
    await page.fill("#password", "Admin@12345");
    await page.click('button[type="submit"]');
    await page.waitForURL("**/dashboard");

    // 2. Dashboard & Developer Console nav visible
    await expect(page.getByText("Developer Console")).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "02-dashboard-1920x1080.png") });

    // 3. Developer Console: 25 Masters & Form Field Config
    await page.goto("/developer");
    await expect(page.getByText("Centralized Master Management (25 Masters)")).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "03-developer-console.png") });

    // 4. Single-Page Employee Creation (NO 6-step wizard, 5 mandatory fields + collapsible sections A-L)
    await page.goto("/employees/entry");
    await expect(page.getByText("Add Employee (Single-Page Entry)")).toBeVisible();
    await expect(page.getByText("Step 1 of 6")).toHaveCount(0);
    await expect(page.getByText("Contact and Address")).toBeVisible();
    await expect(page.getByText("Declaration Information")).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "04-employee-single-page.png") });

    // 5. Public /apply Portal Branding
    await page.goto("/apply");
    await expect(page.getByRole("heading", { name: "VMCH" })).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "05-public-apply-portal.png") });

    // 6. Responsive viewports on Dashboard
    for (const vp of [
      { width: 1440, height: 900 },
      { width: 1366, height: 768 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto("/employees/entry");
      await expect(page.getByText("Core Identity")).toBeVisible();
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, `06-employee-entry-${vp.width}x${vp.height}.png`),
      });
    }
  });
});
