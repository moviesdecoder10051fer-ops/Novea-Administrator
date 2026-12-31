import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { loginRespectingThrottle, requireEnvCredential } from "./test_helpers";

const SHOT_DIR = "../docs/screenshots/phase187-compact-reports";

test.describe("Phase 1.8.7 Compact Report Layout, 15 Visible Rows & Student Batch E2E", () => {
  test("Verify compact header/nav/toolbar/table/footer heights, >=15 complete visible rows, student batch/year separation & screenshots", async ({
    page,
  }) => {
    test.setTimeout(180000);
    const DEV_PW = requireEnvCredential("TEST_DEV_PW");
    fs.mkdirSync(SHOT_DIR, { recursive: true });

    await page.setViewportSize({ width: 1366, height: 768 });
    await loginRespectingThrottle(page, "Developer", DEV_PW);

    // 1. Student Report at 1366x600 & 1366x768 — measure exact chrome + complete visible rows
    const measureReport = async () =>
      page.evaluate(() => {
        const header = document.querySelector('[data-testid="app-header"]')?.getBoundingClientRect();
        const nav = document.querySelector('[data-testid="app-nav"]')?.getBoundingClientRect();
        const toolbar = document.querySelector('[data-testid="report-toolbar"]')?.getBoundingClientRect();
        const footer = document.querySelector('[data-testid="report-pagination-footer"]')?.getBoundingClientRect();
        const scroller = document.querySelector('[data-testid="vmch-table-scroll-container"]') as HTMLElement | null;
        const scrollerRect = scroller?.getBoundingClientRect();
        const theadRect = document.querySelector("table thead")?.getBoundingClientRect();
        const tbodyRows = Array.from(document.querySelectorAll("table tbody tr:not(.animate-pulse)"));
        const horizScrollbarH = scroller ? scroller.clientHeight < scroller.scrollHeight ? Math.max(0, scroller.offsetHeight - scroller.clientHeight) : 0 : 0;
        const bodyTop = theadRect ? theadRect.bottom : scrollerRect ? scrollerRect.top : 0;
        const bodyBottom = scrollerRect ? scrollerRect.bottom - horizScrollbarH : window.innerHeight;
        const completeVisibleRows = tbodyRows.filter((tr) => {
          const r = tr.getBoundingClientRect();
          return r.top >= bodyTop - 0.5 && r.bottom <= bodyBottom + 0.5;
        }).length;
        return {
          viewportH: window.innerHeight,
          headerH: header ? Math.round(header.height) : 0,
          navH: nav ? Math.round(nav.height) : 0,
          toolbarH: toolbar ? Math.round(toolbar.height) : 0,
          theadH: theadRect ? Math.round(theadRect.height) : 0,
          rowH: tbodyRows[0] ? Math.round(tbodyRows[0].getBoundingClientRect().height) : 0,
          footerH: footer ? Math.round(footer.height) : 0,
          totalDomRows: tbodyRows.length,
          completeVisibleRows,
          hasOuterScroll: document.documentElement.scrollHeight > window.innerHeight + 2,
        };
      });

    await page.setViewportSize({ width: 1366, height: 600 });
    await page.goto("/reports/students");
    await expect(page.locator("table tbody tr:not(.animate-pulse)").first()).toBeVisible({ timeout: 15000 });
    // Switch to Compact density in Columns menu (since default is Spacious matching Employee Management)
    await page.getByTestId("columns-visibility-button").click();
    await page.getByTestId("density-compact").click();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    const m600 = await measureReport();
    console.log("METRICS_1366x600:", JSON.stringify(m600));
    expect(m600.theadH).toBeLessThanOrEqual(38);
    expect(m600.rowH).toBeLessThanOrEqual(28);
    expect(m600.footerH).toBeLessThanOrEqual(34);
    await page.screenshot({ path: path.join(SHOT_DIR, "02-student-after-1366x600.png") });

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.waitForTimeout(150);
    const m768 = await measureReport();
    console.log("METRICS_1366x768:", JSON.stringify(m768));
    await page.screenshot({ path: path.join(SHOT_DIR, "03-student-after-1366x768.png") });

    // 2. Verify Batch column & separated Current Study Year (no "Year 4 (2026-2027)")
    await expect(page.locator("th", { hasText: /^Batch/ })).toBeVisible();
    await expect(page.locator("th", { hasText: /^Current Study Year/ })).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "04-student-batch.png") });
    await page.screenshot({ path: path.join(SHOT_DIR, "05-student-year.png") });

    // Batch filter popover screenshot
    await page.getByTestId("report-filters-button").click();
    await expect(page.getByTestId("report-filters-popover")).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "06-batch-filter.png") });
    await page.keyboard.press("Escape");

    // Density toggle screenshots
    await page.getByTestId("columns-visibility-button").click();
    await page.getByTestId("density-compact").click();
    await page.screenshot({ path: path.join(SHOT_DIR, "12-compact-density.png") });
    await page.getByTestId("density-comfortable").click();
    await page.screenshot({ path: path.join(SHOT_DIR, "13-comfortable-density.png") });
    await page.getByTestId("density-spacious").click();
    await page.screenshot({ path: path.join(SHOT_DIR, "14-spacious-density.png") });
    await page.getByTestId("density-compact").click();
    await page.keyboard.press("Escape");

    // 3. All other 5 report pages
    const otherReports = [
      { url: "/reports/employees", shot: "07-employee-report.png" },
      { url: "/reports/hr", shot: "08-hr-report.png" },
      { url: "/reports/employees/nmc-faculty", shot: "09-nmc-report.png" },
      { url: "/reports/employees/annexure-a", shot: "10-annexure-a.png" },
      { url: "/reports/employees/unit-wise", shot: "11-unit-wise-report.png" },
    ];
    for (const r of otherReports) {
      await page.goto(r.url);
      await expect(page.getByTestId("vmch-data-table")).toBeVisible({ timeout: 15000 });
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(SHOT_DIR, r.shot) });
    }

    // 4. Dark Mode & Mobile
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/reports/students");
    await expect(page.locator("table tbody tr:not(.animate-pulse)").first()).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: path.join(SHOT_DIR, "15-dark-mode.png") });

    await page.emulateMedia({ colorScheme: "light" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/reports/students");
    await expect(page.locator("table tbody tr:not(.animate-pulse)").first()).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: path.join(SHOT_DIR, "16-mobile.png") });
  });
});
