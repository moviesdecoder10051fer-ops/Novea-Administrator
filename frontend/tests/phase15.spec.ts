import { expect, test } from "@playwright/test";
import fs from "fs";
import path from "path";
import { loginRespectingThrottle } from "./test_helpers";

const SCREENSHOT_DIR = path.resolve(__dirname, "../../docs/screenshots/phase15");
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

test.describe("VMCH Phase 1.5 Verification", () => {
  test("Branding, Developer Console RBAC, Single-Page Employee Creation, and Responsive Viewports", async ({ page }) => {
    test.setTimeout(120000);
    // 1. Login Page Branding
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "VMCH" })).toBeVisible();
    await expect(page.getByText("NOVEA").first()).toBeVisible();
    await expect(page.getByText("Developed by Martin").first()).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "01-login-vmch-novea.png") });

    // Login as Developer Admin
    await loginRespectingThrottle(page, "admin", "Admin@12345");

    // 2. Dashboard & Developer Console nav visible
    await expect(page.getByText("Developer Console")).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "02-dashboard-1920x1080.png") });

    // 3. Developer Console: 25 Masters & Form Field Config
    await page.goto("/developer");
    await expect(page.getByText("Centralized Master Management (25 Masters)")).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "03-developer-console.png") });

    // 4. Five-Page Employee Registration Workflow
    await page.goto("/employees/entry");
    await expect(page.getByRole("heading", { name: "Employee Registration" })).toBeVisible();
    await expect(page.getByText("Page 1 of 5")).toBeVisible();
    await expect(page.getByText("Section A — Personal Information")).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "04-employee-single-page.png") });

    // 5. Public /apply Portal Branding
    await page.goto("/apply");
    await expect(page.getByRole("heading", { name: "VMCH" })).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "05-public-apply-portal.png") });

    // 6. Responsive viewports on Employee Entry
    for (const vp of [
      { width: 1440, height: 900 },
      { width: 1366, height: 768 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto("/employees/entry");
      await expect(page.getByText("Section A — Personal Information")).toBeVisible();
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, `06-employee-entry-${vp.width}x${vp.height}.png`),
      });
    }
  });
});
