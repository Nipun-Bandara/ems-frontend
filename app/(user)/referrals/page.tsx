import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE, callGateway } from "@/app/lib/session";
import MyReferrals from "./mine";

async function allowed() {
  const jar = await cookies();
  if (!jar.has(REFRESH_TOKEN_COOKIE)) redirect("/auth?from=/referrals");
  const token = jar.get(ACCESS_TOKEN_COOKIE)?.value;
  if (!token) return true; // The cookie BFF refreshes the session on the first client request.
  const { response, body } = await callGateway("/api/recruitment/referrals/permissions", { accessToken: token });
  if (response.status === 401) return true;
  return response.ok && (body as { canRefer?: boolean } | null)?.canRefer === true;
}

export default async function ReferralsPage() {
  if (!(await allowed()))
    return <p className="p-6" role="alert">Referrals need an active employee profile.</p>;
  return <MyReferrals />;
}
