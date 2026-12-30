import { expect, test } from "@playwright/test";
import { iso, mondayInWeeks } from "../../support/dates";
import { pageAs, requireServices } from "../../support/stack";

requireServices("engagement");

test("a goal and its progress persist across reloads and a new session", { tag: "@staging" }, async ({ browser }) => {
  const title = `e2e goal ${Date.now()}`;
  const alice = await pageAs(browser, "alice", "/dashboard");
  const goals = alice.getByRole("region", { name: "My goals" });

  await goals.getByRole("button", { name: "New goal" }).click();
  const form = goals.getByRole("form", { name: "New goal" });
  await form.getByLabel("Title").fill(title);
  await form.getByLabel("Description").fill("Ship the e2e suite");
  await form.getByLabel("Target date").fill(iso(mondayInWeeks(8)));
  await form.getByLabel("Progress %").fill("40");
  await form.getByRole("button", { name: "Add goal" }).click();
  const item = goals.getByRole("list", { name: "Goals" }).getByRole("listitem").filter({ hasText: title });
  await expect(item).toBeVisible();

  await item.getByRole("button", { name: "Edit" }).click();
  const edit = goals.getByRole("form", { name: "Edit goal" });
  await edit.getByLabel("Progress %").fill("70");
  await edit.getByRole("button", { name: "Save goal" }).click();
  await expect(item).toContainText("70");

  await alice.reload();
  await expect(goals.getByRole("listitem").filter({ hasText: title })).toContainText("70");

  // A separate browser session reads the same server-side state.
  const again = await pageAs(browser, "alice", "/dashboard");
  await expect(again.getByRole("region", { name: "My goals" }).getByRole("listitem").filter({ hasText: title })).toContainText("70");
});
