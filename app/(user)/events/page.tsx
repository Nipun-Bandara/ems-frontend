import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE, callGateway } from "@/app/lib/session";
import Events from "./events";

/**
 * Everyone may browse; management controls render only when the service accepts this session
 * as HR/admin. The service enforces the same rule on every write.
 */
async function canManage(): Promise<boolean | null> {
  const jar = await cookies();
  if (!jar.has(REFRESH_TOKEN_COOKIE)) redirect("/auth?from=/events");
  const token = jar.get(ACCESS_TOKEN_COOKIE)?.value;
  if (!token) return null; // The cookie BFF refreshes the session on the first client request.
  const { response } = await callGateway("/api/engagement/admin/ping", { accessToken: token });
  return response.status === 401 ? null : response.ok;
}

export default async function EventsPage() {
  return <Events canManage={await canManage()} />;
}
