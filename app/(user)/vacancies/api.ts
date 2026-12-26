import api from "@/app/lib/axios";
import type { components, paths } from "@/app/types/contracts/recruitment";

export type Vacancy = components["schemas"]["Vacancy"];
export type VacancyInput = components["schemas"]["VacancyInput"];
export type VacancyPage = components["schemas"]["VacancyPage"];
export type Department = components["schemas"]["Department"];
export type EmploymentType = components["schemas"]["EmploymentType"];
export type Status = components["schemas"]["Status"];
export type VacancyFilters = NonNullable<paths["/api/recruitment/vacancies"]["get"]["parameters"]["query"]>;

const base = "/recruitment/vacancies";

export const vacanciesApi = {
  list: async (params: VacancyFilters) => (await api.get<VacancyPage>(base, { params })).data,
  get: async (id: string) => (await api.get<Vacancy>(`${base}/${id}`)).data,
  create: async (input: VacancyInput) => (await api.post<Vacancy>(base, input)).data,
  edit: async (id: string, input: VacancyInput) => (await api.put<Vacancy>(`${base}/${id}`, input)).data,
  transition: async (id: string, action: "open" | "close", version: number) =>
    (await api.post<Vacancy>(`${base}/${id}/${action}`, { version })).data,
  departments: async () => (await api.get<Department[]>("/recruitment/departments")).data,
};
