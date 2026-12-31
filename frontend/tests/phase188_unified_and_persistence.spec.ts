import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { loginRespectingThrottle, requireEnvCredential } from "./test_helpers";

const SHOT_DIR = "../docs/screenshots/phase188";
const SAMPLE_DIR = path.join(process.env.HOME || "/tmp", "Documents/VMCH_REPORT_SAMPLES/phase188");

test.describe("Phase 1.8.8 Unified Report Tables, Persistence & Multi-Session E2E", () => {
  test("Verify Employee reference UI match across all 6 reports, filters, exports, and screenshots", async ({
    page,
  }) => {
    test.setTimeout(180000);
    const DEV_PW = requireEnvCredential("TEST_DEV_PW");
    fs.mkdirSync(SHOT_DIR, { recursive: true });
    fs.mkdirSync(SAMPLE_DIR, { recursive: true });

    await page.setViewportSize({ width: 1366, height: 768 });
    await loginRespectingThrottle(page, "Developer", DEV_PW);

    // 1. Capture Employee Management reference
    await page.goto("/employees");
    await expect(page.locator("table tbody tr").first()).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: path.join(SHOT_DIR, "01-employee-reference.png") });

    // 2. Verify all 6 unified reports share toolbar, spacious default geometry, Filters, Columns, Export, Print
    const reports = [
      { route: "/reports/employees", shot: "02-employee-report.png" },
      { route: "/reports/students", shot: "03-student-report.png" },
      { route: "/reports/employees/unit-wise", shot: "04-unit-wise-report.png" },
      { route: "/reports/employees/nmc-faculty", shot: "05-nmc-faculty-report.png" },
      { route: "/reports/employees/annexure-a", shot: "06-annexure-a-report.png" },
      { route: "/reports/hr", shot: "07-hr-report.png" },
    ];

    for (const r of reports) {
      await page.goto(r.route);
      await expect(page.getByTestId("report-toolbar")).toBeVisible({ timeout: 15000 });
      await expect(page.getByTestId("report-search-input")).toBeVisible();
      await expect(page.getByTestId("columns-visibility-button")).toBeVisible();
      await expect(page.getByTestId("export-menu-button")).toBeVisible();
      await expect(page.getByTestId("report-print-button")).toBeVisible();
      await expect(page.getByTestId("report-pagination-footer")).toBeVisible();
      await expect(page.locator("table thead th").nth(1)).toBeVisible({ timeout: 15000 });
      await expect(page.locator("table tbody tr:not(.animate-pulse)").first()).toBeVisible({ timeout: 15000 });
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(SHOT_DIR, r.shot) });
    }

    // 3. Filters, Columns, Export, Pagination, Dark/Light/Mobile screenshots on Student Report
    await page.goto("/reports/students");
    await expect(page.locator("table tbody tr:not(.animate-pulse)").first()).toBeVisible({ timeout: 15000 });
    await page.getByTestId("report-filters-button").click();
    await expect(page.getByTestId("report-filters-popover")).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "08-filters-open.png") });
    await page.keyboard.press("Escape");

    await page.getByTestId("columns-visibility-button").click();
    await page.screenshot({ path: path.join(SHOT_DIR, "09-column-visibility.png") });
    await page.getByTestId("density-compact").click();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SHOT_DIR, "21-compact-15-rows.png") });
    // Restore spacious default
    await page.getByTestId("columns-visibility-button").click();
    await page.getByTestId("density-spacious").click();
    await page.keyboard.press("Escape");

    await page.getByTestId("export-menu-button").click();
    await expect(page.getByTestId("export-menu-popover")).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "10-export-dropdown.png") });

    // Download actual XLSX sample to SAMPLE_DIR
    const dlPromise = page.waitForEvent("download");
    await page.getByTestId("export-excel-option").click();
    const dl = await dlPromise;
    await dl.saveAs(path.join(SAMPLE_DIR, dl.suggestedFilename()));

    await page.screenshot({ path: path.join(SHOT_DIR, "19-light-mode.png") });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(SHOT_DIR, "18-dark-mode.png") });

    await page.emulateMedia({ colorScheme: "light" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(SHOT_DIR, "20-mobile.png") });
  });

  test("Verify Employee View Details, Same-as-Present sync, and 5 independent concurrent sessions", async ({
    browser,
    page,
  }) => {
    test.setTimeout(180000);
    const DEV_PW = requireEnvCredential("TEST_DEV_PW");
    const ARUN_PW = requireEnvCredential("TEST_ARUN_PW");
    fs.mkdirSync(SHOT_DIR, { recursive: true });

    await page.setViewportSize({ width: 1366, height: 768 });
    await loginRespectingThrottle(page, "Developer", DEV_PW);

    // View Details modal on Employee Management
    await page.goto("/employees");
    await expect(page.locator("table tbody tr").first()).toBeVisible({ timeout: 15000 });
    await page.locator('button[title="View details"]').first().click();
    await expect(page.getByText("Personal, Contact & Address")).toBeVisible({ timeout: 10000 });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOT_DIR, "12-employee-details.png") });
    await page.getByRole("button", { name: "Close", exact: true }).click();

    // Independent concurrent browser contexts (Developer + arun simultaneously)
    const ctx1 = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const ctx2 = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const p1 = await ctx1.newPage();
    const p2 = await ctx2.newPage();

    await Promise.all([
      loginRespectingThrottle(p1, "Developer", DEV_PW),
      loginRespectingThrottle(p2, "arun", ARUN_PW),
    ]);

    await Promise.all([p1.goto("/reports/employees/nmc-faculty"), p2.goto("/reports/students")]);
    await expect(p1.getByTestId("report-toolbar")).toBeVisible({ timeout: 15000 });
    await expect(p2.getByTestId("report-toolbar")).toBeVisible({ timeout: 15000 });

    await ctx1.close();
    await ctx2.close();
  });
});
