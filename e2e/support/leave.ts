import { expect, type Page } from "@playwright/test";
import { fixture } from "./accounts";

/**
 * The "Available" cell of a balance row on the leave page, as a number, for the year a date
 * falls in (balances are per calendar year; the page opens on the current one).
 */
export async function available(page: Page, date: string, typeName = fixture.leave.typeName): Promise<number> {
  const year = date.slice(0, 4);
  const field = page.getByLabel("Year", { exact: true });
  if ((await field.inputValue()) !== year) {
    // Wait for that year's balances, so the table is not read while it still shows the old year.
    const loaded = page.waitForResponse((r) => r.url().includes("/api/leaves/balances/me") && r.url().includes(`year=${year}`));
    await field.fill(year);
    const response = await loaded;
    expect(response.status(), `GET /api/leaves/balances/me?year=${year} failed: ${await response.text().catch(() => "")}`.slice(0, 300)).toBe(200);
  }
  const balances = page.getByRole("region", { name: "My balances" });
  const row = balances.getByRole("row").filter({ has: page.getByRole("rowheader", { name: typeName }) });
  await expect(row).toBeVisible();
  // Columns: Leave type | Entitlement | Adjustments | Taken | Reserved | Available
  return Number(await row.getByRole("cell").nth(4).innerText());
}

/** Fills and submits the request form; returns the created request id from the API response. */
export async function submitLeave(page: Page, start: string, end: string, reason: string): Promise<string> {
  const form = page.getByRole("region", { name: "Request leave" });
  await form.getByLabel("Request leave type").selectOption({ label: fixture.leave.typeName });
  await form.getByLabel("Start date").fill(start);
  await form.getByLabel("End date").fill(end);
  await form.getByLabel("Request reason").fill(reason);
  await expect(form.getByText(/Server estimate:/)).toBeVisible();
  const created = page.waitForResponse((r) => r.request().method() === "POST" && /\/api\/leaves\/requests$/.test(r.url()));
  await form.getByRole("button", { name: "Submit leave request" }).click();
  const response = await created;
  expect(response.status(), await response.text()).toBe(201);
  return (await response.json()).id as string;
}

/** The request card (an <article>) carrying this unique reason text. */
export const card = (page: Page, reason: string) => page.getByRole("article").filter({ hasText: reason });
