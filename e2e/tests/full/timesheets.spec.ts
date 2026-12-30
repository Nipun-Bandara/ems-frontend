import { expect, test } from "@playwright/test";
import { fixture, seeded } from "../../support/accounts";
import { iso, mondayInWeeks } from "../../support/dates";
import { pageAs, requireServices } from "../../support/stack";

requireServices("timesheet", "org");

// Not @staging: a week can be submitted once, so it cannot repeat on a persistent environment.
test("employee submits a week and the manager approves it from the review inbox", async ({ browser }) => {
  // Next week: project membership is effective from the day the stack was seeded, so every day
  // of a later week is bookable however long ago that was.
  const monday = iso(mondayInWeeks(1));
  const alice = await pageAs(browser, "alice", "/timesheets");
  alice.on("dialog", (d) => d.accept());

  await alice.getByLabel("Week starting Monday").fill(monday);
  await expect(alice.getByLabel("Week starting Monday")).toHaveValue(monday);
  await alice.getByLabel("Project row 1").selectOption({ label: fixture.project });
  await alice.getByLabel("Description row 1").fill("e2e platform work");
  await alice.getByLabel(`${monday} minutes row 1`).fill("480");
  await alice.getByRole("button", { name: "Save draft" }).click();
  await expect(alice.getByRole("button", { name: "Submit timesheet" })).toBeEnabled();
  await alice.getByRole("button", { name: "Submit timesheet" }).click();
  await expect(alice.getByLabel(`${monday} minutes row 1`)).toBeDisabled(); // frozen once submitted

  const head = await pageAs(browser, "head", "/timesheets/review");
  const entry = head.getByRole("button", { name: new RegExp(`Review employee #${seeded().ids.alice}, week ${monday} — 480 minutes`) });
  await expect(entry).toBeVisible();
  await entry.click();
  await head.getByRole("button", { name: "Approve timesheet" }).click();
  await expect(entry).toHaveCount(0);

  // The employee sees the decision on their own sheet once the review is projected back.
  await expect(async () => {
    await alice.reload();
    await alice.getByLabel("Week starting Monday").fill(monday);
    await expect(alice.getByText("APPROVED", { exact: true }).first()).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 60_000 });
  await expect(alice.getByRole("region", { name: "Decision history" })).toContainText(/approved/i);
});
