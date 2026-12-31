import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { loginRespectingThrottle, requireEnvCredential } from "./test_helpers";

const SHOT_DIR = "../docs/screenshots/phase189";
const SAMPLE_DIR = path.join(process.env.HOME || "/tmp", "Documents/VMCH_REPORT_SAMPLES/phase189");

test.describe("Phase 1.8.9 Report Visual Acceptance (1366x768 & 1920x1080) & Exports", () => {
  test("Capture 1366x768 and 1920x1080 across Employee Management and all 6 reports + verify exports", async ({
    page,
  }) => {
    test.setTimeout(180000);
    const DEV_PW = requireEnvCredential("TEST_DEV_PW");
    fs.mkdirSync(SHOT_DIR, { recursive: true });
    fs.mkdirSync(SAMPLE_DIR, { recursive: true });

    await page.setViewportSize({ width: 1366, height: 768 });
    await loginRespectingThrottle(page, "Developer", DEV_PW);

    const routes = [
      { url: "/employees", name: "01-employees" },
      { url: "/reports/employees", name: "02-employee-report" },
      { url: "/reports/students", name: "03-student-report" },
      { url: "/reports/employees/unit-wise", name: "04-unit-wise" },
      { url: "/reports/employees/nmc-faculty", name: "05-nmc-faculty" },
      { url: "/reports/employees/annexure-a", name: "06-annexure-a" },
      { url: "/reports/hr", name: "07-hr-report" },
    ];

    for (const r of routes) {
      await page.setViewportSize({ width: 1366, height: 768 });
      await page.goto(r.url);
      await expect(page.locator("table thead th").nth(1)).toBeVisible({ timeout: 15000 });
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(SHOT_DIR, `${r.name}-1366x768.png`) });

      await page.setViewportSize({ width: 1920, height: 1080 });
      await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(SHOT_DIR, `${r.name}-1920x1080.png`) });
    }

    // Export XLSX, PDF, CSV, DOCX samples from Unit-wise Report
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto("/reports/employees/unit-wise");
    await expect(page.locator("table thead th").nth(1)).toBeVisible({ timeout: 15000 });

    for (const btnId of ["export-excel-option", "export-pdf-option", "export-csv-option", "export-docx-option"]) {
      await page.getByTestId("export-menu-button").click();
      const dlPromise = page.waitForEvent("download");
      await page.getByTestId(btnId).click();
      const dl = await dlPromise;
      await dl.saveAs(path.join(SAMPLE_DIR, dl.suggestedFilename()));
    }
  });
});
