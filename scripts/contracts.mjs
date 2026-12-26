#!/usr/bin/env node
/**
 * The backend's API contracts, vendored and turned into TypeScript types.
 *
 *   npm run contracts:sync   copy contracts/openapi/*.json from the backend checkout
 *   npm run contracts:gen    regenerate app/types/contracts/*.d.ts from contracts/openapi
 *   npm run contracts:check  fail if either has drifted (what CI runs)
 *
 * The backend checkout is $EMS_BACKEND_DIR, or ../ems-backend. Its contracts/manifest.json
 * says which OpenAPI file each contract lives in. No running server is needed: types come only
 * from checked-in files. See docs/contracts.md in ems-backend.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const VENDORED = join(ROOT, "contracts", "openapi");
const GENERATED = join(ROOT, "app", "types", "contracts");
const BIN = join(ROOT, "node_modules", ".bin", process.platform === "win32" ? "openapi-typescript.cmd" : "openapi-typescript");
const backendDir = resolve(ROOT, process.env.EMS_BACKEND_DIR ?? "../ems-backend");

const read = (file) => readFileSync(file, "utf8");
const names = () =>
  readdirSync(VENDORED)
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.slice(0, -".json".length))
    .sort();

/** contract name -> absolute path of the backend's file, from its manifest. */
function backendContracts() {
  const manifest = join(backendDir, "contracts", "manifest.json");
  if (!existsSync(manifest)) return null;
  const entries = Object.entries(JSON.parse(read(manifest)).openapi);
  return Object.fromEntries(entries.map(([name, path]) => [name, join(backendDir, path)]));
}

function generate(name, outDir) {
  const out = join(outDir, `${name}.d.ts`);
  execFileSync(BIN, [join(VENDORED, `${name}.json`), "-o", out], { stdio: "pipe" });
  return out;
}

function sync() {
  const contracts = backendContracts();
  if (!contracts) throw new Error(`No contracts/manifest.json under ${backendDir}; set EMS_BACKEND_DIR.`);
  for (const file of readdirSync(VENDORED).filter((f) => f.endsWith(".json"))) {
    if (!(file.slice(0, -5) in contracts)) rmSync(join(VENDORED, file));
  }
  for (const [name, file] of Object.entries(contracts)) {
    writeFileSync(join(VENDORED, `${name}.json`), read(file));
    console.log(`synced ${name} <- ${file}`);
  }
}

function gen() {
  for (const file of readdirSync(GENERATED).filter((f) => f.endsWith(".d.ts"))) {
    if (!names().includes(file.slice(0, -".d.ts".length))) rmSync(join(GENERATED, file));
  }
  for (const name of names()) console.log(`generated ${generate(name, GENERATED)}`);
}

function check() {
  const problems = [];
  const requireBackend = process.argv.includes("--require-backend");
  const contracts = backendContracts();
  if (contracts) {
    for (const [name, file] of Object.entries(contracts)) {
      const vendored = join(VENDORED, `${name}.json`);
      if (!existsSync(vendored)) problems.push(`contracts/openapi/${name}.json is missing (backend has ${file})`);
      else if (read(vendored) !== read(file)) problems.push(`contracts/openapi/${name}.json differs from the backend's ${file}`);
    }
    for (const name of names()) {
      if (!(name in contracts)) problems.push(`contracts/openapi/${name}.json is not in the backend manifest`);
    }
    if (problems.length) problems.push("-> run `npm run contracts:sync` then `npm run contracts:gen`, and review the type changes");
  } else if (requireBackend) {
    problems.push(`no backend checkout at ${backendDir} (set EMS_BACKEND_DIR)`);
  } else {
    console.log(`(no backend checkout at ${backendDir}: checked generated types against vendored contracts only)`);
  }

  const tmp = mkdtempSync(join(tmpdir(), "ems-contracts-"));
  try {
    const typeProblems = [];
    for (const name of names()) {
      const fresh = read(generate(name, tmp));
      const committed = join(GENERATED, `${name}.d.ts`);
      if (!existsSync(committed)) typeProblems.push(`app/types/contracts/${name}.d.ts is missing`);
      else if (read(committed) !== fresh) typeProblems.push(`app/types/contracts/${name}.d.ts is not what contracts/openapi/${name}.json generates`);
    }
    for (const file of readdirSync(GENERATED).filter((f) => f.endsWith(".d.ts"))) {
      if (!names().includes(file.slice(0, -".d.ts".length))) typeProblems.push(`app/types/contracts/${file} has no contract`);
    }
    if (typeProblems.length) typeProblems.push("-> run `npm run contracts:gen` and commit the result");
    problems.push(...typeProblems);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }

  if (problems.length) {
    console.error(`Contract drift:\n  ${problems.join("\n  ")}`);
    process.exit(1);
  }
  console.log(`contracts OK: ${names().length} contracts, generated types up to date`);
}

const command = process.argv[2];
const commands = { sync, gen, check };
if (!commands[command]) {
  console.error("usage: node scripts/contracts.mjs sync|gen|check [--require-backend]");
  process.exit(2);
}
commands[command]();
