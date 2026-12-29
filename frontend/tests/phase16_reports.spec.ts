import { expect, test } from "@playwright/test";

const DEV_PW = process.env.TEST_DEV_PW || "";

test.describe("Phase 1.6 Reports Module & Attendance E2E", () => {
  test.skip(!DEV_PW, "TEST_DEV_PW env var is required");

  test("Reports dashboard, Unit-wise / NMC Faculty / Annexure A Excel preview, tabs, zoom, history, attendance, and responsive screenshots", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/login");
    await page.fill("#username", "Developer");
    await page.fill("#password", DEV_PW);
    await page.click('button[type="submit"]');
    await page.waitForURL("**/dashboard");

    // 1. Reports Dashboard
    await page.goto("/reports");
    await expect(page.getByRole("heading", { name: "REPORTS", exact: true })).toBeVisible();
    await page.screenshot({ path: "../docs/screenshots/phase16-reports/01-reports-dashboard.png" });

    // 2. Unit-wise Report + Excel Worksheet Preview
    await page.goto("/reports/employees/unit-wise");
    await expect(page.getByText("Unit-wise faculty and Senior Resident details:")).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: "../docs/screenshots/phase16-reports/05-unit-wise-excel-preview.png" });

    // 3. Switch to NMC Faculty & Annexure A via tabs / routes
    await page.goto("/reports/employees/nmc-faculty");
    await expect(page.getByText("VINAYAKA MISSIONS MEDICAL COLLEGE - KARAIKAL")).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: "../docs/screenshots/phase16-reports/06-nmc-faculty-excel-preview.png" });

    await page.goto("/reports/employees/annexure-a");
    await expect(page.getByText("ANNEXURE - A")).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: "../docs/screenshots/phase16-reports/07-annexure-a-excel-preview.png" });

    // Test Excel Preview (All 3 Sheets) + worksheet tab switching
    await page.click('button:has-text("Excel Preview (All 3 Sheets)")');
    await page.click('button:has-text("NMC Faculty")');
    await expect(page.getByText("LIST OF FULLTIME FACULTIES WORKING AS PER NMC")).toBeVisible();
    await page.screenshot({ path: "../docs/screenshots/phase16-reports/08-excel-worksheet-tabs.png" });

    // 4. Attendance Management
    await page.goto("/employees/attendance");
    await expect(page.getByText("Employee Attendance Management")).toBeVisible();
    await page.screenshot({ path: "../docs/screenshots/phase16-reports/10-attendance-management.png" });

    // 5. Report History
    await page.goto("/reports/history");
    await expect(page.getByText("Report Generation History")).toBeVisible();
    await page.screenshot({ path: "../docs/screenshots/phase16-reports/15-report-history.png" });

    // 6. Tablet & Mobile responsive screenshots on Reports
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto("/reports/employees/unit-wise");
    await expect(page.getByText("Unit-wise faculty and Senior Resident details:")).toBeVisible();
    await page.screenshot({ path: "../docs/screenshots/phase16-reports/17-tablet-report-preview.png" });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: "../docs/screenshots/phase16-reports/16-mobile-report-preview.png" });
  });
});
