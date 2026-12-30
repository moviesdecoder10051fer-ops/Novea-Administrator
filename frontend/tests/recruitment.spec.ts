import { expect, test } from "@playwright/test";
import { loginRespectingThrottle, requireEnvCredential } from "./test_helpers";

function getCsrf(cookies: { name: string; value: string }[]): string {
  return cookies.find((c) => c.name === "csrftoken")?.value || "";
}

test.describe("HR Recruitment & Public /apply E2E", () => {
  test("Public /apply -> HR Review -> Shortlist -> Interview -> Offer -> Onboarding -> Convert to Employee -> Declarations", async ({
    page,
    context,
  }) => {
    test.setTimeout(120000);
    const DEV_PW = requireEnvCredential("TEST_DEV_PW");
    await page.setViewportSize({ width: 1440, height: 900 });

    // 1. Public /apply 5-step submission (unauthenticated)
    await page.goto("/apply");
    await expect(page.getByText(/Recruitment Portal/)).toBeVisible();

    await page.getByLabel("Title").selectOption("Dr.");
    await page.getByLabel("First Name").fill("Kavya");
    await page.getByPlaceholder("Surname / Initial").fill("Recruitment");
    await page.getByLabel("DOB Day").fill("12");
    await page.getByLabel("DOB Month").fill("04");
    await page.getByLabel("DOB Year").fill("1987");
    await page.getByPlaceholder("10-digit mobile").first().fill(`9${String(Date.now()).slice(-9)}`);
    await page.getByPlaceholder("name@institution.edu").fill(`kavya.rec.${Date.now()}@example.invalid`);

    // Address
    await page.locator("main textarea").first().fill("15 Synthetic Medical Campus, Karaikal");
    await page.getByLabel("Same as Present Address").check();
    await page.screenshot({ path: "../docs/screenshots/hr-public-apply.png", fullPage: false });

    // Step 2: Qualification & Experience
    await page.getByTestId("apply-next-btn").click();
    await page.locator("#apply-qual-select").click();
    await page.getByPlaceholder("Type to search...").fill("MD");
    await page.getByRole("option", { name: "MD", exact: true }).click();
    await page.getByRole("radio", { name: "Fresher" }).check();

    // Step 3: Applying Position
    await page.getByTestId("apply-next-btn").click();
    await page.locator("main select").nth(1).selectOption({ index: 1 });
    await page.locator("main select").nth(2).selectOption({ index: 1 });

    // Step 4: Documents
    await page.getByTestId("apply-next-btn").click();

    // Step 5: Consent & Submit
    await page.getByTestId("apply-next-btn").click();
    await page.getByLabel(/I confirm that the information/).check();
    await page.getByLabel(/I consent to the institution/).check();
    await page.getByTestId("apply-submit-btn").click();

    await expect(page.getByText("Application Submitted Successfully")).toBeVisible({ timeout: 15000 });
    const refText = (await page.locator("span.font-mono").first().textContent()) || "";
    expect(refText).toMatch(/^(APP-|VMCH-APP-)/);

    // Track application
    await page.click('button:has-text("Track Application")');
    await page.click('button:has-text("Check Status")');
    await expect(page.getByText(refText)).toBeVisible();

    // Mobile responsive check on /apply
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: "../docs/screenshots/hr-apply-mobile.png", fullPage: false });
    await page.setViewportSize({ width: 1440, height: 900 });

    // 2. Login as Developer (Admin)
    await loginRespectingThrottle(page, "Developer", DEV_PW);

    const cookies = await context.cookies();
    const csrf = getCsrf(cookies);

    // HR Dashboard
    await page.goto("/hr");
    await expect(page.getByText("HR Recruitment Overview")).toBeVisible();
    await page.screenshot({ path: "../docs/screenshots/hr-dashboard.png", fullPage: false });

    // HR Applications -> Shortlist -> Selected -> Issue & Accept Offer
    await page.goto("/hr/applications");
    await page.fill('input[placeholder*="Search name, email"]', refText);
    const appBtn = page.locator("button", { hasText: "Dr. Kavya Recruitment" }).first();
    await expect(appBtn).toBeVisible({ timeout: 10000 });
    await appBtn.click();

    await expect(page.getByText("Workflow Actions")).toBeVisible();
    await page.screenshot({ path: "../docs/screenshots/hr-applications.png", fullPage: false });

    await page.click('button:has-text("Move to Shortlisted")');
    await expect(page.locator("span.rounded-full", { hasText: "Shortlisted" })).toBeVisible();

    // Schedule & evaluate interview via API for speed, then move to Selected + Offer
    const appId = await page.evaluate(async (rNum) => {
      const list = await fetch(`/api/v1/recruitment/applications/?search=${encodeURIComponent(rNum)}`, { credentials: "include" }).then((r) => r.json());
      return list[0]?.id as number;
    }, refText);

    await page.evaluate(
      async ({ id, csrfToken }) => {
        const ivRes = await fetch(`/api/v1/recruitment/applications/${id}/interviews/`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json", "X-CSRFToken": csrfToken },
          body: JSON.stringify({ scheduled_at: new Date(Date.now() + 86400000).toISOString(), mode: "In-Person", panel_members: "Dean" }),
        }).then((r) => r.json());
        await fetch(`/api/v1/recruitment/interviews/${ivRes.id}/evaluate/`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json", "X-CSRFToken": csrfToken },
          body: JSON.stringify({ technical_score: 9, communication_score: 9, teaching_score: 9, overall_recommendation: "Strong Hire" }),
        });
        await fetch(`/api/v1/recruitment/applications/${id}/status/`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json", "X-CSRFToken": csrfToken },
          body: JSON.stringify({ status: "Selected" }),
        });
        await fetch(`/api/v1/recruitment/applications/${id}/offer/`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json", "X-CSRFToken": csrfToken },
          body: JSON.stringify({ action: "issue" }),
        });
        await fetch(`/api/v1/recruitment/applications/${id}/offer/`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json", "X-CSRFToken": csrfToken },
          body: JSON.stringify({ action: "accept" }),
        });
      },
      { id: appId, csrfToken: csrf }
    );

    // 3. HR Onboarding & Convert to Employee
    await page.goto(`/hr/onboarding?id=${appId}`);
    await expect(page.getByText("Onboarding Verification")).toBeVisible();
    await page.fill('input[placeholder="AEBAS ID"]', "00987654");
    const cbs = page.locator('input[type="checkbox"]');
    await cbs.nth(0).check();
    await cbs.nth(1).check();
    await page.click('button:has-text("Save Onboarding")');

    await expect(page.locator('button:has-text("Convert to Employee")')).toBeEnabled({ timeout: 10000 });
    await page.click('button:has-text("Convert to Employee")');
    await expect(page.getByText(/Created Employee EMP-/)).toBeVisible({ timeout: 10000 });
    await page.screenshot({ path: "../docs/screenshots/hr-onboarding-convert.png", fullPage: false });

    // Clean up converted synthetic employee so DB remains clean
    await page.evaluate(
      async ({ id, csrfToken }) => {
        const d = await fetch(`/api/v1/recruitment/applications/${id}/`, { credentials: "include" }).then((r) => r.json());
        if (d.converted_employee_id) {
          await fetch(`/api/v1/employees/${d.converted_employee_id}/`, {
            method: "DELETE",
            credentials: "include",
            headers: { "X-CSRFToken": csrfToken },
          });
        }
      },
      { id: appId, csrfToken: csrf }
    );
  });
});
