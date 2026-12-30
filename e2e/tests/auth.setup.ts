import { test as setup } from "@playwright/test";
import { storageState, type Role } from "../support/accounts";
import { signIn } from "../support/session";

// One real sign-in per role; specs reuse the cookies through test.use({ storageState }).
for (const role of ["admin", "hr", "head", "alice", "bob"] as Role[]) {
  setup(`sign in as ${role}`, { tag: ["@smoke", "@staging", "@rehearsal"] }, async ({ page }) => {
    await signIn(page, role);
    await page.context().storageState({ path: storageState(role) });
  });
}
