import { expect, test, type Page } from "@playwright/test";
import { openPdf } from "../../support/files";
import { pageAs, requireServices } from "../../support/stack";

requireServices("document", "employee");

const acceptDialogs = (page: Page) => page.on("dialog", (d) => d.accept());

test("letter request → template draft → PDF → issue → employee download; another employee is denied", { tag: "@staging" }, async ({ browser }) => {
  // Employee asks for a letter.
  const alice = await pageAs(browser, "alice", "/letters");
  await alice.getByRole("radio", { name: /employment confirmation/i }).check();
  await alice.getByLabel("Purpose").fill("e2e visa application");
  await alice.getByLabel("Addressed to").fill("E2E Embassy");
  await alice.getByRole("button", { name: "Submit request" }).click();
  await alice.getByRole("link", { name: "View it" }).click();
  await expect(alice).toHaveURL(/\/letters\/[0-9a-f-]{36}$/);
  const id = alice.url().split("/").pop()!;
  await expect(alice.getByText("Waiting for HR review").first()).toBeVisible();

  // HR approves it, generates a deterministic template draft, approves the draft, renders, issues.
  const hr = await pageAs(browser, "hr", `/letters/${id}`);
  acceptDialogs(hr);
  await hr.getByRole("button", { name: "Approve for generation" }).click();
  await hr.getByRole("button", { name: "Generate from template" }).click();
  const draft = hr.getByRole("region", { name: "Letter draft" });
  await expect(draft.getByLabel("Letter text")).toHaveValue(/E2E Embassy/, { timeout: 60_000 });
  await draft.getByRole("button", { name: "Approve draft" }).click();
  await expect(draft.getByRole("button", { name: "Draft approved" })).toBeVisible();

  const issue = hr.getByRole("region", { name: "Issue letter" });
  await issue.getByRole("button", { name: /^Prepare PDF of draft v/ }).click();
  await expect(issue.getByRole("button", { name: "Issue letter" })).toBeVisible({ timeout: 60_000 });
  await issue.getByRole("button", { name: "Issue letter" }).click();
  await expect(hr.getByText("Issued").first()).toBeVisible({ timeout: 30_000 });

  // Employee downloads the issued PDF; the bytes are a real PDF.
  await alice.reload();
  const issued = alice.getByRole("region", { name: "Issued letter" });
  await issued.getByRole("button", { name: "Download PDF" }).click();
  const link = issued.getByRole("link", { name: /^Open / });
  await expect(link).toBeVisible();
  const [popup] = await Promise.all([alice.waitForEvent("popup"), link.click()]);
  const pdf = await alice.request.get((await link.getAttribute("href"))!);
  expect(pdf.headers()["content-type"]).toContain("application/pdf");
  const opened = await openPdf(await pdf.body()); // throws, failing the test, if it is not a PDF
  expect(opened.pages, "issued letter must open as a PDF with at least one page").toBeGreaterThan(0);
  await popup.close();

  // A second employee cannot see or download it, through the API or the page.
  const bob = await pageAs(browser, "bob");
  for (const path of [`/api/documents/letters/${id}`, `/api/documents/letters/${id}/issued`, `/api/documents/letters/${id}/issued/download`]) {
    const res = await bob.request.get(path);
    expect([403, 404], `${path} must be denied to another employee`).toContain(res.status());
  }
  await bob.goto(`/letters/${id}`);
  await expect(bob.getByRole("region", { name: "Issued letter" })).toHaveCount(0);
  await expect(bob.getByText("E2E Embassy")).toHaveCount(0);
});
