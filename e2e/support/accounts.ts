import fs from "node:fs";
import path from "node:path";

type Account = { email: string; username: string; firstName: string; lastName: string; role: string; manager?: string };
type Fixture = { password: string; department: string; project: string; accounts: Record<Role, Account>; leave: { typeCode: string; typeName: string; days: number } };

export type Role = "admin" | "hr" | "head" | "alice" | "bob";

const root = path.resolve(__dirname, "..");
const committed: Fixture = JSON.parse(fs.readFileSync(path.join(root, "fixtures/accounts.json"), "utf8"));

/**
 * E2E_TARGET=staging runs the suite against a real environment (docs/cd.md, "Staging"): the
 * role accounts there are provisioned once by an operator and given to the suite as the
 * E2E_STAGING_ACCOUNTS secret, `{"password": "...", "accounts": {"admin": {"email": ...,
 * "username": ..., "firstName": ..., "lastName": ...}, "hr": ..., "head": ..., "alice": ...,
 * "bob": ...}}`, never committed. Roles and reporting lines are the committed fixture's.
 */
export const isStaging = process.env.E2E_TARGET === "staging";

function stagingFixture(): Fixture {
  const raw = process.env.E2E_STAGING_ACCOUNTS;
  if (!raw) throw new Error("E2E_TARGET=staging needs E2E_STAGING_ACCOUNTS (the staging role accounts, a secret)");
  const given = JSON.parse(raw) as { password: string; accounts: Record<Role, Partial<Account>> };
  if (!given.password) throw new Error("E2E_STAGING_ACCOUNTS has no password");
  const accounts = Object.fromEntries(
    (Object.keys(committed.accounts) as Role[]).map((role) => {
      const a = given.accounts?.[role];
      if (!a?.email) throw new Error(`E2E_STAGING_ACCOUNTS has no account for ${role}`);
      return [role, { ...committed.accounts[role], ...a, role: committed.accounts[role].role }];
    }),
  ) as Record<Role, Account>;
  return { ...committed, password: given.password, accounts };
}

export const fixture: Fixture = isStaging ? stagingFixture() : committed;

/** Ids the seed recorded (e2e/.stack/seed.json); stable across resets because the snapshot is. */
export function seeded(): { ids: Record<Role, number>; departmentId: number; teamId: number; projectId: number; leaveTypeId: string } {
  return JSON.parse(fs.readFileSync(path.join(root, ".stack/seed.json"), "utf8"));
}

export const account = (role: Role) => fixture.accounts[role];
export const fullName = (role: Role) => `${account(role).firstName} ${account(role).lastName}`;
export const storageState = (role: Role) => path.join(root, ".auth", `${role}.json`);
