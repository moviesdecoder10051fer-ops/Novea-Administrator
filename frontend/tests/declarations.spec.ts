import { expect, test } from "@playwright/test";
import { requireEnvCredential } from "./test_helpers";

function getCsrf(cookies: { name: string; value: string }[]): string {
  return cookies.find((c) => c.name === "csrftoken")?.value || "";
}

test.describe("Employee Declarations Integration & RBAC", () => {
  test("Developer creates synthetic Martin, edits declaration profile, previews all 3 forms + combined, and captures responsive screenshots", async ({
    page,
    context,
  }) => {
    const DEV_PW = requireEnvCredential("TEST_DEV_PW");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/login");
    await page.fill("#username", "Developer");
    await page.fill("#password", DEV_PW);
    await page.click('button[type="submit"]');
    await page.waitForURL("**/dashboard");

    const cookies = await context.cookies();
    const csrf = getCsrf(cookies);

    // Fetch first department and designation for valid FK creation
    const meta = await page.evaluate(async () => {
      const [depts, desigs] = await Promise.all([
        fetch("/api/v1/departments/", { credentials: "include" }).then((r) => r.json()),
        fetch("/api/v1/designations/", { credentials: "include" }).then((r) => r.json()),
      ]);
      const dList = depts.results || depts;
      const gList = desigs.results || desigs;
      return { deptId: dList[0]?.id, desigId: gList[0]?.id };
    });

    // Create isolated synthetic Martin & a second dummy employee via API
    const created = await page.evaluate(
      async ({ csrfToken, deptId, desigId }) => {
        const makeEmp = async (payload: Record<string, unknown>) => {
          const r = await fetch("/api/v1/employees/", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json", "X-CSRFToken": csrfToken },
            body: JSON.stringify(payload),
          });
          return { status: r.status, data: await r.json() };
        };

        const m = await makeEmp({
          employee_id: "TEST-MARTIN-E2E",
          full_name: "Martin Synthetic (TEST)",
          gender: "Male",
          date_of_birth: "1982-05-14",
          contact_number: "9000000111",
          email: "martin.e2e@example.invalid",
          address: "123 Synthetic Campus Road, Karaikal (TEST)",
          department: deptId,
          designation: desigId,
          qualification: "MD Anatomy",
          date_of_joining: "2019-07-01",
          employment_type: "Permanent",
          employee_category: "Teaching",
          employment_status: "Active",
        });

        const d2 = await makeEmp({
          employee_id: "TEST-OTHER-E2E",
          full_name: "Other Dummy (TEST)",
          gender: "Female",
          date_of_birth: "1988-08-20",
          contact_number: "9000000222",
          email: "other.e2e@example.invalid",
          address: "999 Other Street, Puducherry (TEST)",
          department: deptId,
          designation: desigId,
          qualification: "MS Surgery",
          date_of_joining: "2021-01-15",
          employment_type: "Permanent",
          employee_category: "Teaching",
          employment_status: "Active",
        });

        return { martin: m, other: d2 };
      },
      { csrfToken: csrf, deptId: meta.deptId, desigId: meta.desigId }
    );

    expect(created.martin.status).toBe(201);
    expect(created.other.status).toBe(201);
    const martinId = created.martin.data.id as number;
    const otherId = created.other.data.id as number;

    try {
      // 1. Open Edit Employee page (Page 4) and expand Faculty Declaration Details
      await page.goto(`/employees/entry?id=${martinId}`);
      await page.getByTestId("step-tab-4").click();
      await expect(page.getByText("Faculty Declaration Details")).toBeVisible();
      await page.click('button:has-text("Faculty Declaration Details")');
      await expect(page.getByText("Contact & IDs")).toBeVisible();

      // Fill present address and save declaration profile
      const presentAddr = page.locator('textarea[placeholder*="Present residential address"]');
      if (await presentAddr.count()) {
        await presentAddr.fill("Block A, Faculty Quarters, VMCH Karaikal (TEST)");
      }
      await page.screenshot({ path: "../docs/screenshots/declaration-employee-editor.png", fullPage: false });

      // Populate full synthetic declaration profile via API for rich PDF preview
      const profRes = await page.evaluate(
        async ({ id, csrfToken }) => {
          const r = await fetch(`/api/v1/declarations/employees/${id}/profile/`, {
            method: "PUT",
            credentials: "include",
            headers: { "Content-Type": "application/json", "X-CSRFToken": csrfToken },
            body: JSON.stringify({
              present_address: "Block A, Faculty Quarters, VMCH Karaikal (TEST)",
              permanent_address: "45 Synthetic Street, Puducherry (TEST)",
              appointment_type: "Regular",
              time_type: "Full time",
              work_from: "09:00 AM",
              work_to: "04:00 PM",
              appointment_order_attached: true,
              joining_report_verified: true,
              pub_international: 0,
              pub_national: 0,
              pub_state: 0,
              pub_books: 0,
              pub_chapters: 0,
              pub_asst_prof: 0,
              qualifications: [
                {
                  degree_type: "mbbs",
                  subject: "Medicine",
                  year: 2006,
                  college: "Test Medical College",
                  reg_no: "TNMC-00999",
                  reg_date: "2007-04-10",
                  council: "Tamil Nadu Medical Council",
                },
              ],
              experience_periods: [
                {
                  role_key: "tutor",
                  department: "Anatomy",
                  institution: "Test Medical College",
                  from_date: "2012-08-01",
                  to_date: "2015-07-31",
                  is_ongoing: false,
                },
              ],
              documents_checklist: {
                appointment_order: true,
                joining_report: true,
                experience_certificates: false,
                relieving_order_previous: null,
              },
            }),
          });
          return r.status;
        },
        { id: martinId, csrfToken: csrf }
      );
      expect(profRes).toBe(200);

      // 2. Navigate to Declarations workflow
      await page.goto("/employees/declarations");
      await page.fill('input[placeholder*="Search name, ID, department"]', "TEST-MARTIN-E2E");
      const martinBtn = page.locator("button", { hasText: "Martin Synthetic (TEST)" });
      await expect(martinBtn).toBeVisible();
      await martinBtn.click();

      await expect(page.getByText(/Completeness:/)).toBeVisible();
      await page.screenshot({ path: "../docs/screenshots/declaration-completeness.png", fullPage: false });

      // 3. Generate A4 Preview for all 3 forms + combined
      const formSelect = page.locator("select").first();
      for (const fid of ["faculty", "faculty_sr_tutor", "resident_sr", "all_combined"]) {
        await formSelect.selectOption(fid);
        await page.click('button:has-text("Generate A4 Preview")');
        const iframe = page.locator('iframe[title="Employee Declaration A4 PDF Preview"]');
        await expect(iframe).toBeVisible({ timeout: 20000 });
        const src = await iframe.getAttribute("src");
        expect(src).toMatch(/^blob:/);
        if (fid === "faculty") {
          await page.screenshot({ path: "../docs/screenshots/declaration-preview-faculty.png", fullPage: false });
        }
      }

      // 4. Responsive Tablet & Mobile screenshots
      await page.setViewportSize({ width: 768, height: 1024 });
      await page.screenshot({ path: "../docs/screenshots/declaration-tablet.png", fullPage: false });

      await page.setViewportSize({ width: 390, height: 844 });
      await page.screenshot({ path: "../docs/screenshots/declaration-mobile.png", fullPage: false });
    } finally {
      // Clean up synthetic test employees
      await page.evaluate(
        async ({ mId, oId, csrfToken }) => {
          await fetch(`/api/v1/employees/${mId}/`, {
            method: "DELETE",
            credentials: "include",
            headers: { "X-CSRFToken": csrfToken },
          });
          await fetch(`/api/v1/employees/${oId}/`, {
            method: "DELETE",
            credentials: "include",
            headers: { "X-CSRFToken": csrfToken },
          });
        },
        { mId: martinId, oId: otherId, csrfToken: csrf }
      );
    }
  });

  test("arun (unauthorized Operator) is denied access to Employee Declarations", async ({ page }) => {
    const ARUN_PW = requireEnvCredential("TEST_ARUN_PW");
    await page.goto("/login");
    await page.fill("#username", "arun");
    await page.fill("#password", ARUN_PW);
    await page.click('button[type="submit"]');
    await page.waitForURL("**/dashboard");

    await page.goto("/employees/declarations");
    await expect(page.getByText(/Access Denied|permission/i).first()).toBeVisible();

    const apiStatus = await page.evaluate(async () => {
      const r = await fetch("/api/v1/declarations/templates/", { credentials: "include" });
      return r.status;
    });
    expect(apiStatus).toBe(403);
  });
});
