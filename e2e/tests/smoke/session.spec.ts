import { expect, test } from "@playwright/test";
import { fullName } from "../../support/accounts";
import { signIn } from "../../support/session";

test.describe("session", { tag: ["@smoke", "@staging"] }, () => {
  test("signs in, refreshes an expired access token, and signs out", { tag: "@rehearsal" }, async ({ page, context }) => {
    await signIn(page, "alice");
    await page.goto("/profile");
    await expect(page.getByText(fullName("alice")).first()).toBeVisible();

    // Simulate the access token expiring: only the refresh cookie is left. The next API call
    // must go through the BFF's refresh and come back with a new access cookie.
    await context.clearCookies({ name: "access_token" });
    await page.goto("/leave-management");
    await expect(page.getByRole("region", { name: "My balances" }).getByRole("table")).toBeVisible();
    expect((await context.cookies()).some((c) => c.name === "access_token" && c.value)).toBe(true);

    await page.getByRole("link", { name: "Logout" }).click();
    await expect(page).toHaveURL(/\/auth/);
    // Signed out means the server no longer accepts this browser's session.
    expect((await page.request.get("/api/auth/me")).status()).toBe(401);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/auth/);
  });

  test("rejects a wrong password without creating a session", async ({ page }) => {
    await page.goto("/auth");
    await page.getByLabel("Email", { exact: true }).fill("alice@e2e.test");
    await page.getByLabel("Password", { exact: true }).fill("definitely-not-the-password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByRole("alert").or(page.getByText(/invalid|incorrect|bad credentials/i)).first()).toBeVisible();
    expect((await page.request.get("/api/auth/me")).status()).toBe(401);
  });
});
