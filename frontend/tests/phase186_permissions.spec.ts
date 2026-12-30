import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { loginRespectingThrottle, requireEnvCredential } from "./test_helpers";

const SHOT_DIR = "../docs/screenshots/phase186-permissions";

test.describe("Phase 1.8.6 Developer Console Security, Roles, Permissions & Sessions E2E", () => {
  test("Verify all 11 Developer Console sections, restricted arun access, dark mode, mobile & screenshots", async ({
    page,
  }) => {
    test.setTimeout(180000);
    const DEV_PW = requireEnvCredential("TEST_DEV_PW");
    const ARUN_PW = requireEnvCredential("TEST_ARUN_PW");
    fs.mkdirSync(SHOT_DIR, { recursive: true });

    await page.setViewportSize({ width: 1366, height: 768 });
    await loginRespectingThrottle(page, "Developer", DEV_PW);

    await page.goto("/developer");
    await expect(page.getByTestId("dev-section-overview")).toBeVisible({ timeout: 15000 });

    const sections = [
      { key: "overview", shot: "01-developer-overview.png" },
      { key: "users", shot: "02-user-management.png" },
      { key: "roles", shot: "04-role-management.png" },
      { key: "module_permissions", shot: "05-module-permissions.png" },
      { key: "field_permissions", shot: "06-field-permissions.png" },
      { key: "report_permissions", shot: "07-report-permissions.png" },
      { key: "approval_permissions", shot: "09-approval-permissions.png" },
      { key: "sessions", shot: "10-active-sessions.png" },
      { key: "permission_audit", shot: "11-permission-audit.png" },
    ];

    for (const s of sections) {
      await page.getByTestId(`dev-section-${s.key}`).click();
      await page.waitForTimeout(350);
      await page.screenshot({ path: path.join(SHOT_DIR, s.shot) });
    }

    // Create User modal screenshot
    await page.getByTestId("dev-section-users").click();
    await page.getByRole("button", { name: "Add User" }).click();
    await page.screenshot({ path: path.join(SHOT_DIR, "03-create-user.png") });
    await page.getByRole("button", { name: "Cancel" }).click();

    // Department Scope modal screenshot
    await page.getByRole("button", { name: "Scope" }).first().click();
    await page.screenshot({ path: path.join(SHOT_DIR, "08-department-scope.png") });
    await page.getByRole("button", { name: "Cancel" }).click();

    // Effective Permissions + Save Confirmation modal screenshot
    await page.getByTestId("dev-section-module_permissions").click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SHOT_DIR, "12-effective-permissions.png") });
    await page.getByRole("button", { name: /Review & Save/i }).click();
    await page.screenshot({ path: path.join(SHOT_DIR, "13-save-confirmation.png") });
    await page.getByRole("button", { name: "Cancel" }).click();

    // Dark mode & Mobile
    await page.emulateMedia({ colorScheme: "dark" });
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(SHOT_DIR, "15-dark-mode.png") });

    await page.emulateMedia({ colorScheme: "light" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(SHOT_DIR, "16-mobile-permissions.png") });

    // Verify arun (Operator) is restricted from Developer Console and security APIs
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.context().clearCookies();
    await loginRespectingThrottle(page, "arun", ARUN_PW);
    await page.goto("/developer");
    await expect(page.getByText(/Access Restricted/i)).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: path.join(SHOT_DIR, "14-restricted-user.png") });

    const secRes = await page.evaluate(async () => {
      const r = await fetch("/api/v1/security/catalog/", { credentials: "include" });
      return r.status;
    });
    expect(secRes).toBe(403);
  });
});
