import fs from "node:fs";
import path from "node:path";

type Account = { email: string; username: string; firstName: string; lastName: string; role: string; manager?: string };
type Fixture = { password: string; department: string; project: string; accounts: Record<Role, Account>; leave: { typeCode: string; typeName: string; days: number } };

export type Role = "admin" | "hr" | "head" | "alice" | "bob";

const root = path.resolve(__dirname, "..");
export const fixture: Fixture = JSON.parse(fs.readFileSync(path.join(root, "fixtures/accounts.json"), "utf8"));

/** Ids the seed recorded (e2e/.stack/seed.json); stable across resets because the snapshot is. */
export function seeded(): { ids: Record<Role, number>; departmentId: number; teamId: number; projectId: number; leaveTypeId: string } {
  return JSON.parse(fs.readFileSync(path.join(root, ".stack/seed.json"), "utf8"));
}

export const account = (role: Role) => fixture.accounts[role];
export const fullName = (role: Role) => `${account(role).firstName} ${account(role).lastName}`;
export const storageState = (role: Role) => path.join(root, ".auth", `${role}.json`);
