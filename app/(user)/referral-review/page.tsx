import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE, callGateway } from "@/app/lib/session";
import ReferralReview from "./review";

/** The service decides who reviews referrals; this only asks it before rendering. */
async function allowed() {
  const jar = await cookies();
  if (!jar.has(REFRESH_TOKEN_COOKIE)) redirect("/auth?from=/referral-review");
  const token = jar.get(ACCESS_TOKEN_COOKIE)?.value;
  if (!token) return true; // The cookie BFF refreshes the session on the first client request.
  const { response } = await callGateway("/api/recruitment/admin/ping", { accessToken: token });
  return response.ok || response.status === 401;
}

export default async function ReferralReviewPage() {
  if (!(await allowed()))
    return <p className="p-6" role="alert">Referral review is restricted to HR managers and system administrators.</p>;
  return <ReferralReview />;
}
