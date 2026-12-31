# ems-frontend

The EMS web app: Next.js 16 (App Router), React 19, TanStack Query, axios. It is also the
browser's only entry point to the backend: a backend-for-frontend (BFF) that keeps tokens in
HttpOnly cookies and forwards API calls to the
[ems-backend](https://github.com/Nipun-Bandara/ems-backend) gateway.

> This Next.js version has breaking changes from older releases. Read [AGENTS.md](AGENTS.md) and
> the guides in `node_modules/next/dist/docs/` before changing framework-level code.

## Shared documentation (in ems-backend)

The system is documented once, in the backend repository. Start with:

- [Getting started](https://github.com/Nipun-Bandara/ems-backend/blob/development/docs/getting-started.md):
  clone both repositories, run the stack, sign in and walk through the leave demo.
- [Architecture](https://github.com/Nipun-Bandara/ems-backend/blob/development/docs/architecture/README.md)
  and [flows](https://github.com/Nipun-Bandara/ems-backend/blob/development/docs/architecture/flows.md),
  including the [trust boundary](https://github.com/Nipun-Bandara/ems-backend/blob/development/docs/architecture/README.md#authentication-and-the-trust-boundary)
  this app is part of.
- [Decisions (ADRs)](https://github.com/Nipun-Bandara/ems-backend/blob/development/docs/adr/README.md)
  and [limitations](https://github.com/Nipun-Bandara/ems-backend/blob/development/docs/limitations.md).
- [Operations handbook](https://github.com/Nipun-Bandara/ems-backend/blob/development/docs/operations.md):
  deployment, rollback, restore and replay runbooks. Frontend rollouts and rollbacks are part of
  the same release ([release runbook, section 6](https://github.com/Nipun-Bandara/ems-backend/blob/development/docs/release-runbook.md#6-frontend-during-deploy-and-rollback)).
- [Test matrix](https://github.com/Nipun-Bandara/ems-backend/blob/development/docs/test-matrix.md)
  and [contracts](https://github.com/Nipun-Bandara/ems-backend/blob/development/docs/contracts.md).

## Running it

Prerequisites: Node 22 (what CI uses) and a running backend. The backend's
[getting started](https://github.com/Nipun-Bandara/ems-backend/blob/development/docs/getting-started.md)
starts it; this checkout should sit next to it as `../ems-backend`.

```bash
npm ci
echo 'NEXT_PUBLIC_BASE_URL=http://localhost:8080' > .env.local
npm run dev
```

Open [localhost:3000](http://localhost:3000). `.env*` files are gitignored.

On a fresh clone, the first `npm run dev` rewrites the Next.js-managed block in `AGENTS.md` with
the installed version's text, so `git status` shows it modified. That is expected; commit the
updated block once rather than reverting it, or `next dev` writes it again.

| Variable | Used by | Meaning |
|---|---|---|
| `NEXT_PUBLIC_BASE_URL` | the BFF (server side) | the gateway's origin; default `http://localhost:8080` |
| `GATEWAY_INTERNAL_URL` | the BFF, in a container | overrides the above for the server-to-gateway hop (in Kubernetes, the gateway Service) |

| Script | What |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run lint`, `npx tsc --noEmit` | ESLint, typecheck (CI runs both, plus `build`) |
| `npm run contracts:sync` / `contracts:gen` / `contracts:check` | API types, below |
| `npm run e2e:*` | browser tests, below |

## How requests reach the backend (BFF)

```mermaid
flowchart LR
    B["Browser<br/>axios baseURL /api<br/>cookies only"] -->|"/api/auth/login, register,<br/>refresh, logout, me"| A["app/api/auth/*<br/>set or clear cookies"]
    B -->|"any other /api/*"| P["app/api/[...path]/route.ts<br/>cookie → Authorization: Bearer"]
    A --> G["api-gateway"]
    P --> G
```

- **The browser never holds a token.** `app/api/auth/*` call identity-service through the gateway
  and store the access and refresh tokens as cookies `access_token` and `refresh_token`:
  `HttpOnly`, `SameSite=Lax` (so links in verification and reset e-mails work), `Secure` in
  production, path `/` (`app/lib/session.ts`).
- **Every other API call** goes from axios (`app/lib/axios.ts`, `baseURL: "/api"`) to the
  catch-all route `app/api/[...path]/route.ts`, which forwards it to the gateway with
  `Authorization: Bearer <access cookie>`, drops the cookie header and hop-by-hop headers, and
  passes the response back. On a 401 the client refreshes once through `/api/auth/refresh` and
  retries.
- **Page guard.** `proxy.ts` (Next 16's name for middleware) redirects to `/auth` before
  rendering a protected page when there is no refresh cookie. It is an optimistic check only; the
  gateway verifies the token on every call, and each service enforces permissions itself. The UI
  hides actions a role cannot take, but never relies on that.

## API types are generated from the backend contract

The backend's OpenAPI files are the source of truth
([contracts.md](https://github.com/Nipun-Bandara/ems-backend/blob/development/docs/contracts.md)).
This repository vendors them and generates TypeScript from them; nothing is written by hand.

| Path | What |
|---|---|
| `contracts/openapi/*.json` | the vendored OpenAPI files, copied by `contracts:sync` from `../ems-backend` (or `EMS_BACKEND_DIR`) |
| `app/types/contracts/*.d.ts` | the generated types, one file per service, from `contracts:gen` |
| `scripts/contracts.mjs` | both steps, and `contracts:check`, which CI runs to fail on drift |

After a backend API change: `npm run contracts:sync && npm run contracts:gen`, then fix the type
errors `tsc` reports. Fields the frontend reads are also declared in the backend's
`contracts/consumers/ems-frontend.json`, so the backend's contract check fails before a breaking
change reaches this app.

## Browser tests

Playwright tests live in `e2e/`: `e2e/tests/smoke` (the `@smoke` set run on every PR),
`e2e/tests/full` (run before a release), fixtures in `e2e/fixtures`, and the disposable stack
tooling in `e2e/stack`. They drive a production build against the real backend services on an
isolated stack. How to run them, what they cover and how they stay deterministic:
[docs/testing.md](docs/testing.md).

## More in this repository

- [docs/ci.md](docs/ci.md): CI checks and PR titles.
- [docs/testing.md](docs/testing.md): browser end-to-end tests.
- [docs/cd.md](docs/cd.md) and [docs/release-runbook.md](docs/release-runbook.md): how this app
  is built and promoted; both point to the shared flow in ems-backend.
- [docs/claims.md](docs/claims.md): the claims screens.
