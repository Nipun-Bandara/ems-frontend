# Production release runbook (frontend)

Production is delivered from ems-backend, whose
[docs/release-runbook.md](https://github.com/Nipun-Bandara/ems-backend/blob/main/docs/release-runbook.md)
is the full procedure: candidate, release tag, required approval, deploy, halts, schema
compatibility and rollback. This page covers what is specific to the frontend.

## Release identity

A production release is one manifest that names a backend commit, a frontend commit and all 12
images by digest. The frontend image in it is the digest that the frontend Release workflow
built and pushed to GHCR from that frontend commit, the same bytes development ran and staging
tested. Production never resolves a tag such as `development` or `latest`. Merging newer
frontend code to main does not change what an existing release tag deploys. The newer code
becomes a release only after development and staging have tested it with a backend commit.

The release tag (`release-<backend12>-<frontend12>`, in ems-backend) states both commits.
ems-backend's Production workflow refuses a tag unless:

- its manifest is byte-identical to the one staging promoted;
- staging's browser suite passed for that manifest;
- the frontend commit is on this repository's main.

## What this repository runs

`.github/workflows/release-candidate.yml` runs when `staging` is merged into `main` here. It
starts ems-backend's **Release candidate** workflow through the release GitHub App, which
already has the `EMS_RELEASE_APP_ID` variable and `EMS_RELEASE_APP_PRIVATE_KEY` secret from
docs/cd.md. Nothing is built or deployed here. If ems-backend's main does not yet contain the
release's backend commit, the candidate waits for that merge.

## Cookies, refresh, navigation and static assets during deploy and rollback

The backend's deploy and rollback check these against the live frontend (`smoke.py --ops`):

- **Cookies.** Login through the BFF sets `access_token` and `refresh_token` as Secure,
  HttpOnly and SameSite=Lax. Refresh rotates the refresh cookie. Logout clears both, and the
  logged-out refresh token is refused.
- **Refresh across releases.** Tokens are signed with identity's key, and a release does not
  change that key. A session started on one release keeps refreshing after a deploy or a
  rollback to the other.
- **Navigation.** `/dashboard` and `/profile` render when signed in. Anonymous requests to them
  are redirected to `/auth` (`src/proxy.ts`).
- **Static assets.** Every `/_next/static` script the pages reference returns 200 on every try
  and is cached as immutable.

**Version skew while the frontend rolls.** Each build has its own content-hashed chunk names,
and a frontend pod has only its own. During the rolling update, two builds sit behind one
Service. Without the asset service (below), an HTML page from one build could ask a pod of the
other build for a chunk it does not have, and get a 404. The first production rehearsal
measured that while two replicas rolled from one build to the next (about a minute): 14 of 284
page loads (about 5 %) had scripts answering 404. With the asset service, the same rehearsal
measured 0 of 245 page loads during the rollout and 0 of 278 during the rollback.

**Deployment id.** Each image is built with the frontend commit as its Next.js `deploymentId`:
the Release workflow passes `--build-arg DEPLOYMENT_ID=$GITHUB_SHA`, and the Dockerfile sets
`NEXT_DEPLOYMENT_ID` for `next build`, which compiles it in. A local build without the argument
has no id and is unchanged. Checked on a build served with `next start`:

- every script URL carries `?dpl=<id>`;
- `<html>` carries `data-dpl-id`;
- client navigations send `x-deployment-id` and get `x-nextjs-deployment-id` back.

What this fixes: a browser that loaded one build and then navigates, prefetches or calls a
Server Function on a pod of the other build sees the other id and does a **full reload**. It
does not mix that build's data or actions into its own. A tab left open across a release
reloads on its next navigation instead of failing on chunks that no longer exist anywhere.

`?dpl=` is not routing: Next.js ignores it on requests. On its own, the deployment id would
leave a gap. On a fresh page load during the rollout, a script could still reach a pod of the
other build and answer 404; the first rehearsal measured that on 5 % of page loads, before the asset service.

**Asset service.** The backend's deployment closes that gap (ems-backend
`deploy/k8s/base/ems-frontend-assets`). The Gateway routes `/_next/static/` to a small service
whose pods hold the static files of both the new and the previous release, copied from the two
frontend images. It is Ready before the frontend starts rolling, so every page finds its
scripts whichever build rendered it. It needs nothing from this repository beyond the image as
it is: the files under `/app/.next/static`, `sh`, `cp` and `node`. Keep those in the runtime
stage of the Dockerfile.
