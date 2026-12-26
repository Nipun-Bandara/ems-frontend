// Shared plumbing for the disposable e2e stack (docs/testing.md).
//
// Safety model: everything here addresses the e2e stack by its own container names
// (ems-e2e-*) and loopback ports. Destructive operations (snapshot, reset) additionally
// require EMS_E2E=true, the compose project label "ems-e2e" on the Postgres container,
// and the ems_e2e_guard database that only ems-backend/e2e/db/init.sql creates.
// The development stack (ems-postgres, port 5432) is never addressed.

import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const FRONTEND_DIR = path.resolve(here, "../..");
export const BACKEND_DIR = path.resolve(FRONTEND_DIR, process.env.EMS_BACKEND_DIR ?? "../ems-backend");
export const STATE_DIR = path.join(FRONTEND_DIR, "e2e/.stack");
export const LOG_DIR = path.join(STATE_DIR, "logs");
export const PIDS_FILE = path.join(STATE_DIR, "pids.json");

export const PROJECT = "ems-e2e";
export const PG = "ems-e2e-postgres";
export const FRONTEND_PORT = 3300;
export const FRONTEND_URL = `http://localhost:${FRONTEND_PORT}`;
export const GATEWAY_URL = "http://127.0.0.1:28080";
export const MAILHOG_URL = "http://127.0.0.1:58025";
export const LEAVE_FAULT_URL = "http://127.0.0.1:28185";

export const DATABASES = [
  "identity_db", "org_db", "employee_db", "leave_db", "timesheet_db", "claim_db",
  "recruitment_db", "engagement_db", "document_db", "notification_db",
];

/** Backend services, in start order. port = HTTP, mgmt = actuator (never routed). */
export const SERVICES = [
  { name: "identity", module: "identity-service", port: 28081, mgmt: 38081, db: "identity_db" },
  { name: "org", module: "org-service", port: 28084, mgmt: 38084, db: "org_db" },
  { name: "notification", module: "notification-service", port: 28091, mgmt: 38091, db: "notification_db" },
  { name: "employee", module: "employee-service", port: 28083, mgmt: 38083, db: "employee_db" },
  { name: "leave", module: "leave-service", port: 28085, mgmt: 38085, db: "leave_db", launcher: "com.ems.leave_service.e2e.E2eLeaveServer" },
  { name: "timesheet", module: "timesheet-service", port: 28086, mgmt: 38086, db: "timesheet_db" },
  { name: "claim", module: "claim-service", port: 28087, mgmt: 38087, db: "claim_db" },
  { name: "recruitment", module: "recruitment-service", port: 28088, mgmt: 38088, db: "recruitment_db" },
  { name: "engagement", module: "engagement-service", port: 28089, mgmt: 38089, db: "engagement_db" },
  { name: "document", module: "document-service", port: 28090, mgmt: 38090, db: "document_db" },
  { name: "gateway", module: "api-gateway", port: 28080, mgmt: 38080 },
];

const byName = Object.fromEntries(SERVICES.map((s) => [s.name, s]));
const url = (name) => `http://127.0.0.1:${byName[name].port}`;

