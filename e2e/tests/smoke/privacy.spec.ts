import { expect, test } from "@playwright/test";
import { fullName, seeded, storageState } from "../../support/accounts";

test.describe("private data", { tag: ["@smoke", "@staging"] }, () => {
  test.use({ storageState: storageState("bob") });

  test("a second employee cannot read another employee's profile or CV", async ({ page }) => {
    const alice = seeded().ids.alice;
    for (const path of [`/api/employees/${alice}`, `/api/employees/${alice}/cv`]) {
      const res = await page.request.get(path);
      expect(res.status(), `${path} must be denied`).toBe(403);
    }
    await page.goto("/profile");
    await expect(page.getByText(fullName("bob")).first()).toBeVisible();
    await expect(page.getByText(fullName("alice"))).toHaveCount(0);
  });
});
