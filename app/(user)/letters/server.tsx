import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE, callGateway } from "@/app/lib/session";
import type { Permissions } from "./api";

/** Server-side gate for the review screen; the API enforces the same rule on every call. */
export async function letterReviewAllowed() {
  const jar = await cookies();
  if (!jar.has(REFRESH_TOKEN_COOKIE)) redirect("/auth?from=/letters/review");
  const token = jar.get(ACCESS_TOKEN_COOKIE)?.value;
  if (!token) return true; // The cookie BFF refreshes the session on the first client request.
  const { response, body } = await callGateway("/api/documents/letters/permissions", { accessToken: token });
  if (response.status === 401) return true;
  if (!response.ok) return false;
  return (body as Permissions).reviewer;
}