/** Environment for one service. Development profile (fault hooks, generated JWT keys), e2e infra. */
export function serviceEnv(service) {
  const env = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    EMS_E2E: "true",
    SPRING_PROFILES_ACTIVE: "development",
    SERVER_PORT: String(service.port),
    MANAGEMENT_PORT: String(service.mgmt),
    DB_USERNAME: "ems",
    DB_PASSWORD: "ems_e2e",
    RABBITMQ_HOST: "127.0.0.1",
    RABBITMQ_PORT: "55672",
    RABBITMQ_USERNAME: "ems",
    RABBITMQ_PASSWORD: "ems_e2e",
    REDIS_HOST: "127.0.0.1",
    REDIS_PORT: "56379",
    STORAGE_ENABLED: "true",
    STORAGE_ENDPOINT: "http://127.0.0.1:59000",
    STORAGE_PUBLIC_ENDPOINT: "http://localhost:59000",
    STORAGE_REGION: "us-east-1",
    STORAGE_ACCESS_KEY: "ems_e2e_minio",
    STORAGE_SECRET_KEY: "ems_e2e_minio",
    STORAGE_PATH_STYLE_ACCESS: "true",
    STORAGE_ALLOWED_ORIGINS: `${FRONTEND_URL},http://127.0.0.1:${FRONTEND_PORT}`,
    MAIL_HOST: "127.0.0.1",
    MAIL_PORT: "51025",
    MAIL_SMTP_AUTH: "false",
    MAIL_SMTP_STARTTLS: "false",
    MAIL_FROM: "no-reply@e2e.test",
    FRONTEND_URL,
    // Deterministic drafts: the template generator only, never a model call.
    LETTER_AI_ENABLED: "false",
    LETTER_AI_API_KEY: "",
    LETTER_ORGANISATION_NAME: "E2E Org",
    LETTER_ZONE: "Asia/Colombo",
    // Fast workers so the suite polls final states instead of waiting on intervals.
    LETTER_GENERATION_POLL_INTERVAL: "500ms",
    LETTER_RENDER_POLL_INTERVAL: "500ms",
    ORGANIZATION_TIMEZONE: "Asia/Colombo",
    ENGAGEMENT_TIMEZONE: "Asia/Colombo",
    RECRUITMENT_TIMEZONE: "Asia/Colombo",
    CLAIM_CURRENCY: "LKR",
    EMS_TRACING_SAMPLING_PROBABILITY: "0",
    EMS_E2E_DB_PORT: "55432",
    // One hour, so role sessions saved by the setup project outlive a full run. The refresh
    // path is exercised explicitly by the session test instead of by waiting for expiry.
    JWT_EXPIRATION: "3600000",
    JWT_REFRESH_EXPIRATION: "86400000",
  };
  // Spring's own property names as well, so a service whose YAML does not map one of the variables
  // above still cannot fall back to its defaults (which point at the development stack).
  Object.assign(env, {
    SPRING_RABBITMQ_HOST: env.RABBITMQ_HOST,
    SPRING_RABBITMQ_PORT: env.RABBITMQ_PORT,
    SPRING_RABBITMQ_USERNAME: env.RABBITMQ_USERNAME,
    SPRING_RABBITMQ_PASSWORD: env.RABBITMQ_PASSWORD,
    SPRING_DATA_REDIS_HOST: env.REDIS_HOST,
    SPRING_DATA_REDIS_PORT: env.REDIS_PORT,
  });
  if (service.db) {
    env.DB_URL = `jdbc:postgresql://127.0.0.1:55432/${service.db}`;
    env.SPRING_DATASOURCE_URL = env.DB_URL;
    env.SPRING_DATASOURCE_USERNAME = env.DB_USERNAME;
    env.SPRING_DATASOURCE_PASSWORD = env.DB_PASSWORD;
  }
  if (service.name === "gateway") {
    Object.assign(env, {
      IDENTITY_SERVICE_URL: url("identity"),
      ORG_SERVICE_URL: url("org"),
      EMPLOYEE_SERVICE_URL: url("employee"),
      LEAVE_SERVICE_URL: url("leave"),
      TIMESHEET_SERVICE_URL: url("timesheet"),
      CLAIM_SERVICE_URL: url("claim"),
      RECRUITMENT_SERVICE_URL: url("recruitment"),
      ENGAGEMENT_SERVICE_URL: url("engagement"),
      DOCUMENT_SERVICE_URL: url("document"),
      NOTIFICATION_SERVICE_URL: url("notification"),
      JWKS_URI: `${url("identity")}/.well-known/jwks.json`,
      ALLOWED_ORIGINS: FRONTEND_URL,
      // The BFF sends every user's traffic from one IP, so the gateway's fixed 50 req/min per-IP
      // limiter would throttle the whole suite. It fails open when its Redis is unreachable; this
      // port has nothing listening. The limiter keeps its own unit tests (docs/testing.md).
      REDIS_HOST: "127.0.0.1",
      REDIS_PORT: "56399",
      SPRING_DATA_REDIS_HOST: "127.0.0.1",
      SPRING_DATA_REDIS_PORT: "56399",
      MANAGEMENT_HEALTH_REDIS_ENABLED: "false",
    });
  }
  if (service.name === "leave") env.E2E_FAULT_PORT = "28185";
  return env;
}

