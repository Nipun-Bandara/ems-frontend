import { expect, test } from "@playwright/test";
import { fixture } from "../../support/accounts";
import { iso, mondayInWeeks } from "../../support/dates";
import { pageAs, requireServices } from "../../support/stack";

requireServices("recruitment", "org");

test("HR opens a vacancy and an employee can read it", { tag: ["@staging", "@rehearsal"] }, async ({ browser }) => {
  const title = `E2E Engineer ${Date.now()}`;
  const hr = await pageAs(browser, "hr", "/vacancy-management");
  hr.on("dialog", (d) => d.accept());

  await hr.getByRole("button", { name: "New vacancy" }).click();
  const form = hr.getByRole("region", { name: "Selected vacancy" });
  await form.getByLabel("Title", { exact: true }).fill(title);
  await form.getByLabel("Description (plain text)", { exact: true }).fill("Build and run the e2e suite.");
  await form.getByRole("combobox", { name: "Department", exact: true }).selectOption({ label: fixture.department });
  await form.getByLabel("Location", { exact: true }).fill("Colombo");
  await form.getByRole("combobox", { name: "Employment type", exact: true }).selectOption({ index: 1 });
  await form.getByLabel("Openings", { exact: true }).fill("1");
  await form.getByLabel("Closing date", { exact: true }).fill(iso(mondayInWeeks(6)));
  await form.getByRole("button", { name: "Save draft" }).click();
  await expect(form.getByRole("button", { name: "Open vacancy" })).toBeEnabled();
  await form.getByRole("button", { name: "Open vacancy" }).click();
  await expect(form.getByRole("button", { name: /^Close vacancy/ })).toBeVisible();

  const alice = await pageAs(browser, "alice", "/vacancies");
  await alice.getByText(title).first().click();
  await expect(alice.getByRole("region", { name: "Vacancy details" })).toContainText("Build and run the e2e suite.");
});
