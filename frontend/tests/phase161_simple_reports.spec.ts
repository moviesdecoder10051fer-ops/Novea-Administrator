import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const DEV_PW = process.env.TEST_DEV_PW || "";
const SHOT_DIR = "../docs/screenshots/phase161-simple-reports";
const SAMPLE_DIR = "/home/loosifer/Documents/VMCH_REPORT_SAMPLES/phase161";

test.describe("Phase 1.6.1 Simplified Report Module E2E", () => {
  test.skip(!DEV_PW, "TEST_DEV_PW env var is required");

  test("Navigation cleanup, single table + column persistence, Excel/PDF downloads, dark/mobile views, and declarations preserved", async ({
    page,
  }) => {
    fs.mkdirSync(SHOT_DIR, { recursive: true });
    fs.mkdirSync(SAMPLE_DIR, { recursive: true });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/login");
    await page.fill("#username", "Developer");
    await page.fill("#password", DEV_PW);
    await page.click('button[type="submit"]');
    await page.waitForURL("**/dashboard");

    // 1. Navigation cleanup verification
    await page.getByRole("button", { name: "Employee Management" }).hover();
    await expect(page.getByRole("link", { name: "Manage Employees" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Employee Declarations" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Employee Report" })).toHaveCount(0);

    await page.getByRole("button", { name: "Reports" }).hover();
    for (const label of [
      "Employee Report",
      "Student Report",
      "Unit-wise Faculty Report",
      "NMC Full-Time Faculty Report",
      "Annexure A",
      "HR Report",
    ]) {
      await expect(page.getByRole("link", { name: label })).toBeVisible();
    }
    await expect(page.getByRole("link", { name: "Report History" })).toHaveCount(0);
    await page.screenshot({ path: `${SHOT_DIR}/01-reports-navigation.png` });

    // 2. Unit-wise Faculty Report + Columns persistence + actual Excel & PDF downloads
    await page.goto("/reports/employees/unit-wise");
    await expect(page.getByRole("heading", { name: "Unit-wise Faculty & Senior Resident Report" })).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByRole("button", { name: "Export Excel" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Export PDF" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Excel Preview|Generate Report|Blank Template/i })).toHaveCount(0);
    await page.screenshot({ path: `${SHOT_DIR}/02-unit-wise-simple.png` });

    // Open Columns popover and ensure default 10/10 before testing toggle
    await page.getByTestId("columns-visibility-button").click();
    await expect(page.getByTestId("columns-visibility-popover")).toBeVisible();
    await page.getByRole("button", { name: "Restore Defaults" }).click();
    await expect(page.getByTestId("columns-visibility-button")).toContainText("10/10");
    await page.screenshot({ path: `${SHOT_DIR}/03-columns-popover.png` });
    const [prefPutRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes("/preferences/unit_wise_faculty_report") &&
          res.request().method() === "PUT" &&
          res.status() === 200
      ),
      page.getByTestId("columns-visibility-popover").getByText("Signature", { exact: true }).click(),
    ]);
    expect(prefPutRes.status()).toBe(200);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("columns-visibility-button")).toContainText("9/10");

    // Reload and verify DB persistence
    await page.reload();
    await expect(page.getByTestId("columns-visibility-button")).toContainText("9/10", { timeout: 15000 });

    // Export Excel & PDF (downloads)
    const [xlsxDownload] = await Promise.all([
      page.waitForEvent("download"),
      page.getByTestId("export-excel-button").click(),
    ]);
    await xlsxDownload.saveAs(path.join(SAMPLE_DIR, "unit_wise_report.xlsx"));

    const [pdfDownload] = await Promise.all([
      page.waitForEvent("download"),
      page.getByTestId("export-pdf-button").click(),
    ]);
    await pdfDownload.saveAs(path.join(SAMPLE_DIR, "unit_wise_report.pdf"));

    // Restore default columns
    await page.getByTestId("columns-visibility-button").click();
    await page.getByRole("button", { name: "Restore Defaults" }).click();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("columns-visibility-button")).toContainText("10/10");

    // 3. NMC Faculty, Annexure A, Employee Report, Student Report, HR Report
    await page.goto("/reports/employees/nmc-faculty");
    await expect(page.getByRole("heading", { name: "NMC Full-Time Faculty Report" })).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: `${SHOT_DIR}/04-nmc-faculty-simple.png` });

    await page.goto("/reports/employees/annexure-a");
    await expect(page.getByRole("heading", { name: "Annexure A — NMC TEQ Report" })).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: `${SHOT_DIR}/05-annexure-a-simple.png` });

    await page.goto("/reports/employees");
    await expect(page.getByRole("heading", { name: "Employee Report" })).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: `${SHOT_DIR}/06-employee-report-simple.png` });

    await page.goto("/reports/students");
    await expect(page.getByRole("heading", { name: "Student Report" })).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: `${SHOT_DIR}/07-student-report-simple.png` });

    await page.goto("/reports/hr");
    await expect(page.getByRole("heading", { name: "HR Report" })).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: `${SHOT_DIR}/08-hr-report-simple.png` });

    // 4. Declarations preserved
    await page.goto("/employees/declarations");
    await expect(page.getByText("Employee Declarations")).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: `${SHOT_DIR}/09-declarations-preserved.png` });

    // 5. Responsive Tablet & Mobile views
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto("/reports/employees/unit-wise");
    await expect(page.getByTestId("export-excel-button")).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: `${SHOT_DIR}/10-unit-wise-tablet.png` });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/reports/employees/unit-wise");
    await expect(page.getByTestId("export-excel-button")).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: `${SHOT_DIR}/11-unit-wise-mobile.png` });
  });
});
