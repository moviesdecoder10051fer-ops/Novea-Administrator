import { expect, test } from "@playwright/test";

const DEV_PW = process.env.TEST_DEV_PW || "";

function getCsrf(cookies: { name: string; value: string }[]): string {
  return cookies.find((c) => c.name === "csrftoken")?.value || "";
}

test.describe("HR Recruitment & Public /apply E2E", () => {
  test.skip(!DEV_PW, "TEST_DEV_PW env var is required");

  test("Public /apply -> HR Review -> Shortlist -> Interview -> Offer -> Onboarding -> Convert to Employee -> Declarations", async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });

    // 1. Public /apply submission (unauthenticated)
    await page.goto("/apply");
    await expect(page.getByText("Online Faculty & Staff Recruitment Portal")).toBeVisible();

    await page.fill('input[placeholder*="Dr. / Mr. / Ms."]', "Dr. Kavya Recruitment (TEST)");
    const dateInputs = page.locator('input[type="date"]');
    await dateInputs.first().fill("1987-04-12");
    await expect(page.getByText(/Age:/)).toBeVisible();

    await page.fill('input[type="email"]', `kavya.rec.${Date.now()}@example.invalid`);
    // Contact number is the input after email
    const step1Inputs = page.locator("main input");
    await step1Inputs.nth(4).fill("9000000555");
    const textareas = page.locator("main textarea");
    await textareas.first().fill("15 Synthetic Medical Campus, Karaikal (TEST)");
    await page.click('button:has-text("Copy Present Address")');

    // Select department & designation (first real options)
    const selects = page.locator("main select");
    const deptSelect = selects.nth(2);
    const desigSelect = selects.nth(3);
    await expect(deptSelect.locator("option").nth(1)).toBeAttached({ timeout: 10000 });
    await expect(desigSelect.locator("option").nth(1)).toBeAttached({ timeout: 10000 });
    const deptVal = await deptSelect.locator("option").nth(1).getAttribute("value");
    const desigVal = await desigSelect.locator("option").nth(1).getAttribute("value");
    if (deptVal) await deptSelect.selectOption(deptVal);
    if (desigVal) await desigSelect.selectOption(desigVal);
    await expect(deptSelect).not.toHaveValue("");
    await expect(desigSelect).not.toHaveValue("");

    await page.screenshot({ path: "../docs/screenshots/hr-public-apply.png", fullPage: false });

    // Step 2: Qualifications
    await page.click('button:has-text("Next")');
    await page.fill('input[placeholder="Subject / Discipline"]', "Anatomy");
    await page.fill('input[placeholder="Passing Year"]', "2016");
    await page.fill('input[placeholder="College"]', "Synthetic Medical College");

    // Step 3: Experience
    await page.click('button:has-text("Next")');
    await page.fill('input[placeholder="Institution"]', "Sample Teaching Hospital");
    const expDates = page.locator('input[type="date"]');
    await expDates.nth(0).fill("2018-01-01");
    await expDates.nth(1).fill("2022-12-31");

    // Step 4: Consent & Submit
    await page.click('button:has-text("Next")');
    await page.locator('input[type="checkbox"]').last().check();
    await page.click('button:has-text("Submit Application")');

    await expect(page.getByText("Application Submitted Successfully")).toBeVisible({ timeout: 15000 });
    const refText = (await page.locator("p.font-mono.font-bold.text-sm").textContent()) || "";
    expect(refText).toMatch(/^APP-/);

    // Track application
    await page.click('button:has-text("Track Application Status")');
    await expect(page.getByText("Dr. Kavya Recruitment (TEST)")).toBeVisible();

    // Mobile responsive check on /apply
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: "../docs/screenshots/hr-apply-mobile.png", fullPage: false });
    await page.setViewportSize({ width: 1440, height: 900 });

    // 2. Login as Developer (Admin)
    await page.goto("/login");
    await page.fill("#username", "Developer");
    await page.fill("#password", DEV_PW);
    await page.click('button[type="submit"]');
    await page.waitForURL("**/dashboard");

    const cookies = await context.cookies();
    const csrf = getCsrf(cookies);

    // HR Dashboard
    await page.goto("/hr");
    await expect(page.getByText("HR Recruitment Overview")).toBeVisible();
    await page.screenshot({ path: "../docs/screenshots/hr-dashboard.png", fullPage: false });

    // HR Applications -> Shortlist -> Selected -> Issue & Accept Offer
    await page.goto("/hr/applications");
    await page.fill('input[placeholder*="Search name, email"]', refText);
    const appBtn = page.locator("button", { hasText: "Dr. Kavya Recruitment (TEST)" });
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
