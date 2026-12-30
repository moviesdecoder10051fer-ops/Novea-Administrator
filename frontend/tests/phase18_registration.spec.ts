import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { loginRespectingThrottle, requireEnvCredential } from "./test_helpers";

const SHOT_DIR = "../docs/screenshots/phase18-employee";
const COMPACT_DIR = "../docs/screenshots/phase181-compact";

test.describe("Phase 1.8 / 1.8.1 Five-Step Employee Registration, Inline Layout & Validation", () => {
  test("Compact inline UI, Title+FirstName, single-letter LastName, segmented DOB, drafts, PDF & 1366x768 screenshots", async ({
    page,
  }) => {
    test.setTimeout(150000);
    const DEV_PW = requireEnvCredential("TEST_DEV_PW");
    fs.mkdirSync(SHOT_DIR, { recursive: true });
    fs.mkdirSync(COMPACT_DIR, { recursive: true });

    await page.setViewportSize({ width: 1366, height: 768 });
    await loginRespectingThrottle(page, "Developer", DEV_PW);

    await page.goto("/employees/entry");
    await expect(page.getByTestId("step-tab-1")).toBeVisible();
    await expect(page.getByText("Section A — Personal Information")).toBeVisible();
    // Red-marked breadcrumb & banner removed
    await expect(page.getByText("Home > Employee Management")).toHaveCount(0);
    await expect(page.getByTestId("drafts-count-btn")).toBeVisible();

    // 1. Title + First Name connected group & single-letter Last Name
    await page.getByTestId("title-select").selectOption("Dr.");
    await page.fill("#emp-first-name", "Arun123");
    await expect(page.locator('p[role="alert"]').first()).toBeVisible();
    await page.fill("#emp-first-name", "Arun");
    await page.fill("#emp-last-name", "A");
    await expect(page.locator('p[role="alert"]')).toHaveCount(0);

    // 2. Segmented DOB validation: invalid 29/02/2025 rejected, valid 14/05/1990 accepted + Age
    await page.getByLabel("DOB Day").fill("29");
    await page.getByLabel("DOB Month").fill("02");
    await page.getByLabel("DOB Year").fill("2025");
    await expect(page.getByText(/not a valid calendar date/i)).toBeVisible();

    await page.getByLabel("DOB Day").fill("14");
    await page.getByLabel("DOB Month").fill("05");
    await page.getByLabel("DOB Year").fill("1990");
    await expect(page.getByLabel("Calculated Age")).toHaveValue(/^\d+$/);
    await page.screenshot({ path: path.join(COMPACT_DIR, "01-after-1366x768.png") });
    await page.screenshot({ path: path.join(SHOT_DIR, "01-personal-details.png") });

    // Save Draft -> updates Drafts (N) count
    await page.getByTestId("save-draft-btn").click();
    await expect(page.getByText(/DRF-/).first()).toBeVisible({ timeout: 10000 });

    // Page 2 — Profession, Qualifications & Experience
    await page.getByTestId("wizard-next-btn").click();
    await expect(page.getByText("Section A — Professional Information")).toBeVisible();
    await page.getByRole("button", { name: "Add Qualification" }).click();
    await page.screenshot({ path: path.join(SHOT_DIR, "03-profession-qualification.png") });

    // Page 3 — Current Designation & Promotion
    await page.getByTestId("wizard-next-btn").click();
    await expect(page.getByText("Section A — Current Employment")).toBeVisible();
    const deptSelect = page.locator("#emp-department");
    const firstDeptVal = await deptSelect.locator("option").nth(1).getAttribute("value");
    if (firstDeptVal) await deptSelect.selectOption(firstDeptVal);
    const desigSelect = page.locator("#emp-designation");
    const firstDesigVal = await desigSelect.locator("option").nth(1).getAttribute("value");
    if (firstDesigVal) await desigSelect.selectOption(firstDesigVal);

    await page.getByLabel("College Joining Day").fill("15");
    await page.getByLabel("College Joining Month").fill("06");
    await page.getByLabel("College Joining Year").fill("2022");
    await page.screenshot({ path: path.join(SHOT_DIR, "05-current-designation.png") });

    // Page 4 — Documents & Photo
    await page.getByTestId("wizard-next-btn").click();
    await expect(page.getByText("Profile Photograph (Passport Size 35×45mm)")).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "08-document-checklist.png") });

    // Page 5 — Summary & Draft PDF
    await page.getByTestId("wizard-next-btn").click();
    await expect(page.getByText("Verification Summary")).toBeVisible();
    await expect(page.locator('iframe[title="Faculty SR Tutor Declaration A4 PDF Preview"]')).toBeVisible({
      timeout: 15000,
    });
    await page.screenshot({ path: path.join(SHOT_DIR, "09-summary-draft-pdf.png") });

    // Mobile responsive check (390x844, no horizontal overflow)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId("step-tab-1").click();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);
    await page.screenshot({ path: path.join(COMPACT_DIR, "03-after-mobile-390x844.png") });
  });
});
