import { expect, test } from "@playwright/test";
import { loginRespectingThrottle, requireEnvCredential } from "./test_helpers";

test.describe("Verify Developer (Admin) and arun (Operator) Accounts", () => {
  test("Developer administrator login, session persistence, full permissions, and logout", async ({ page }) => {
    test.setTimeout(120000);
    const DEV_PW = requireEnvCredential("TEST_DEV_PW");
    await loginRespectingThrottle(page, "Developer", DEV_PW);

    // Profile display & session persistence across reload
    await expect(page.getByText("Developer").first()).toBeVisible();
    await expect(page.getByText("Administrator").first()).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Administration Dashboard" })).toBeVisible();

    // Verify Admin backend endpoints return 200
    const adminChecks = await page.evaluate(async () => {
      const urls = ["/api/v1/users/", "/api/v1/audit-logs/", "/api/v1/backups/"];
      return Promise.all(urls.map(async (u) => ({ url: u, status: (await fetch(u, { credentials: "include" })).status })));
    });
    for (const c of adminChecks) {
      expect(c.status, `${c.url} should be 200 for Developer`).toBe(200);
    }

    // Verify Settings User Management tab shows Developer and arun
    await page.goto("/settings");
    await page.click('button:has-text("User Management")');
    await expect(page.getByText("Developer").first()).toBeVisible();
    await expect(page.getByText("arun").first()).toBeVisible();

    // Logout
    await page.click('button:has-text("Developer")');
    await page.click('button:has-text("Sign Out")');
    await page.click('div[role="dialog"] button:has-text("Sign Out")');
    await page.waitForURL("**/login");
  });

  test("arun operator login, session persistence, permitted modules, RBAC restrictions, and logout", async ({ page }) => {
    test.setTimeout(120000);
    const ARUN_PW = requireEnvCredential("TEST_ARUN_PW");
    await loginRespectingThrottle(page, "arun", ARUN_PW);

    // Profile display & session persistence across reload
    await expect(page.getByText("arun").first()).toBeVisible();
    await expect(page.getByText("Data Entry Operator").first()).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Administration Dashboard" })).toBeVisible();

    // Permitted modules: Employee Entry, Employee Listing, PG Student Listing, Reports, Export
    await page.goto("/employees/entry");
    await expect(page.getByTestId("step-tab-1")).toBeVisible();
    await expect(page.getByText("Section A — Personal Information")).toBeVisible();
    await page.goto("/employees");
    await expect(page.getByRole("link", { name: "Add Employee" })).toBeVisible();
    await page.goto("/students/joining");
    await expect(page.getByRole("heading", { name: "Add Student" })).toBeVisible();
    await page.goto("/students");
    await expect(page.getByRole("link", { name: "Add Student" })).toBeVisible();

    // Verify backend RBAC denies restricted Admin endpoints (403)
    const restrictedChecks = await page.evaluate(async () => {
      const csrfRes = await fetch("/api/v1/auth/csrf/", { credentials: "include" });
      const { csrfToken } = await csrfRes.json();
      const headers = { "Content-Type": "application/json", "X-CSRFToken": csrfToken };

      const rUsers = await fetch("/api/v1/users/", { credentials: "include" });
      const rAudit = await fetch("/api/v1/audit-logs/", { credentials: "include" });
      const rBackups = await fetch("/api/v1/backups/", { credentials: "include" });
      const rSettings = await fetch("/api/v1/settings/", {
        method: "PATCH",
        headers,
        credentials: "include",
        body: JSON.stringify({ institution: { short_name: "TEST" } }),
      });
      const rDeleteEmp = await fetch("/api/v1/employees/1/", {
        method: "DELETE",
        headers,
        credentials: "include",
      });
      return [
        { name: "users", status: rUsers.status },
        { name: "audit", status: rAudit.status },
        { name: "backups", status: rBackups.status },
        { name: "settings_patch", status: rSettings.status },
        { name: "delete_emp", status: rDeleteEmp.status },
      ];
    });
    for (const c of restrictedChecks) {
      expect(c.status, `${c.name} should return 403 for operator arun`).toBe(403);
    }

    // Logout
    await page.click('button:has-text("arun")');
    await page.click('button:has-text("Sign Out")');
    await page.click('div[role="dialog"] button:has-text("Sign Out")');
    await page.waitForURL("**/login");
  });
});
