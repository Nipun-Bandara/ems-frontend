import { expect, type Page } from "@playwright/test";
import { account, fixture, type Role } from "./accounts";

/** Signs in through the real sign-in form and waits until the app has left /auth. */
export async function signIn(page: Page, role: Role) {
  await page.goto("/auth");
  await page.getByLabel("Email", { exact: true }).fill(account(role).email);
  await page.getByLabel("Password", { exact: true }).fill(fixture.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).not.toHaveURL(/\/auth(\?|$)/);
}
