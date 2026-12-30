# Continuous delivery: the frontend half

The release pipeline is shared with ems-backend, which owns the release manifest and the
deployment; its `docs/cd.md` is the full description. This repository's part, in
`.github/workflows/release.yml`:

1. **Every merge into `development`** runs ESLint and `tsc --noEmit` on the merged result, then
   builds the production image (`Dockerfile`) **once**, labelled with the commit
   (`org.opencontainers.image.revision`).
2. **Scan**: Trivy 0.77.0 (pinned by digest), the same policy as the backend: a fixable HIGH or
   CRITICAL vulnerability fails the job and nothing is pushed, unless
   a `.github/trivy-baseline.yaml` accepts that exact finding (vulnerability and package) and has
   not expired. There is no baseline today: the image scans clean. Add one only for a fix that
   exists upstream but has not reached the base image, with an expiry and the reason (ems-backend
   `docs/cd.md`, "The scan baseline"); otherwise upgrade the base image or npm dependency. The
   runtime image carries no npm, npx, corepack or yarn (`Dockerfile`).
3. **Publish** to `ghcr.io/nipun-bandara/ems/ems-frontend` as `sha-<SHA>`, read the digest back
   from the push, and move the `development` tag to it. The digest and SHA are exported as
   `frontend-image.json` (artifact) and as the job output.
4. **Release**: start ems-backend's Release workflow with that SHA and digest, using a one-hour
   token from the release GitHub App (variable `EMS_RELEASE_APP_ID`, secret
   `EMS_RELEASE_APP_PRIVATE_KEY`; the App is installed on ems-backend only, with Actions: write).

ems-backend's workflow then checks the label matches the SHA, runs this commit's
`npm run contracts:check -- --require-backend` against the backend it is paired with, writes both
SHAs and every digest into the release manifest, deploys it to development and smoke-tests the
cookie sign-in **through this frontend's BFF**: login sets the `access_token` and
`refresh_token` cookies Secure, HttpOnly, SameSite=Lax and Path=/, `/api/auth/me` answers for the
account, refresh rotates the refresh cookie, logout clears both and the spent refresh token is
refused.

Staging and production promote this same digest; no environment-specific frontend image is ever
built.

**Paired changes** (a backend and a frontend PR with the same branch name): the e2e job of this
repository's PR CI already tests the two heads together. A release waits until both are merged,
then names that combination in the manifest; it never pairs one side with an untested build of
the other (ems-backend `docs/cd.md`, "Paired changes").

## Staging

Promotion to staging copies a tested development release; nothing is built (ems-backend
`docs/cd.md`, "Staging: promoting a tested release"). This repository's part:

1. **`.github/workflows/promote-staging.yml`**: a merge into `staging` (a reviewed PR from
   `development`) starts ems-backend's "Promote to staging" workflow with the release GitHub App
   token. The backend picks the newest successful development release whose frontend commit is on
   this `staging` branch and whose backend commit is on the backend's; if the other half is not
   merged yet it holds, and the other repository's merge starts it again. The frontend image
   deployed is the manifest's digest, the same bytes development ran.
2. **`.github/workflows/staging-browser.yml`**: called by that workflow once the release is
   deployed but not yet recorded. It checks out the manifest's frontend commit (so tests match
   the UI being tested) and runs `npx playwright test --grep @staging` with `E2E_TARGET=staging`
   against the staging URL. The promotion is recorded only if it passes; otherwise ems-backend
   restores the previous release. Its Playwright report and traces are kept 90 days. The rollback
   rehearsal calls it with `@rehearsal`. It can also be run by hand (Actions → Staging browser
   suite).

### The suite against staging (`E2E_TARGET=staging`)

Staging is persistent and shared, so the suite there does not reset, seed or inject faults:

- **Accounts**: `E2E_STAGING_ACCOUNTS` (a secret of the `staging-browser` environment; the JSON
  shape and how the five accounts are provisioned are in ems-backend `docs/cd.md`, "The staging
  role accounts") replaces the committed fixture's emails, names and password. Roles and
  reporting lines are the fixture's. `e2e/support/global-setup.ts` signs every account in through
  the BFF first, checks its role and writes the user ids the specs need (`e2e/.stack/seed.json`);
  a missing account or role stops the run before any test.
- **Selection**: tests tagged `@staging`: sign-in for every role, session refresh and sign-out,
  wrong password, private data, claims, goals, letters, profile CV and recruitment. Leave and
  timesheets are not tagged: they rely on fixed weeks and balances and cannot repeat on a
  persistent environment, and the leave fault test needs the e2e stack's fault hook. `@rehearsal`
  (rollback checks) is sign-in for every role, the session test and recruitment.
- **Data**: every run adds records (a claim, a goal, a letter, a vacancy, a CV) under the test
  accounts; they are test data and are never deleted by the suite.

Run it locally against staging (needs the accounts JSON):

```bash
E2E_TARGET=staging E2E_BASE_URL=https://<staging host> E2E_STAGING_ACCOUNTS="$(cat accounts.json)" npx playwright test --grep @staging
```

`E2E_IGNORE_HTTPS_ERRORS=true` exists only for a local rehearsal behind a self-signed
certificate; never set it in CI.
