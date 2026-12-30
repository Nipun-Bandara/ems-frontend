import { expect, test } from "@playwright/test";
import { seeded, storageState } from "../../support/accounts";
import { tinyPdf } from "../../support/files";

test.describe("profile", { tag: "@staging" }, () => {
  test.use({ storageState: storageState("alice") });

  test("employee uploads a CV and gets the same file back through a signed link", async ({ page }) => {
    const pdf = tinyPdf("Alice e2e CV");
    await page.goto("/profile");
    await expect(page.getByText("No CV uploaded yet.")).toBeVisible();

    await page.getByLabel("Upload CV").setInputFiles({ name: "alice-cv.pdf", mimeType: "application/pdf", buffer: pdf });
    await expect(page.getByRole("button", { name: "Download CV" })).toBeVisible();

    // Survives a reload: the upload was confirmed server-side, not only held in client state.
    await page.reload();
    await expect(page.getByRole("button", { name: "Download CV" })).toBeVisible();

    const cv = await (await page.request.get(`/api/employees/${seeded().ids.alice}/cv`)).json();
    const stored = await page.request.get(cv.downloadUrl);
    expect(stored.ok()).toBe(true);
    expect(Buffer.compare(await stored.body(), pdf)).toBe(0);
  });
});
