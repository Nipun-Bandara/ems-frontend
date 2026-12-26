// Deterministic seed for the disposable e2e stack (docs/testing.md).
//
// Everything goes through the real public APIs (register, the emailed verification link,
// assignment, profile, leave setup) except one step: the first SYSTEM_ADMIN is granted by
// SQL, exactly as ems-backend/docs/identity.md tells operators to bootstrap an environment.
// The seed ends only once every outbox row is published and every queue is drained, so the
// snapshot taken afterwards holds a settled state.

import fs from "node:fs";
import path from "node:path";
import { DATABASES, FRONTEND_DIR, GATEWAY_URL, MAILHOG_URL, assertE2eTarget, psql, run, waitFor } from "./lib.mjs";

const fixture = JSON.parse(fs.readFileSync(path.join(FRONTEND_DIR, "e2e/fixtures/accounts.json"), "utf8"));
const { password } = fixture;

async function api(method, route, { token, body, expect = [200, 201, 204] } = {}) {
  const res = await fetch(`${GATEWAY_URL}${route}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!expect.includes(res.status)) throw new Error(`${method} ${route} -> ${res.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

async function verificationToken(email) {
  return waitFor(`verification mail for ${email}`, async () => {
    const res = await fetch(`${MAILHOG_URL}/api/v2/search?kind=to&query=${encodeURIComponent(email)}`);
    const { items = [] } = await res.json();
    for (const m of items) {
      const encoding = (m.Content.Headers["Content-Transfer-Encoding"] ?? [""])[0].toLowerCase();
      const body = encoding === "quoted-printable" ? decodeQuotedPrintable(m.Content.Body) : m.Content.Body;
      const t = body.match(/token=([A-Za-z0-9_\-.~%]+)/);
      if (t) return decodeURIComponent(t[1]);
    }
    return null;
  });
}

function decodeQuotedPrintable(s) {
  return s.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

const login = async (email) => (await api("POST", "/api/auth/login", { body: { email, password } })).token;

/** Outbox rows all published and every queue empty, three checks in a row. */
async function settled() {
  let quiet = 0;
  await waitFor("events to settle", async () => {
    let pending = 0;
    for (const db of DATABASES) {
      const has = psql(db, "SELECT to_regclass('public.outbox_event') IS NOT NULL");
      if (has === "t") pending += Number(psql(db, "SELECT count(*) FROM outbox_event WHERE sent_at IS NULL"));
    }
    const queues = run("docker", ["exec", "ems-e2e-rabbitmq", "rabbitmqctl", "-q", "list_queues", "messages", "--no-table-headers"]).stdout;
    pending += queues.split(/\s+/).filter(Boolean).reduce((n, v) => n + Number(v), 0);
    quiet = pending === 0 ? quiet + 1 : 0;
    return quiet >= 3;
  }, { timeoutMs: 120_000, intervalMs: 1000 });
}

export async function seed() {
  assertE2eTarget();
  const ids = {};
  const accounts = Object.entries(fixture.accounts);

  for (const [key, a] of accounts) {
    const r = await api("POST", "/api/auth/register", { body: { email: a.email, username: a.username, password } });
    ids[key] = r.userId;
  }
  for (const [, a] of accounts) {
    await api("GET", `/api/auth/verify?token=${encodeURIComponent(await verificationToken(a.email))}`);
  }

  // Bootstrap the first administrator (ems-backend/docs/identity.md); everything after is API.
  psql("identity_db",
    `INSERT INTO user_roles (role_id, user_id, assigned_at) SELECT r.role_id, ${ids.admin}, now() ` +
    `FROM roles r WHERE r.role_name = 'SYSTEM_ADMIN' ON CONFLICT DO NOTHING`);
  const admin = await login(fixture.accounts.admin.email);

  const dept = await api("POST", "/api/departments", { token: admin, body: { departmentName: fixture.department, description: "e2e" } });
  const departmentId = dept.departmentId ?? dept.id;

  for (const [key, a] of accounts) {
    if (key === "admin") continue;
    // The department reaches identity's replica by event; retry until it is there.
    await waitFor(`assignment of ${key}`, () =>
      api("PUT", `/api/users/${ids[key]}/assignment`, { token: admin, body: { role: a.role, departmentId } }).then(() => true),
    { timeoutMs: 60_000 });
  }

  // A team led by the head, with both employees, owning one active project: what timesheet rows
  // are booked against (org events project it into timesheet-service).
  const team = await api("POST", "/api/teams", {
    token: admin, body: { name: "E2E Team", departmentId, leadUserId: ids.head },
  });
  const teamId = team.id ?? team.teamId;
  for (const key of ["alice", "bob"]) {
    await api("POST", `/api/teams/${teamId}/members`, { token: admin, body: { userId: ids[key] } });
  }
  const project = await api("POST", "/api/projects", {
    token: admin, body: { name: fixture.project, description: "e2e", teamId, status: "ACTIVE" },
  });

  const hr = await login(fixture.accounts.hr.email);
  for (const [key, a] of accounts) {
    const body = {
      firstName: a.firstName,
      lastName: a.lastName,
      joinDate: "2024-01-15",
      ...(a.manager ? { reportingManagerUserId: ids[a.manager] } : {}),
    };
    // The profile row is created from user.verified; retry until it exists.
    await waitFor(`profile of ${key}`, () => api("PUT", `/api/employees/${ids[key]}`, { token: hr, body }).then(() => true), { timeoutMs: 60_000 });
  }
  await settled();

  const type = await api("POST", "/api/leaves/types", {
    token: hr, body: { code: fixture.leave.typeCode, name: fixture.leave.typeName, active: true },
  });
  const year = new Date().getFullYear();
  for (const key of ["alice", "bob"]) {
    for (const y of [year, year + 1]) {
      await waitFor(`entitlement ${key} ${y}`, () => api("POST", "/api/leaves/entitlements", {
        token: hr, body: { employeeId: ids[key], typeId: type.id, year: y, days: fixture.leave.days, reason: "e2e seed" },
      }).then(() => true), { timeoutMs: 60_000 });
    }
  }
  await settled();

  fs.writeFileSync(path.join(FRONTEND_DIR, "e2e/.stack/seed.json"), JSON.stringify({ ids, departmentId, teamId, projectId: project.id ?? project.projectId, leaveTypeId: type.id }, null, 2));
  console.log(`  seeded users ${JSON.stringify(ids)}`);
}
