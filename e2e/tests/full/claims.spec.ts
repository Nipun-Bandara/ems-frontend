import { expect, test } from "@playwright/test";
import { seeded } from "../../support/accounts";
import { iso, mondayInWeeks } from "../../support/dates";
import { tinyPdf } from "../../support/files";
import { pageAs, requireServices } from "../../support/stack";

requireServices("claim");

test("employee files a receipt-backed claim and the manager approves it after opening the receipt", { tag: "@staging" }, async ({ browser }) => {
  const receipt = tinyPdf("Taxi receipt 2500 LKR");
  const alice = await pageAs(browser, "alice", "/claims");
  alice.on("dialog", (d) => d.accept());

  await alice.getByRole("button", { name: "New claim" }).click();
  const claim = alice.getByRole("region", { name: "Selected claim" });
  await expect(claim).toContainText("DRAFT");
  if (!(await claim.getByLabel("Category").count())) await claim.getByRole("button", { name: "Add line" }).click();
  await claim.getByLabel("Category").fill("Travel");
  await claim.getByLabel("Expense date").fill(iso(mondayInWeeks(-1)));
  await claim.getByLabel("Description").fill("e2e taxi to client");
  await claim.getByLabel("Amount").fill("2500.00");
  await claim.getByRole("button", { name: "Save draft" }).click();
  await expect(claim.getByRole("heading", { level: 2 })).toContainText("2500");

  const receipts = alice.getByRole("region", { name: "Claim receipts" });
  await receipts.getByLabel(/Upload receipt/).setInputFiles({ name: "taxi.pdf", mimeType: "application/pdf", buffer: receipt });
  await receipts.getByRole("button", { name: "Upload receipt", exact: true }).click();
  await expect(receipts.getByRole("button", { name: "Preview / download taxi.pdf" })).toBeVisible();

  await claim.getByRole("button", { name: "Submit claim", exact: true }).click();
  await expect(claim.getByRole("heading", { level: 2 })).toContainText("SUBMITTED");

  const head = await pageAs(browser, "head", "/claims/review");
  await head.getByRole("button", { name: new RegExp(`Employee ${seeded().ids.alice}`) }).first().click();
  const review = head.getByRole("region", { name: "Review claim" });
  await review.getByRole("button", { name: "Preview / download taxi.pdf" }).click();
  const link = review.getByRole("link", { name: "Open receipt / download" });
  await expect(link).toBeVisible();
  const fetched = await head.request.get((await link.getAttribute("href"))!);
  expect(Buffer.compare(await fetched.body(), receipt)).toBe(0);

  await review.getByRole("button", { name: "Approve for reimbursement" }).click();
  await expect(review).toHaveCount(0); // the decision closes the review and leaves the inbox

  // The employee's own list shows the final state.
  await alice.getByRole("button", { name: "Reload claims" }).click();
  await expect(alice.getByRole("button", { name: /^APPROVED · .* 2500/ })).toBeVisible();
});
