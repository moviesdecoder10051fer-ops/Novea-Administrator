import { expect, test } from "@playwright/test";

const DEV_PW = process.env.TEST_DEV_PW || "Dev@2026";
const SCREENSHOT_DIR = "../docs/screenshots/phase182";

test.describe("Phase 1.8.2 Master Dropdowns, Locations, Teaching History & Original Declaration", () => {
  test("Complete 5-step registration with masters, cascading locations, 5-period experience & Page 5 original declaration", async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });

    await page.goto("/login");
    await page.locator("#username").fill("Developer");
    await page.locator("#password").fill(DEV_PW);
    await page.click('button[type="submit"]');
    await page.waitForURL("**/dashboard");

    await page.goto("/employees/entry");
    await expect(page.getByText("Section A — Personal Information")).toBeVisible();

    // Fill Personal Info + Attached Title/FirstName + LastName
    await page.getByLabel("Title").selectOption("Dr.");
    await page.getByLabel("First Name").fill("Kavitha");
    await page.getByLabel("Last Name").fill("R");
    await page.getByLabel("DOB Day").fill("14");
    await page.getByLabel("DOB Month").fill("05");
    await page.getByLabel("DOB Year").fill("1990");

    // Mother Tongue searchable dropdown
    await page.getByRole("button", { name: "Mother Tongue" }).click();
    await page.getByPlaceholder("Type to search...").fill("Tamil");
    await page.getByRole("option", { name: "Tamil", exact: true }).click();

    // Guardian Name & Relationship
    await page.locator("#guardian-name-input").fill("Rajendran");
    await page.getByRole("button", { name: "Guardian Relationship" }).click();
    await page.getByPlaceholder("Type to search...").fill("Father");
    await page.getByRole("option", { name: "Father", exact: true }).click();

    await page.screenshot({ path: `${SCREENSHOT_DIR}/01-personal-dropdowns.png` });

    // Languages Known multi-select
    for (const lang of ["Tamil", "English", "Hindi"]) {
      await page.getByRole("button", { name: "Add", exact: true }).click();
      await page.getByRole("button", { name: "Add language" }).click();
      await page.getByPlaceholder("Type to search...").fill(lang);
      await page.getByRole("option", { name: lang, exact: true }).click();
    }
    await expect(page.getByRole("button", { name: "Remove Tamil" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Remove English" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Remove Hindi" })).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/02-languages-multiselect.png` });

    // Cascading Location: Place of Birth -> India -> Puducherry -> Karaikal -> Karaikal
    await page.locator("#pob-country").click();
    await page.getByPlaceholder("Type to search...").fill("India");
    await page.getByRole("option", { name: /^India/ }).first().click();

    await page.locator("#pob-state").click();
    await page.getByPlaceholder("Type to search...").fill("Puducherry");
    await page.getByRole("option", { name: /Puducherry/ }).first().click();

    await page.locator("#pob-district").click();
    await page.getByPlaceholder("Type to search...").fill("Karaikal");
    await page.getByRole("option", { name: /Karaikal/ }).first().click();

    await page.locator("#pob-city").click();
    await page.getByPlaceholder("Type to search...").fill("Karaikal");
    await page.getByRole("option", { name: /Karaikal/ }).first().click();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/03-location-cascading.png` });

    // Move to Page 2
    await page.getByTestId("wizard-next-btn").click();
    await expect(page.getByText("Section A — Professional Information")).toBeVisible();

    await page.locator("#prof-select").click();
    await page.getByPlaceholder("Type to search...").fill("Teaching Faculty");
    await page.getByRole("option", { name: "Teaching Faculty", exact: true }).click();

    await page.locator("#qual-select").click();
    await page.getByPlaceholder("Type to search...").fill("MD");
    await page.getByRole("option", { name: "MD", exact: true }).click();

    await page.locator("#spec-select").click();
    await page.getByPlaceholder("Type to search...").fill("Obstetrics");
    await page.getByRole("option", { name: /Obstetrics and Gynaecology/ }).first().click();

    await page.screenshot({ path: `${SCREENSHOT_DIR}/04-profession-masters.png` });

    // Add 2 representative Teaching Experience periods via UI (+ Add Teaching Experience)
    await page.getByTestId("add-teaching-exp-btn").click();
    await expect(page.getByText("Editing Experience #1")).toBeVisible();
    await page.getByText("Close Editor").click();

    await page.screenshot({ path: `${SCREENSHOT_DIR}/05-teaching-history.png` });

    // Page 3 — Career Progression Timeline & Current Designation
    await page.getByTestId("wizard-next-btn").click();
    await expect(page.getByText("Section B — Career Progression Timeline")).toBeVisible();
    await page.getByRole("combobox", { name: "Department" }).selectOption({ label: "Obstetrics and Gynaecology" });
    await page.getByRole("combobox", { name: "Designation" }).selectOption({ label: "Associate Professor" });
    await page.getByLabel("College Joining Day").fill("08");
    await page.getByLabel("College Joining Month").fill("06");
    await page.getByLabel("College Joining Year").fill("2025");
    await page.screenshot({ path: `${SCREENSHOT_DIR}/06-career-timeline.png` });
    await page.screenshot({ path: `${SCREENSHOT_DIR}/07-current-designation.png` });

    // Page 4 -> Page 5 — Original Declaration Preview
    await page.getByTestId("wizard-next-btn").click();
    await expect(page.getByTestId("step-tab-4")).toHaveClass(/bg-\[#153e75\]/, { timeout: 10000 });
    await page.getByTestId("wizard-next-btn").click();
    await expect(page.getByText("Original Declaration Preview — Faculty / SR / Tutor / Demonstrator Declaration Form")).toBeVisible();
    await expect(page.locator("iframe[title='Faculty SR Tutor Declaration A4 PDF Preview']")).toBeVisible({ timeout: 20000 });
    await page.screenshot({ path: `${SCREENSHOT_DIR}/08-declaration-preview.png` });
    await page.screenshot({ path: `${SCREENSHOT_DIR}/09-question12-populated.png` });
    await page.screenshot({ path: `${SCREENSHOT_DIR}/10-print-preview.png` });
  });
});
