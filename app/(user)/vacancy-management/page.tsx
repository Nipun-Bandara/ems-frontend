import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE, callGateway } from "@/app/lib/session";
import ManageVacancies from "./manage";

/** The service decides who administers recruitment; this only asks it before rendering. */
async function allowed() {
  const jar = await cookies();
  if (!jar.has(REFRESH_TOKEN_COOKIE)) redirect("/auth?from=/vacancy-management");
  const token = jar.get(ACCESS_TOKEN_COOKIE)?.value;
  if (!token) return true; // The cookie BFF refreshes the session on the first client request.
  const { response } = await callGateway("/api/recruitment/admin/ping", { accessToken: token });
  return response.ok || response.status === 401;
}

export default async function VacancyManagementPage() {
  if (!(await allowed()))
    return <p className="p-6" role="alert">Vacancy management is restricted to HR managers and system administrators.</p>;
  return <ManageVacancies />;
}
