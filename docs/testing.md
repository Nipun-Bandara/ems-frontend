# Browser end-to-end tests

Playwright drives the real frontend (a production `next build`) against the real backend
services, on a disposable stack that shares nothing with the development stack. The backend
half of the fixtures (infra compose file, database init, the leave fault launcher) lives in
ems-backend; see its `docs/testing.md`.

## Running it

Prerequisites: Docker, JDK 21 and Maven, Node 22, and an ems-backend checkout (default
`../ems-backend`, or set `EMS_BACKEND_DIR`).

```bash
npm ci && npx playwright install chromium
npm run e2e:build          # backend jars + the leave fault launcher's classpath
npm run e2e:up             # all services; or npm run e2e:up:core for the smoke set
npm run e2e:smoke          # small PR suite (@smoke)
npm run e2e:full           # everything; required before a release
npm run e2e:down           # stop what e2e:up started and discard all e2e data
```

`e2e:up` is idempotent: it starts only what is not already running. The first time on a fresh
stack it seeds and snapshots (below). Each `playwright test` run then begins by resetting to that
snapshot, so runs are repeatable without manual setup.

`E2E_SERVICES` picks what runs: `all` (default), `core` (identity, org, notification, employee,
leave, gateway: what `@smoke` needs), or a comma list such as `core,timesheet`. A spec that needs
a service the stack lacks fails at once and names it. Changing the set needs `e2e:down` first,
because the snapshot belongs to the set it was seeded with.

## Isolation and safety

| | Development stack | e2e stack |
| --- | --- | --- |
| Compose project | `ems` | `ems-e2e` (`ems-backend/e2e/compose.yml`) |
| Containers | `ems-*` | `ems-e2e-*` |
| Postgres / RabbitMQ / Redis / MinIO / MailHog | 5432 / 5672 / 6379 / 9000 / 8025 | 55432 / 55672 / 56379 / 59000 / 58025, on 127.0.0.1 |
| Storage | named volumes | tmpfs only: `down` discards everything |
| Services | 8080–8091 | 28080–28091 (actuator 38080–38091) |
| Frontend | 3000 | 3300 |

- Services run from `e2e/.stack/run`, so no developer `.env.development` file is ever imported.
  They get `SPRING_DATASOURCE_*`, `SPRING_RABBITMQ_*` and `SPRING_DATA_REDIS_*` explicitly as well,
  so a service whose YAML does not map a variable cannot fall back to development defaults.
  The e2e credentials differ from the development ones, so a stray connection fails rather than
  writing to the wrong place.
- Reset and snapshot run SQL only through `docker exec ems-e2e-postgres`, never a host
  connection, and refuse unless `EMS_E2E=true`, the container carries the `ems-e2e` compose
  label, and the `ems_e2e_guard` database exists (only the e2e init script creates it).
- Nothing here can reach shared development or staging data.

## Seed and reset

`e2e/stack/seed.mjs` builds one organisation through the public APIs:

- five role-specific accounts from `e2e/fixtures/accounts.json`: `admin` (SYSTEM_ADMIN), `hr`
  (HR_MANAGER), `head` (DEPARTMENT_HEAD), and two employees, `alice` and `bob`, who report to `head`.
  The password is a test value that exists only in these tmpfs containers.
- registration, then the emailed verification link read from the e2e MailHog.
- the first SYSTEM_ADMIN is granted by SQL, exactly as ems-backend `docs/identity.md` tells
  operators to bootstrap an environment; everything after that is API calls by that admin and HR:
  department, roles, a team and an active project, profiles with reporting managers, a leave type
  and 14-day entitlements for this year and next.
- the seed waits until every outbox row is published and every queue is empty, then
  `stack.mjs` copies each database to `<name>_seed`.

`reset` (run by Playwright's global setup) purges the queues, recreates every database from its
`_seed` template, purges again, and empties Redis, the buckets and the inbox. Ids are therefore
identical on every run (`e2e/.stack/seed.json`).

## Determinism

- Letter drafts use the template generator only (`LETTER_AI_ENABLED=false`); no model is called.
- Workers poll fast (`LETTER_*_POLL_INTERVAL=500ms`). Tests never sleep for a fixed time: they
  poll observable final states (`expect(...).toPass`, `waitForResponse`, status text).
- Dates are computed from today in Asia/Colombo (`e2e/support/dates.ts`), one week per test, so
  requests never overlap.
- One worker, no retries: a flaky test shows up as a failure, not as a pass on the second try.
- Access tokens last an hour in e2e so the sessions the setup project saves outlive a run; the
  refresh path is tested explicitly by deleting the access cookie.
- Forced leave compensation uses a test-only hook. The e2e stack starts leave-service through
  `E2eLeaveServer` (ems-backend test sources), which adds a 127.0.0.1-only listener to arm
  `WorkflowFaults.failCalendar` for one request. The gateway cannot route to it, and the launcher
  refuses to start outside the e2e database.

## What is covered

| Spec | Tag | Services | Checks |
| --- | --- | --- | --- |
| `smoke/session` | @smoke | core | sign in, refresh after the access cookie is gone, sign out ends the server session, wrong password |
| `smoke/leave` | @smoke | core | submit → manager approves → balance charged; forced calendar failure → APPROVAL FAILED and the balance is restored |
| `smoke/privacy` | @smoke | core | a second employee is denied another's profile and CV |
| `full/profile` | | core | CV upload through the signed URL, survives reload, identical bytes back |
| `full/timesheets` | | + timesheet | week entry → submit → manager approves from the inbox |
| `full/claims` | | + claim | claim line + receipt upload → submit → reviewer opens the receipt → approves |
| `full/goals` | | + engagement | goal create/edit persists across reloads and a new session |
| `full/letters` | | + document | request → template draft → PDF → issue → employee downloads the issued file, which opens as a PDF (pdf-lib, page count); a second employee is denied by API and page |
| `full/recruitment` | | + recruitment | HR drafts and opens a vacancy; an employee reads it |

Selectors are roles and accessible names (`getByRole`, `getByLabel`). Where the app lacked a
name, the fix went into the app as an accessibility improvement (associated sign-in labels,
named sidebar links), never into the workflow.

## Dependencies

Both are dev dependencies, used only by the suite:

- `@playwright/test`: the runner and its bundled Chromium.
- `pdf-lib` (MIT, pure JavaScript): opens downloaded letters as real PDFs. The renderer writes PDF
  1.6 with compressed object and xref streams, so a text search for page objects is not enough.

## Not exercised by e2e

- The gateway's per-IP rate limiter. The BFF sends all browser traffic from the Next server's
  address, so the fixed 50 requests/minute budget would throttle the suite. The e2e gateway points
  at a Redis port with nothing listening, and the limiter fails open by design. It keeps its own
  unit tests.

## Failures and CI

On failure Playwright keeps a trace, a screenshot and a video under `test-results/`, and an HTML
report under `playwright-report/` (`npx playwright show-report`). Service logs are in
`e2e/.stack/logs/`.

CI (`.github/workflows/ci.yml`, job `e2e`, in both repositories) runs `@smoke` on the core
services for PRs into `development`, and the full suite on every service for PRs into `staging` or
`main`. It checks out the other repository's branch of the same name when one exists, otherwise
`development`. Failure artifacts (report, traces, video, service logs) are uploaded for 7 days;
nothing is uploaded when the run passes.
