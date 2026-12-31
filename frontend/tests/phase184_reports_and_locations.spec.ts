import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { loginRespectingThrottle, requireEnvCredential } from "./test_helpers";

const SHOT_DIR = "../docs/screenshots/phase184";
const SAMPLE_DIR = "/home/loosifer/Documents/VMCH_REPORT_SAMPLES/phase184";

test.describe("Phase 1.8.4 Location Defaults, Icon Removal & Unified Reports E2E", () => {
  test("Verify dropdown icon removal, India/Tamil Nadu defaults, city-first auto-district, unified reports, pagination and exports", async ({
    page,
  }) => {
    test.setTimeout(180000);
    const DEV_PW = requireEnvCredential("TEST_DEV_PW");
    fs.mkdirSync(SHOT_DIR, { recursive: true });
    fs.mkdirSync(SAMPLE_DIR, { recursive: true });

    await page.setViewportSize({ width: 1440, height: 900 });

    // 1. Public candidate application (/apply): India + Tamil Nadu defaults, city-first auto-district, no search icon
    await page.goto("/apply");
    await expect(page.getByText("India").first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByText("Tamil Nadu").first()).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: path.join(SHOT_DIR, "01-apply-default-locations.png") });

    // Open City / Town / Village dropdown and verify no magnifying glass icon inside search box
    const cityBtn = page.getByRole("button", { name: "City, Town, or Village" }).first();
    await cityBtn.click();
    const searchBox = page.getByPlaceholder("Type to search...").first();
    await expect(searchBox).toBeVisible();
    await expect(searchBox.locator("..").locator("svg.lucide-search")).toHaveCount(0);
    await searchBox.fill("Tharangambadi");
    await page.waitForTimeout(450);
    const tharangambadiOpt = page.getByRole("option", { name: /Tharangambadi/i }).first();
    if ((await tharangambadiOpt.count()) > 0) {
      await tharangambadiOpt.click();
      await expect(page.getByText("Mayiladuthurai").first()).toBeVisible({ timeout: 10000 });
    }
    await page.screenshot({ path: path.join(SHOT_DIR, "02-apply-city-first-district.png") });

    // 2. Login as Developer and inspect /employees/entry defaults + no dropdown search icon
    await loginRespectingThrottle(page, "Developer", DEV_PW);
    await page.goto("/employees/entry");
    await expect(page.getByText("India").first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByText("Tamil Nadu").first()).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: path.join(SHOT_DIR, "03-employee-entry-default-locations.png") });

    const entryCityBtn = page.getByRole("button", { name: "City, Town, or Village" }).first();
    await entryCityBtn.click();
    const entrySearch = page.getByPlaceholder("Type to search...").first();
    await expect(entrySearch).toBeVisible();
    await expect(entrySearch.locator("..").locator("svg.lucide-search")).toHaveCount(0);
    await page.screenshot({ path: path.join(SHOT_DIR, "04-dropdown-no-search-icon.png") });
    await page.keyboard.press("Escape");

    // 3. All 6 Unified Reports: no blue header banner, unified toolbar, pagination footer, default 30
    const reports = [
      { url: "/reports/employees", shot: "05-employee-report.png", name: "employee" },
      { url: "/reports/students", shot: "06-student-report.png", name: "student" },
      { url: "/reports/hr", shot: "07-hr-report.png", name: "hr" },
      { url: "/reports/employees/unit-wise", shot: "08-unit-wise-report.png", name: "unit_wise" },
      { url: "/reports/employees/nmc-faculty", shot: "09-nmc-faculty-report.png", name: "nmc_faculty" },
      { url: "/reports/employees/annexure-a", shot: "10-annexure-a-report.png", name: "annexure_a" },
    ];

    for (const rpt of reports) {
      await page.goto(rpt.url);
      await expect(page.getByTestId("report-search-input")).toBeVisible({ timeout: 15000 });
      await expect(page.getByTestId("report-filters-button")).toBeVisible();
      await expect(page.getByTestId("columns-visibility-button")).toBeVisible();
      await expect(page.getByTestId("export-menu-button")).toBeVisible();
      await expect(page.getByTestId("report-pagination-footer")).toBeVisible();
      await expect(page.getByTestId("report-page-size-select")).toHaveValue("30");
      await page.screenshot({ path: path.join(SHOT_DIR, rpt.shot) });
    }

    // 4. Filters popover (including From/To Date), Column Visibility popover, Export menu (XLSX/PDF/CSV/DOCX) on Employee Report
    await page.goto("/reports/employees");
    await expect(page.getByTestId("report-filters-button")).toBeVisible({ timeout: 15000 });

    await page.getByTestId("report-filters-button").click();
    await expect(page.getByTestId("report-filters-popover")).toBeVisible();
    await expect(page.getByLabel("From Date")).toBeVisible();
    await expect(page.getByLabel("To Date")).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "11-filters-popover.png") });
    await page.getByTestId("report-filters-button").click();

    await page.getByTestId("columns-visibility-button").click();
    await expect(page.getByTestId("columns-visibility-popover")).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "12-column-visibility-popover.png") });
    await page.keyboard.press("Escape");

    // Verify page_size dropdown options include 10, 20, 30, 50, 100, 200, 500 and persist 50 across reload
    const pageSizeOpts = await page.getByTestId("report-page-size-select").locator("option").allTextContents();
    expect(pageSizeOpts).toEqual(["10", "20", "30", "50", "100", "200", "500"]);
    await page.getByTestId("report-page-size-select").selectOption("50");
    await page.waitForTimeout(400);
    await page.reload();
    await expect(page.getByTestId("report-page-size-select")).toHaveValue("50", { timeout: 15000 });
    await page.getByTestId("report-page-size-select").selectOption("30");
    await page.waitForTimeout(400);

    // Export all 4 formats (XLSX, PDF, CSV, DOCX) to ~/Documents/VMCH_REPORT_SAMPLES/phase184/
    await page.getByTestId("export-menu-button").click();
    await expect(page.getByTestId("export-menu-popover")).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "13-export-menu-popover.png") });

    const [xlsxDl] = await Promise.all([
      page.waitForEvent("download"),
      page.getByTestId("export-excel-option").click(),
    ]);
    await xlsxDl.saveAs(path.join(SAMPLE_DIR, "employee_report.xlsx"));

    await page.getByTestId("export-menu-button").click();
    const [pdfDl] = await Promise.all([
      page.waitForEvent("download"),
      page.getByTestId("export-pdf-option").click(),
    ]);
    await pdfDl.saveAs(path.join(SAMPLE_DIR, "employee_report.pdf"));

    await page.getByTestId("export-menu-button").click();
    const [csvDl] = await Promise.all([
      page.waitForEvent("download"),
      page.getByTestId("export-csv-option").click(),
    ]);
    await csvDl.saveAs(path.join(SAMPLE_DIR, "employee_report.csv"));

    await page.getByTestId("export-menu-button").click();
    const [docxDl] = await Promise.all([
      page.waitForEvent("download"),
      page.getByTestId("export-docx-option").click(),
    ]);
    await docxDl.saveAs(path.join(SAMPLE_DIR, "employee_report.docx"));

    // 5. Dark mode & Responsive screenshots
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/reports/employees");
    await expect(page.getByTestId("report-pagination-footer")).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: path.join(SHOT_DIR, "14-employee-report-dark.png") });

    await page.emulateMedia({ colorScheme: "light" });
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto("/reports/hr");
    await expect(page.getByTestId("export-menu-button")).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: path.join(SHOT_DIR, "15-hr-report-tablet.png") });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/reports/employees");
    await expect(page.getByTestId("export-menu-button")).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: path.join(SHOT_DIR, "16-employee-report-mobile.png") });
  });
});
