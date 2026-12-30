import { expect, test, type Browser } from "@playwright/test";
import { storageState, type Role } from "../../support/accounts";
import { iso, mondayInWeeks } from "../../support/dates";
import { available, card, submitLeave } from "../../support/leave";

const LEAVE_FAULTS = process.env.E2E_LEAVE_FAULT_URL ?? "http://127.0.0.1:28185";

async function as(browser: Browser, role: Role) {
  const context = await browser.newContext({ storageState: storageState(role) });
  const page = await context.newPage();
  await page.goto("/leave-management");
  return page;
}

/** The manager approves from the reviewer inbox, through the confirmation dialog. */
async function approve(browser: Browser, reason: string) {
  const head = await as(browser, "head");
  const request = card(head, reason);
  await request.getByLabel("Review reason").fill("Approved in e2e");
  await request.getByRole("button", { name: "Approve request" }).click();
  await head.getByRole("dialog").getByRole("button", { name: "Confirm approval" }).click();
  await head.context().close();
}

/** Reloads until the card reports the final status; the approval saga runs asynchronously. */
async function waitForStatus(page: import("@playwright/test").Page, reason: string, status: string) {
  await expect(async () => {
    await page.reload();
    await expect(card(page, reason).getByRole("heading")).toContainText(status, { timeout: 3_000 });
  }).toPass({ timeout: 90_000, intervals: [1_000, 2_000] });
}

// Not @staging: fixed weeks and a finite balance cannot repeat on a persistent environment, and
// the forced-failure case needs the e2e stack's fault hook.
test.describe("leave", { tag: "@smoke" }, () => {
  test("employee submits, manager approves, and the balance is charged", async ({ browser }) => {
    const alice = await as(browser, "alice");
    const day = iso(mondayInWeeks(3));
    const before = await available(alice, day);
    const reason = `e2e approve ${Date.now()}`;

    await submitLeave(alice, day, day, reason);
    await expect(card(alice, reason).getByRole("heading")).toContainText("PENDING");
    await approve(browser, reason);

    await waitForStatus(alice, reason, "APPROVED");
    expect(await available(alice, day)).toBe(before - 1);
  });

  test("a forced approval failure compensates and restores the balance", async ({ browser, request }) => {
    const alice = await as(browser, "alice");
    const day = iso(mondayInWeeks(4));
    const before = await available(alice, day);
    const reason = `e2e compensation ${Date.now()}`;

    const id = await submitLeave(alice, day, day, reason);
    await alice.reload();
    expect(await available(alice, day)).toBe(before - 1); // reserved while pending

    // Test-only hook (leave-service E2eLeaveServer): the calendar step of this request fails
    // permanently, so approval must compensate instead of charging the balance.
    const armed = await request.post(`${LEAVE_FAULTS}/faults/calendar/${id}`);
    expect(armed.status()).toBe(204);

    await approve(browser, reason);
    await waitForStatus(alice, reason, "APPROVAL FAILED");
    expect(await available(alice, day)).toBe(before);
  });
});
