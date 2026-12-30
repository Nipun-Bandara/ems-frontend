import fs from "node:fs";
import path from "node:path";
import { fixture, isStaging, type Role } from "./accounts";

// Every run starts from the seeded snapshot. reset() refuses unless the target is the
// disposable ems-e2e stack (guard database + compose label), see e2e/stack/lib.mjs.
//
// E2E_TARGET=staging: a real, persistent environment. Nothing is reset or seeded; the role
// accounts must exist there already. Each one signs in through the BFF, its roles are checked
// against the fixture, and the ids the specs use are written where the seed would write them.
export default async function globalSetup() {
  if (isStaging) return stagingSetup();
  process.env.EMS_E2E = "true";
  if (process.env.E2E_SKIP_RESET === "true") return;
  const { reset } = await import("../stack/stack.mjs");
  await reset();
}

async function stagingSetup() {
  const base = process.env.E2E_BASE_URL;
  if (!base?.startsWith("https://")) throw new Error("E2E_TARGET=staging needs E2E_BASE_URL, the staging https URL");
  const ids = {} as Record<Role, number>;
  const problems: string[] = [];
  for (const role of Object.keys(fixture.accounts) as Role[]) {
    const a = fixture.accounts[role];
    const res = await fetch(new URL("/api/auth/login", base), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: a.email, password: fixture.password }),
    });
    if (res.status !== 200) {
      problems.push(`${role} (${a.email}): sign-in answered ${res.status}`);
      continue;
    }
    const user = (await res.json()) as { userId: number; roles?: string[] };
    if (!(user.roles ?? []).includes(a.role)) problems.push(`${role} (${a.email}): has roles ${JSON.stringify(user.roles)}, needs ${a.role}`);
    ids[role] = user.userId;
  }
  if (problems.length) {
    throw new Error(`staging role accounts are not ready (docs/cd.md, "Staging"):\n  ${problems.join("\n  ")}`);
  }
  const dir = path.resolve(__dirname, "../.stack");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "seed.json"), JSON.stringify({ ids }, null, 2));
  fs.writeFileSync(path.join(dir, "service-set"), "all");
}
