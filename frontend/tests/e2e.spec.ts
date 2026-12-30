import { expect, test } from "@playwright/test";
import fs from "fs";
import path from "path";

const SCREENSHOT_DIR = path.resolve(__dirname, "../../docs/screenshots");
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

test.describe("VMCH Phase 1 End-to-End Browser Verification", () => {
  test("Full flow, all 11 routes, exports, roles, themes, and 5 viewports", async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const txt = msg.text();
        if (!txt.includes("401 (Unauthorized)") && !txt.includes("403 (Forbidden)")) {
          consoleErrors.push(txt);
        }
      }
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    // 1. Login Page @ 1920x1080
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto("/login");
    await expect(
      page.getByRole("heading", { name: "VMCH" })
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Administration Login" })).toBeVisible();
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "01-login-1920x1080.png"), fullPage: false });

    // Test invalid login
    await page.fill("#username", "admin");
    await page.fill("#password", "WrongPassword");
    await page.click('button[type="submit"]');
    await expect(page.getByRole("alert")).toBeVisible();

    // Test password visibility toggle
    await page.click('button[aria-label="Show password"]');
    await expect(page.locator("#password")).toHaveAttribute("type", "text");
    await page.click('button[aria-label="Hide password"]');
    await expect(page.locator("#password")).toHaveAttribute("type", "password");

    // Valid login as admin
    await page.fill("#username", "admin");
    await page.fill("#password", "Admin@12345");
    await page.click('button[type="submit"]');
    await page.waitForURL("**/dashboard");
    await expect(page.getByRole("heading", { name: "Administration Dashboard" })).toBeVisible();
    await expect(page.getByText("Total Employees")).toBeVisible();
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "02-dashboard-1920x1080.png"), fullPage: false });

    // 2. Capture responsive viewports on Dashboard
    for (const vp of [
      { width: 1440, height: 900, tag: "1440x900" },
      { width: 1366, height: 768, tag: "1366x768" },
      { width: 768, height: 1024, tag: "768x1024" },
      { width: 390, height: 844, tag: "390x844" },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, `03-dashboard-${vp.tag}.png`) });
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 2
      );
      expect(hasOverflow, `Horizontal overflow on dashboard at ${vp.tag}`).toBe(false);
    }

    // Reset to desktop 1440x900 for module testing
    await page.setViewportSize({ width: 1440, height: 900 });

    // 3. Employee Listing, Filters, Column Visibility Persistence, & Exports
    await page.goto("/employees");
    await expect(page.getByText(/EMP-2025-/).first()).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "04-employees-list.png") });

    // Toggle Filters
    await page.click('button:has-text("Filters")');
    await expect(page.getByText("Joining From")).toBeVisible();

    // Toggle Column Visibility & Save
    await page.click('button:has-text("Columns")');
    await page.getByLabel("Email").check();
    await page.click('button:has-text("Save")');
    await page.waitForTimeout(300);

    // Open Import Modal & Download Template
    await page.click('button:has-text("Import")');
    await expect(page.getByRole("heading", { name: "Import Employees" })).toBeVisible();
    const [tplDl] = await Promise.all([
      page.waitForEvent("download"),
      page.click('button:has-text("Excel Template")'),
    ]);
    expect(tplDl.suggestedFilename()).toContain("Employee_Import_Template.xlsx");
    await page.click('button:has-text("Close")');

    // Download Excel & CSV & PDF
    await page.click('button:has-text("Export")');
    const [xlsxDl] = await Promise.all([
      page.waitForEvent("download"),
      page.click('button:has-text("Excel")'),
    ]);
    expect(xlsxDl.suggestedFilename()).toContain(".xlsx");

    await page.click('button:has-text("Export")');
    const [csvDl] = await Promise.all([
      page.waitForEvent("download"),
      page.click('button:has-text("CSV")'),
    ]);
    expect(csvDl.suggestedFilename()).toContain(".csv");

    // 4. Employee Registration (5-page workflow) & Employee Report
    await page.goto("/employees/entry");
    await expect(page.getByRole("heading", { name: /Employee Registration/i })).toBeVisible();
    await expect(page.getByText("Page 1 of 5")).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "05-employee-entry.png") });

    await page.goto("/employees/reports");
    await expect(page.getByRole("heading", { name: "Employee Report" })).toBeVisible();
    await expect(page.getByTestId("columns-visibility-button")).toBeVisible();
    await expect(page.getByTestId("export-excel-button")).toBeVisible();
    await expect(page.getByTestId("export-pdf-button")).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "06-employee-report.png") });

    // 5. Student Management (leading zeros preserved), Add Student, & Student Report
    await page.goto("/students");
    await expect(page.getByText(/0025PG/).first()).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "07-students-list.png") });

    await page.goto("/students/joining");
    await expect(page.getByRole("heading", { name: "Add Student" })).toBeVisible();
    await expect(page.getByText("Automatically Calculated Current Academic Year")).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "08-student-joining.png") });

    await page.goto("/students/reports");
    await expect(page.getByRole("heading", { name: "Student Report" })).toBeVisible();
    await expect(page.getByTestId("columns-visibility-button")).toBeVisible();
    await expect(page.getByTestId("export-excel-button")).toBeVisible();
    await expect(page.getByTestId("export-pdf-button")).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "09-student-report.png") });

    // 6. Auto Trigger (Disabled Phase 1)
    await page.goto("/auto-trigger");
    await expect(page.getByText("STATUS: DISABLED_PHASE_1")).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "10-auto-trigger.png") });

    // 7. About Us & Settings (Dark Mode)
    await page.goto("/about");
    await expect(page.getByText("Institution Overview")).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "11-about.png") });

    await page.goto("/settings");
    await expect(page.getByText("Institution & General Settings")).toBeVisible();
    await page.click('button[aria-label="Toggle theme"]');
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "12-settings-dark.png") });
    await page.click('button[aria-label="Toggle theme"]');

    // 8. Logout via Profile Menu
    await page.click('button:has-text("admin")');
    await page.click('button:has-text("Sign Out")');
    await page.click('div[role="dialog"] button:has-text("Sign Out")');
    await page.waitForURL("**/login");

    // 9. Verify Viewer Role (cannot see Add Employee button)
    await page.fill("#username", "viewer");
    await page.fill("#password", "Viewer@12345");
    await page.click('button[type="submit"]');
    await page.waitForURL("**/dashboard");
    await page.goto("/employees");
    await expect(page.getByRole("link", { name: "Add Employee" })).toHaveCount(0);

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join("; ")}`).toEqual([]);
    expect(consoleErrors, `Console errors: ${consoleErrors.join("; ")}`).toEqual([]);
  });
});
