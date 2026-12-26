/**
 * Liveness, readiness and startup probe target for the container (ems-backend
 * deploy/k8s/base/frontend).
 *
 * Deliberately answers from this process alone: it never calls the gateway, reads a cookie or
 * touches anything outside the Node server. A probe that depended on the gateway would restart
 * or unroute every frontend pod whenever the backend had a bad minute, turning one outage into
 * two. Whether the BFF can reach the gateway is the gateway's own readiness to report.
 *
 * It sits outside /api on purpose, so it can never be mistaken for, or proxied as, a gateway
 * route by app/api/[...path], and outside proxy.ts's matcher, so no session is needed to reach
 * it. Route handlers are not cached by default, so every probe is answered live.
 */
export function GET() {
  return Response.json(
    { status: "UP" },
    { headers: { "Cache-Control": "no-store" } }
  );
}
