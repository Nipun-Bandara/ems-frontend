#!/usr/bin/env node
// Disposable end-to-end stack: e2e infra containers, the real backend services and the
// production frontend build, all on their own ports (docs/testing.md).
//
//   node e2e/stack/stack.mjs build     # package backend jars + the leave fault launcher
//   node e2e/stack/stack.mjs up        # infra, services, frontend; seeds + snapshots once
//   node e2e/stack/stack.mjs reset     # restore the seeded snapshot (guarded)
//   node e2e/stack/stack.mjs status
//   node e2e/stack/stack.mjs down      # stop what `up` started, discard all e2e data
//
// The backend checkout comes from EMS_BACKEND_DIR (default ../ems-backend).

import fs from "node:fs";
import path from "node:path";
import {
  BACKEND_DIR, DATABASES, FRONTEND_DIR, FRONTEND_PORT, FRONTEND_URL, GATEWAY_URL, JVM_OPTS, LOG_DIR,
  MAILHOG_URL, SERVICES, STATE_DIR, alive, assertE2eTarget, compose, healthy, psql, readPids, run,
  serviceEnv, startProcess, waitFor, writePids,
} from "./lib.mjs";
import { seed } from "./seed.mjs";

process.env.EMS_E2E = "true";
const LEAVE_CP = path.join(STATE_DIR, "leave-test-classpath.txt");

function jarOf(module) {
  const dir = path.join(BACKEND_DIR, module, "target");
  const jar = fs.existsSync(dir) && fs.readdirSync(dir).find((f) => /-SNAPSHOT\.jar$/.test(f));
  if (!jar) throw new Error(`No jar for ${module}; run: node e2e/stack/stack.mjs build`);
  return path.join(dir, jar);
}

function build() {
  const mvn = (args) => run("mvn", ["-B", "-q", ...args, "-Dspotless.check.skip=true"], { cwd: BACKEND_DIR, stdio: "inherit" });
  mvn(["package", "-DskipTests"]);
  mvn(["test-compile", "-pl", "leave-service"]);
  fs.mkdirSync(STATE_DIR, { recursive: true });
  mvn(["dependency:build-classpath", "-pl", "leave-service", "-Dmdep.includeScope=test", `-Dmdep.outputFile=${LEAVE_CP}`]);
}

function commandFor(service) {
  if (service.launcher) {
    if (!fs.existsSync(LEAVE_CP)) throw new Error("No leave test classpath; run: node e2e/stack/stack.mjs build");
    const target = path.join(BACKEND_DIR, service.module, "target");
    const cp = [path.join(target, "test-classes"), path.join(target, "classes"), fs.readFileSync(LEAVE_CP, "utf8").trim()].join(path.delimiter);
    return ["java", [...JVM_OPTS, "-cp", cp, service.launcher]];
  }
  return ["java", [...JVM_OPTS, "-jar", jarOf(service.module)]];
}

const snapshotExists = () =>
  psql("postgres", `SELECT count(*) FROM pg_database WHERE datname LIKE '%\\_seed'`) === String(DATABASES.length);

/** core = what the @smoke suite touches; all = every service (the full suite). */
const SETS = {
  core: ["identity", "org", "notification", "employee", "leave", "gateway"],
  all: SERVICES.map((s) => s.name),
};

/** E2E_SERVICES: "all" (default), or a comma list of set names and service names, e.g. core,timesheet. */
function servicesFor(set) {
  const names = set === "all" ? SETS.all : set.split(",").flatMap((n) => SETS[n] ?? [n]);
  const unknown = names.filter((n) => !SERVICES.some((s) => s.name === n));
  if (unknown.length) throw new Error(`Unknown e2e services: ${unknown.join(", ")}`);
  if (!names.includes("gateway")) names.push("gateway");
  return SERVICES.filter((s) => names.includes(s.name));
}

function selected() {
  const set = process.env.E2E_SERVICES ?? "all";
  return { set, services: servicesFor(set) };
}

const SET_FILE = path.join(STATE_DIR, "service-set");
export const runningSet = () => (fs.existsSync(SET_FILE) ? fs.readFileSync(SET_FILE, "utf8").trim() : null);

