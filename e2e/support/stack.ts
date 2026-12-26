import fs from "node:fs";
import path from "node:path";
import { test, type Browser } from "@playwright/test";
import { storageState, type Role } from "./accounts";

const SETS: Record<string, string[]> = {
  core: ["identity", "org", "notification", "employee", "leave", "gateway"],
};

/** Services the running e2e stack was started with (e2e/stack/stack.mjs, E2E_SERVICES). */
export function runningServices(): string[] | "all" {
  const file = path.resolve(__dirname, "../.stack/service-set");
  const set = fs.existsSync(file) ? fs.readFileSync(file, "utf8").trim() : "all";
  if (set === "all") return "all";
  return set.split(",").flatMap((s) => SETS[s] ?? [s]);
}

/**
 * Fails the test at once, with the reason, when the stack lacks a service it needs, instead of a
 * confusing timeout later. The full suite runs against E2E_SERVICES=all (the CI default).
 */
export function requireServices(...names: string[]) {
  test.beforeEach(() => {
    const running = runningServices();
    const missing = running === "all" ? [] : names.filter((n) => !running.includes(n));
    if (missing.length) throw new Error(`e2e stack is missing ${missing.join(", ")}; start it with E2E_SERVICES=all (or include them)`);
  });
}

/** A page signed in as a role, from the cookies the setup project saved. */
export async function pageAs(browser: Browser, role: Role, url?: string) {
  const context = await browser.newContext({ storageState: storageState(role) });
  const page = await context.newPage();
  if (url) await page.goto(url);
  return page;
}
