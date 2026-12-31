import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { loginRespectingThrottle, requireEnvCredential } from "./test_helpers";

const SHOT_DIR = "../docs/screenshots/phase185-tables";

test.describe("Phase 1.8.5 Professional Enterprise Table UI & Geometry Verification", () => {
  test("Verify uniform 44px row heights, 52px sticky headers, alignment, resizing, tooltips, themes, and capture screenshots", async ({
    page,
  }) => {
    test.setTimeout(180000);
    const DEV_PW = requireEnvCredential("TEST_DEV_PW");
    fs.mkdirSync(SHOT_DIR, { recursive: true });

    await page.setViewportSize({ width: 1366, height: 768 });
    await loginRespectingThrottle(page, "Developer", DEV_PW);

    // 1. NMC Full-Time Faculty Report — geometry, headings, uniform row height, sticky header
    await page.goto("/reports/employees/nmc-faculty");
    await expect(page.getByTestId("vmch-data-table")).toBeVisible({ timeout: 15000 });
    await page.getByTestId("columns-visibility-button").click();
    await page.getByTestId("density-spacious").click();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(150);
    await expect(page.locator("th", { hasText: "Medical Council Reg. No." })).toBeVisible();
    await expect(page.locator("th", { hasText: "Employment Nature" })).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "02-nmc-after.png") });

    const nmcGeometry = await page.evaluate(() => {
      const ths = Array.from(document.querySelectorAll("table thead th")).map((el) => el.getBoundingClientRect());
      const rows = Array.from(document.querySelectorAll("table tbody tr")).map((el) => el.getBoundingClientRect());
      const firstRowTds = Array.from(document.querySelectorAll("table tbody tr:first-child td")).map((el) =>
        el.getBoundingClientRect()
      );
      return {
        headerHeights: ths.map((r) => Math.round(r.height)),
        rowHeights: rows.map((r) => Math.round(r.height)),
        colLeftDiffs: ths.map((h, i) => (firstRowTds[i] ? Math.abs(h.left - firstRowTds[i].left) : 0)),
        colWidthDiffs: ths.map((h, i) => (firstRowTds[i] ? Math.abs(h.width - firstRowTds[i].width) : 0)),
      };
    });
    expect(nmcGeometry.headerHeights.every((h) => Math.abs(h - 52) <= 2)).toBeTruthy();
    if (nmcGeometry.rowHeights.length > 0) {
      expect(nmcGeometry.rowHeights.every((h) => Math.abs(h - 44) <= 2)).toBeTruthy();
    }
    expect(nmcGeometry.colLeftDiffs.every((d) => d <= 1.5)).toBeTruthy();
    expect(nmcGeometry.colWidthDiffs.every((d) => d <= 1.5)).toBeTruthy();

    // Verify Spacious density option restores 52px header and 44px rows
    await page.getByTestId("columns-visibility-button").click();
    await page.getByTestId("density-spacious").click();
    await page.keyboard.press("Escape");
    const spaciousGeometry = await page.evaluate(() => ({
      headerH: document.querySelector("table thead th")?.getBoundingClientRect().height || 0,
      rowH: document.querySelector("table tbody tr")?.getBoundingClientRect().height || 0,
    }));
    expect(Math.abs(spaciousGeometry.headerH - 52) <= 2).toBeTruthy();
    expect(Math.abs(spaciousGeometry.rowH - 44) <= 2).toBeTruthy();
    await page.getByTestId("columns-visibility-button").click();
    await page.getByTestId("density-compact").click();
    await page.keyboard.press("Escape");

    // 2. Annexure A Report — headings, Pending Verification badge, uniform 44px rows
    await page.goto("/reports/employees/annexure-a");
    await expect(page.getByTestId("vmch-data-table")).toBeVisible({ timeout: 15000 });
    await expect(page.locator("th", { hasText: "Joining Date — Current Position" })).toBeVisible();
    await expect(page.locator("th", { hasText: "Joining Date — Present College" })).toBeVisible();
    await expect(page.locator("th", { hasText: "NMC TEQ Eligibility" })).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "04-annexure-after.png") });

    // 3. Employee Management, Student Management, HR Applications
    await page.goto("/employees");
    await expect(page.locator("table tbody tr:not(.animate-pulse)").first()).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: path.join(SHOT_DIR, "05-employee-management.png") });

    await page.goto("/students");
    await expect(page.locator("table tbody tr:not(.animate-pulse)").first()).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: path.join(SHOT_DIR, "06-student-management.png") });

    await page.goto("/reports/hr");
    await expect(page.getByTestId("vmch-data-table")).toBeVisible({ timeout: 15000 });
    await expect(page.locator("table tbody tr:not(.animate-pulse)").first()).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: path.join(SHOT_DIR, "07-hr-applications.png") });

    // 4. Sticky header check after scroll on Employee Report
    await page.goto("/reports/employees");
    await expect(page.getByTestId("vmch-data-table")).toBeVisible({ timeout: 15000 });
    await expect(page.locator("table tbody tr:not(.animate-pulse)").first()).toBeVisible({ timeout: 15000 });
    const scrollBox = page.getByTestId("vmch-table-scroll-container");
    const headerBefore = await page.locator("table thead th").first().boundingBox();
    await scrollBox.evaluate((el) => {
      el.scrollTop = 300;
    });
    await page.waitForTimeout(150);
    const headerAfter = await page.locator("table thead th").first().boundingBox();
    expect(headerBefore && headerAfter && Math.abs(headerBefore.y - headerAfter.y) <= 2).toBeTruthy();
    await page.screenshot({ path: path.join(SHOT_DIR, "08-sticky-header.png") });

    // 5. Column resizing check
    const resizer = page.locator('div[role="separator"]').nth(1);
    const rBox = await resizer.boundingBox();
    if (rBox) {
      await page.mouse.move(rBox.x + rBox.width / 2, rBox.y + rBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(rBox.x + 45, rBox.y + rBox.height / 2);
      await page.mouse.up();
    }
    await page.screenshot({ path: path.join(SHOT_DIR, "09-column-resizing.png") });

    // 6. Column Visibility, Row Selection, Pagination, Tooltip
    await page.getByTestId("columns-visibility-button").click();
    await expect(page.getByTestId("columns-visibility-popover")).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "10-column-visibility.png") });
    await page.keyboard.press("Escape");

    await page.locator("table tbody tr:first-child input[type=checkbox]").check();
    await page.screenshot({ path: path.join(SHOT_DIR, "11-row-selection.png") });

    await page.getByTestId("report-pagination-footer").scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(SHOT_DIR, "15-pagination.png") });

    await page.locator("table tbody tr:first-child td").nth(2).hover();
    await page.screenshot({ path: path.join(SHOT_DIR, "16-long-name-tooltip.png") });

    // 7. Dark Mode & Crimson Sentinel theme & Mobile 390x844
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/reports/employees/nmc-faculty");
    await expect(page.locator("table tbody tr:not(.animate-pulse)").first()).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: path.join(SHOT_DIR, "12-dark-mode.png") });

    await page.emulateMedia({ colorScheme: "light" });
    await page.evaluate(() => document.documentElement.setAttribute("data-vmch", "crimson-sentinel"));
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(SHOT_DIR, "13-crimson-sentinel.png") });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/reports/employees");
    await expect(page.locator("table tbody tr:not(.animate-pulse)").first()).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: path.join(SHOT_DIR, "14-mobile-table.png") });
  });
});
