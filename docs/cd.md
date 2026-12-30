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
