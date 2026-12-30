import { expect, test } from "@playwright/test";
import { loginRespectingThrottle, requireEnvCredential } from "./test_helpers";

const ALL_SIX_REPORTS = [
  { url: "/reports/employees", heading: "Employee Report" },
  { url: "/reports/students", heading: "Student Report" },
  { url: "/reports/employees/unit-wise", heading: "Unit-wise Faculty & Senior Resident Report" },
  { url: "/reports/employees/nmc-faculty", heading: "NMC Full-Time Faculty Report" },
  { url: "/reports/employees/annexure-a", heading: "Annexure A — NMC TEQ Report" },
  { url: "/reports/hr", heading: "HR Report" },
];

test.describe("Phase 1.6 / 1.6.1 Simplified Reports Module & Attendance E2E", () => {
  test("All 6 reports, single clean table, column visibility, exports, attendance, and responsive layouts", async ({
    page,
  }) => {
    test.setTimeout(120000);
    const DEV_PW = requireEnvCredential("TEST_DEV_PW");

    await page.setViewportSize({ width: 1440, height: 900 });
    await loginRespectingThrottle(page, "Developer", DEV_PW);

    // 1. /reports index shows the 6 direct report links
    await page.goto("/reports");
    await expect(page.getByRole("heading", { name: "Reports", exact: true })).toBeVisible();
    for (const label of [
      "Employee Report",
      "Student Report",
      "Unit-wise Faculty Report",
      "NMC Full-Time Faculty Report",
      "Annexure A",
      "HR Report",
    ]) {
      await expect(page.getByRole("link", { name: label }).first()).toBeVisible();
    }

    // 2. Verify all 6 report pages follow the unified Phase 1.8.4 toolbar & pagination contract
    for (const rpt of ALL_SIX_REPORTS) {
      await page.goto(rpt.url);
      await expect(page.getByTestId("report-search-input")).toBeVisible({ timeout: 15000 });
      await expect(page.getByTestId("report-filters-button")).toBeVisible();
      await expect(page.getByTestId("columns-visibility-button")).toBeVisible();
      await expect(page.getByTestId("export-menu-button")).toBeVisible();
      await expect(page.getByTestId("report-pagination-footer")).toBeVisible();
      await expect(page.locator("table")).toHaveCount(1);
      await expect(
        page.getByRole("button", { name: /Excel Preview|Generate Report|Blank Template|All 3 Sheets/i })
      ).toHaveCount(0);
    }

    // 3. Verify visible-column Excel & PDF export on Unit-wise Faculty Report
    await page.goto("/reports/employees/unit-wise");
    await expect(page.getByTestId("export-menu-button")).toBeEnabled({ timeout: 15000 });

    await page.getByTestId("export-menu-button").click();
    const [xlsxDl] = await Promise.all([
      page.waitForEvent("download"),
      page.getByTestId("export-excel-option").click(),
    ]);
    expect(xlsxDl.suggestedFilename()).toContain(".xlsx");

    await page.getByTestId("export-menu-button").click();
    const [pdfDl] = await Promise.all([
      page.waitForEvent("download"),
      page.getByTestId("export-pdf-option").click(),
    ]);
    expect(pdfDl.suggestedFilename()).toContain(".pdf");

    // 4. Attendance Management preserved
    await page.goto("/employees/attendance");
    await expect(page.getByText("Employee Attendance Management")).toBeVisible();

    // 5. Tablet & Mobile responsive checks
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto("/reports/employees/unit-wise");
    await expect(page.getByTestId("export-menu-button")).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByTestId("columns-visibility-button")).toBeVisible();
  });
});