async function up() {
  const { set, services } = selected();
  const previous = runningSet();
  if (previous && previous !== set && Object.values(readPids()).some(alive)) {
    throw new Error(`The stack is running the '${previous}' set; run down first, then up with E2E_SERVICES=${set}`);
  }
  compose("up", "-d", "--wait");
  assertE2eTarget();
  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.writeFileSync(SET_FILE, set);
  const pids = readPids();
  // Services run from a scratch directory so no developer .env.development file is ever imported.
  const cwd = path.join(STATE_DIR, "run");
  fs.mkdirSync(cwd, { recursive: true });
  // At most three JVMs start at once; starting all eleven together starves small machines.
  const pending = services.filter((s) => !(pids[s.name] && alive(pids[s.name])));
  const starting = new Set();
  while (pending.length || starting.size) {
    while (pending.length && starting.size < 3) {
      const s = pending.shift();
      const [cmd, args] = commandFor(s);
      pids[s.name] = startProcess(s.name, cmd, args, serviceEnv(s), cwd);
      writePids(pids);
      starting.add(s);
    }
    for (const s of [...starting]) {
      if (!alive(pids[s.name])) throw new Error(`${s.name} exited; see ${path.join(LOG_DIR, `${s.name}.log`)}`);
      if (await healthy(s)) {
        starting.delete(s);
        console.log(`  ${s.name} up on :${s.port}`);
      }
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  await frontend(pids);
  if (!snapshotExists()) {
    await seed();
    snapshot();
  }
  console.log(`e2e stack ready (${set}): frontend ${FRONTEND_URL}, gateway ${GATEWAY_URL}, mail ${MAILHOG_URL}`);
}

async function frontend(pids) {
  if (pids.frontend && alive(pids.frontend)) return;
  if (process.env.E2E_SKIP_FRONTEND_BUILD !== "true") {
    run("npx", ["next", "build"], { cwd: FRONTEND_DIR, stdio: "inherit", env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" } });
  }
  pids.frontend = startProcess("frontend", "npx", ["next", "start", "-p", String(FRONTEND_PORT)], {
    ...process.env, GATEWAY_INTERNAL_URL: GATEWAY_URL, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1",
  }, FRONTEND_DIR);
  writePids(pids);
  await waitFor("frontend", async () => (await fetch(FRONTEND_URL).catch(() => null))?.ok, { timeoutMs: 120_000 });
  console.log(`  frontend up on :${FRONTEND_PORT}`);
}

/** Copies each seeded database to <name>_seed, the template every reset restores from. */
function snapshot() {
  assertE2eTarget();
  for (const db of DATABASES) {
    psql("postgres", `DROP DATABASE IF EXISTS ${db}_seed`);
    psql("postgres", `ALTER DATABASE ${db} ALLOW_CONNECTIONS false`);
    psql("postgres", `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${db}'`);
    psql("postgres", `CREATE DATABASE ${db}_seed TEMPLATE ${db}`);
    psql("postgres", `ALTER DATABASE ${db} ALLOW_CONNECTIONS true`);
  }
  console.log("  seeded snapshot taken");
}

function purgeQueues() {
  run("docker", ["exec", "ems-e2e-rabbitmq", "sh", "-c",
    'for q in $(rabbitmqctl -q list_queues name --no-table-headers); do rabbitmqctl -q purge_queue "$q" >/dev/null; done']);
}

/** Restores every database from its seeded snapshot and empties the broker, cache, bucket and inbox. */
export async function reset() {
  assertE2eTarget();
  if (!snapshotExists()) throw new Error("No seeded snapshot; run: node e2e/stack/stack.mjs up");
  purgeQueues();
  for (const db of DATABASES) {
    psql("postgres", `ALTER DATABASE ${db} ALLOW_CONNECTIONS false`);
    psql("postgres", `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${db}'`);
    psql("postgres", `DROP DATABASE ${db}`);
    psql("postgres", `CREATE DATABASE ${db} TEMPLATE ${db}_seed`);
  }
  purgeQueues();
  run("docker", ["exec", "ems-e2e-redis", "redis-cli", "FLUSHALL"]);
  run("docker", ["exec", "ems-e2e-minio", "sh", "-c",
    "mc alias set e2e http://127.0.0.1:9000 ems_e2e_minio ems_e2e_minio >/dev/null && " +
    "for b in $(mc ls e2e | awk '{print $NF}'); do mc rm -r --force \"e2e/$b\" >/dev/null 2>&1 || true; done"]);
  await fetch(`${MAILHOG_URL}/api/v1/messages`, { method: "DELETE" });
  // Every service must be serving again from the restored databases before a test starts.
  for (const s of servicesFor(runningSet() ?? "all")) await waitFor(`${s.name} health after reset`, () => healthy(s), { timeoutMs: 60_000 });
}

function status() {
  const pids = readPids();
  for (const [name, pid] of Object.entries(pids)) console.log(`${name.padEnd(13)} pid ${pid} ${alive(pid) ? "running" : "stopped"}`);
  run("docker", ["ps", "--filter", "label=com.docker.compose.project=ems-e2e", "--format", "{{.Names}}\t{{.Status}}"], { stdio: "inherit" });
}

function down() {
  const pids = readPids();
  for (const [name, pid] of Object.entries(pids)) {
    if (!alive(pid)) continue;
    try {
      process.kill(-pid, "SIGTERM"); // detached: the whole process group this tool started
    } catch {
      process.kill(pid, "SIGTERM");
    }
    console.log(`  stopped ${name} (${pid})`);
  }
  writePids({});
  fs.rmSync(SET_FILE, { force: true });
  compose("down", "-v", "--remove-orphans");
}

const actions = { build, up, reset, status, down, seed: async () => { await seed(); snapshot(); } };
if (import.meta.url === `file://${process.argv[1]}`) {
  const command = process.argv[2];
  if (!actions[command]) {
    console.error(`usage: stack.mjs ${Object.keys(actions).join("|")}`);
    process.exit(2);
  }
  Promise.resolve(actions[command]()).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
