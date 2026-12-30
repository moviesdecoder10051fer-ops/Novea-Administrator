import { expect, test } from "@playwright/test";

const DEV_PW = process.env.TEST_DEV_PW || "Dev@2026";
const DIR = "../docs/screenshots/phase183";

test.describe("Phase 1.8.3 Unified Public Application, QR Codes & Experience Validation", () => {
  test("Public 5-step application, experience date validation, tracking, and HR QR modal", async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto("/apply");

    await expect(page.getByText("Recruitment Portal")).toBeVisible();
    await expect(page.getByText("NOVEA")).toBeVisible();

    // Step 1 — Personal Details
    await page.getByLabel("Title").selectOption("Dr.");
    await page.getByLabel("First Name").fill("Divya");
    await page.getByPlaceholder("Surname / Initial").fill("K");
    await page.getByLabel("DOB Day").fill("14");
    await page.getByLabel("DOB Month").fill("05");
    await page.getByLabel("DOB Year").fill("1990");
    await page.getByPlaceholder("10-digit mobile").first().fill(`9${String(Date.now()).slice(-9)}`);
    await page.screenshot({ path: `${DIR}/01-public-personal-details.png` });

    // Languages Known
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await page.getByRole("button", { name: "Add language" }).click();
    await page.getByPlaceholder("Type to search...").fill("Tamil");
    await page.getByRole("option", { name: "Tamil", exact: true }).click();
    await page.screenshot({ path: `${DIR}/03-public-languages.png` });

    // Cascading Location: Present Address
    await page.locator("#apply-present-country").click();
    await page.getByPlaceholder("Type to search...").fill("India");
    await page.getByRole("option", { name: /^India/ }).first().click();
    await page.locator("#apply-present-state").click();
    await page.getByPlaceholder("Type to search...").fill("Puducherry");
    await page.getByRole("option", { name: /Puducherry/ }).first().click();
    await page.locator("#apply-present-district").click();
    await page.getByPlaceholder("Type to search...").fill("Karaikal");
    await page.getByRole("option", { name: /Karaikal/ }).first().click();
    await page.locator("#apply-present-city").click();
    await page.getByPlaceholder("Type to search...").fill("Karaikal");
    await page.getByRole("option", { name: /Karaikal/ }).first().click();
    await page.screenshot({ path: `${DIR}/02-public-location-dropdown.png` });

    // Step 2 — Qualification & Experience
    await page.getByTestId("apply-next-btn").click();
    await page.locator("#apply-qual-select").click();
    await page.getByPlaceholder("Type to search...").fill("MD");
    await page.getByRole("option", { name: "MD", exact: true }).click();
    await page.screenshot({ path: `${DIR}/04-public-qualifications.png` });

    await page.getByRole("radio", { name: "Experienced" }).check();
    await page.getByTestId("add-teaching-exp-btn").click();
    await page.locator("#exp-institution-select").click();
    await page.getByPlaceholder("Type to search...").fill("Vinayaka");
    await page.getByRole("option", { name: /Vinayaka Mission/ }).first().click();
    await page.getByLabel("From Date Day").fill("09");
    await page.getByLabel("From Date Month").fill("06");
    await page.getByLabel("From Date Year").fill("2020");
    await page.getByLabel("To Date Day").fill("08");
    await page.getByLabel("To Date Month").fill("06");
    await page.getByLabel("To Date Year").fill("2022");
    await page.getByTestId("exp-save-row-btn").click();
    await expect(page.getByTestId("experience-editor-panel")).toBeHidden({ timeout: 10000 });
    await page.screenshot({ path: `${DIR}/05-public-experience.png` });

    // Trigger overlap validation error cleanly
    await page.getByTestId("add-teaching-exp-btn").click();
    await page.locator("#exp-institution-select").click();
    await page.getByPlaceholder("Type to search...").fill("Government General Hospital");
    await page.getByRole("option", { name: /Government General Hospital/ }).first().click();
    await page.getByLabel("From Date Day").fill("01");
    await page.getByLabel("From Date Month").fill("01");
    await page.getByLabel("From Date Year").fill("2022");
    await page.getByLabel("To Date Day").fill("01");
    await page.getByLabel("To Date Month").fill("01");
    await page.getByLabel("To Date Year").fill("2023");
    await page.getByTestId("exp-save-row-btn").click();
    await expect(page.getByTestId("experience-editor-error")).toBeVisible();
    await page.screenshot({ path: `${DIR}/06-experience-error-validation.png` });
    await page.getByRole("button", { name: "Cancel" }).click();

    // Step 3 — Applying Position
    await page.getByTestId("apply-next-btn").click();
    await page.locator("main select").nth(1).selectOption({ index: 1 });
    await page.locator("main select").nth(2).selectOption({ index: 1 });
    await page.screenshot({ path: `${DIR}/07-current-employment.png` });

    // Step 4 — Documents
    await page.getByTestId("apply-next-btn").click();
    await page.screenshot({ path: `${DIR}/08-public-documents.png` });

    // Step 5 — Review & Submit
    await page.getByTestId("apply-next-btn").click();
    await page.screenshot({ path: `${DIR}/09-public-summary.png` });
    await page.getByLabel(/I confirm that the information/).check();
    await page.getByLabel(/I consent to the institution/).check();
    await page.getByTestId("apply-submit-btn").click();
    await expect(page.getByText("Application Submitted Successfully")).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: `${DIR}/10-application-success.png` });

    // Mobile viewport check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/apply");
    await page.screenshot({ path: `${DIR}/19-mobile-application.png` });

    // HR QR Code check as Developer
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto("/login");
    await page.locator("#username").fill("Developer");
    await page.locator("#password").fill(DEV_PW);
    await page.click('button[type="submit"]');
    await page.waitForURL("**/dashboard");
    await page.goto("/hr/jobs");
    await page.getByTestId("general-qr-btn").click();
    await expect(page.getByText("Scan to Apply")).toBeVisible();
    await page.screenshot({ path: `${DIR}/17-general-qr.png` });
  });
});