export const JVM_OPTS = [
  "-Xms48m", "-Xmx192m", "-Xss512k", "-XX:+UseSerialGC", "-XX:TieredStopAtLevel=1",
  "-XX:ReservedCodeCacheSize=64m", "-XX:MaxMetaspaceSize=192m", "-Djava.security.egd=file:/dev/./urandom",
];

export function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: "utf8", ...opts });
  if (r.status !== 0 && !opts.allowFail) {
    throw new Error(`${cmd} ${args.join(" ")} failed (${r.status}):\n${r.stderr || r.stdout}`);
  }
  return r;
}

export function compose(...args) {
  return run("docker", ["compose", "-p", PROJECT, "-f", path.join(BACKEND_DIR, "e2e/compose.yml"), ...args], { stdio: "inherit" });
}

/** psql inside the e2e Postgres container. Never a host connection, so never the dev server. */
export function psql(db, sql, { allowFail = false } = {}) {
  return run("docker", ["exec", "-i", PG, "psql", "-v", "ON_ERROR_STOP=1", "-U", "ems", "-d", db, "-Atc", sql], { allowFail }).stdout.trim();
}

/** Refuses unless this is unmistakably the disposable e2e database server. */
export function assertE2eTarget() {
  if (process.env.EMS_E2E !== "true") throw new Error("Refusing: set EMS_E2E=true to run destructive e2e tooling");
  const label = run("docker", ["inspect", "-f", '{{ index .Config.Labels "com.docker.compose.project" }}', PG], { allowFail: true });
  if (label.status !== 0 || label.stdout.trim() !== PROJECT) {
    throw new Error(`Refusing: container ${PG} is not part of compose project ${PROJECT}`);
  }
  const guard = psql("postgres", "SELECT count(*) FROM pg_database WHERE datname = 'ems_e2e_guard'");
  if (guard !== "1") throw new Error("Refusing: ems_e2e_guard database missing; this is not the e2e server");
}

export function readPids() {
  try {
    return JSON.parse(fs.readFileSync(PIDS_FILE, "utf8"));
  } catch {
    return {};
  }
}

export function writePids(pids) {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.writeFileSync(PIDS_FILE, JSON.stringify(pids, null, 2));
}

export function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export function startProcess(name, cmd, args, env, cwd) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  const log = fs.openSync(path.join(LOG_DIR, `${name}.log`), "w");
  const child = spawn(cmd, args, { env, cwd, detached: true, stdio: ["ignore", log, log] });
  child.unref();
  return child.pid;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Polls fn until it returns a truthy value; fails with the last error after timeoutMs. */
export async function waitFor(what, fn, { timeoutMs = 120_000, intervalMs = 500 } = {}) {
  const deadline = Date.now() + timeoutMs;
  let last;
  while (Date.now() < deadline) {
    try {
      const v = await fn();
      if (v) return v;
    } catch (e) {
      last = e;
    }
    await sleep(intervalMs);
  }
  throw new Error(`Timed out waiting for ${what}${last ? `: ${last.message}` : ""}`);
}

export async function healthy(service) {
  const r = await fetch(`http://127.0.0.1:${service.mgmt}/actuator/health`).catch(() => null);
  if (!r) return false;
  const body = await r.json().catch(() => ({}));
  return body.status === "UP";
}
