# syntax=docker/dockerfile:1
#
# Production image for ems-frontend, following the installed Next.js deployment guidance
# (node_modules/next/dist/docs/01-app/01-getting-started/17-deploying.md and
# 02-guides/self-hosting.md): a Node.js server running `next start`.
#
#     docker build -t ems-frontend:<version> .
#     docker run --rm -p 3000:3000 -e GATEWAY_INTERNAL_URL=http://api-gateway:8080 ems-frontend:<version>
#
# Runtime configuration (read on the server only, never inlined into the browser bundle):
#   GATEWAY_INTERNAL_URL  where the BFF route handlers reach the api-gateway (required).
#   PORT / HOSTNAME       listen address; defaults below.
# NODE_ENV=production makes the session cookies `Secure` (app/lib/session.ts), so the app must
# be served to browsers over HTTPS — TLS terminates at the ingress in front of this container.
#
# Deployment id (version skew, node_modules/next/dist/docs/01-app/02-guides/self-hosting.md):
#   --build-arg DEPLOYMENT_ID=<frontend commit SHA> (the Release workflow passes it) sets
#   NEXT_DEPLOYMENT_ID for `next build`, which compiles it into the build (`next start` serves
#   that id without the variable: checked by building and serving with and without it). Asset URLs
#   then carry ?dpl=<id>, and a client whose id differs from the server's does a full reload
#   instead of a client-side navigation or a Server Function call into another build. Left
#   empty (a local build), no deployment id is set.
#
# Probes: GET /healthz (app/healthz/route.ts) answers from this process alone.
# Shutdown: node is PID 1 and receives SIGTERM directly; Next.js finishes in-flight requests
# before exiting. Give the pod a termination grace period longer than the drain.

ARG NODE_VERSION=24.24.0

# --- Dependencies (dev included: next build needs the toolchain) -------------
FROM node:${NODE_VERSION}-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# --- Build ------------------------------------------------------------------
FROM node:${NODE_VERSION}-bookworm-slim AS build
WORKDIR /app
ARG DEPLOYMENT_ID=""
ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_DEPLOYMENT_ID=${DEPLOYMENT_ID}
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build \
    && npm prune --omit=dev --no-audit --no-fund

# --- Runtime ----------------------------------------------------------------
FROM node:${NODE_VERSION}-bookworm-slim AS runtime
WORKDIR /app

# The server runs `node` directly (CMD below), so the package managers the base image bundles
# (npm with its own dependency tree, npx, corepack, yarn) are dead weight here and only add
# vulnerabilities to scan (docs/cd.md, "The scan baseline"). The deps and build stages keep them.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
           /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-*

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

# The official image ships an unprivileged `node` user (uid/gid 1000). The application files
# stay owned by root and read-only to it; only .next/cache, where Next.js writes at runtime,
# is handed to that user.
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/next.config.ts ./next.config.ts
COPY --from=build /app/public ./public
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
RUN mkdir -p .next/cache && chown -R node:node .next/cache

USER 1000:1000
EXPOSE 3000

# Exec form, no npm wrapper: npm would sit between the kernel and Next.js and swallow SIGTERM.
CMD ["node", "node_modules/next/dist/bin/next", "start"]
