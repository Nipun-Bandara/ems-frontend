"use client";

import { useQuery } from "@tanstack/react-query";
import type { ApiError } from "@/app/lib/axios";
import { useAuth } from "@/app/context/AuthContext";
import { Button } from "@/app/components/ui/Button";
import { vacanciesApi, type EmploymentType, type Vacancy, type VacancyFilters } from "./api";

export const field =
  "mt-1 w-full rounded-lg border border-borderPrimary bg-background px-3 py-2 text-textPrimary disabled:opacity-60";

export const EMPLOYMENT_TYPES: Record<EmploymentType, string> = {
  FULL_TIME: "Full time",
  PART_TIME: "Part time",
  CONTRACT: "Contract",
  INTERN: "Intern",
  TEMPORARY: "Temporary",
};

export const errorMessage = (error: unknown) => (error as ApiError)?.message || "The request failed. Please try again.";

/** closingDate is a calendar date, so it is built from parts to avoid a time-zone shift. */
export function closingLabel(vacancy: Vacancy) {
  if (!vacancy.closingDate) return "No closing date";
  const [year, month, day] = vacancy.closingDate.split("-").map(Number);
  const date = new Date(year, month - 1, day).toLocaleDateString(undefined, { dateStyle: "medium" });
  return `${vacancy.expired ? "Closing date passed" : "Closes"} ${date}`;
}

export function StatusLabel({ vacancy }: { vacancy: Vacancy }) {
  const label =
    vacancy.status === "DRAFT" ? "Draft"
    : vacancy.status === "CLOSED" ? "Closed"
    : vacancy.expired ? "Expired"
    : "Open";
  return (
    <span className="rounded-full border border-borderPrimary px-2 py-0.5 text-xs font-medium text-textPrimary">
      {label}
    </span>
  );
}

export function useDepartments() {
  const { user } = useAuth();
  return useQuery({ queryKey: ["vacancies", user?.id, "departments"], queryFn: vacanciesApi.departments, enabled: !!user });
}

/** Any filter change returns to the first page. */
export function Filters({
  value,
  change,
  statuses,
}: {
  value: VacancyFilters;
  change: (value: VacancyFilters) => void;
  statuses?: boolean;
}) {
  const departments = useDepartments();
  const set = (next: VacancyFilters) => change({ ...value, ...next, page: 0 });
  return (
    <div role="search" className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
      <label>
        Search title or location
        <input className={field} type="search" maxLength={100} value={value.q ?? ""} onChange={(e) => set({ q: e.target.value || undefined })} />
      </label>
      <label>
        Department
        <select className={field} value={value.departmentId ?? ""} onChange={(e) => set({ departmentId: e.target.value ? Number(e.target.value) : undefined })}>
          <option value="">All departments</option>
          {departments.data?.map((d) => <option key={d.departmentId} value={d.departmentId}>{d.name}</option>)}
        </select>
      </label>
      <label>
        Employment type
        <select className={field} value={value.employmentType ?? ""} onChange={(e) => set({ employmentType: (e.target.value || undefined) as EmploymentType | undefined })}>
          <option value="">All types</option>
          {Object.entries(EMPLOYMENT_TYPES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      {statuses && (
        <label>
          Status
          <select className={field} value={value.status ?? ""} onChange={(e) => set({ status: (e.target.value || undefined) as VacancyFilters["status"] })}>
            <option value="">All statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="OPEN">Open (includes expired)</option>
            <option value="CLOSED">Closed</option>
          </select>
        </label>
      )}
    </div>
  );
}

export function VacancyList({
  filters,
  change,
  selected,
  select,
}: {
  filters: VacancyFilters;
  change: (value: VacancyFilters) => void;
  selected?: string;
  select: (vacancy: Vacancy) => void;
}) {
  const { user } = useAuth();
  const list = useQuery({
    queryKey: ["vacancies", user?.id, "list", filters],
    queryFn: () => vacanciesApi.list(filters),
    enabled: !!user,
  });
  if (list.isPending) return <p role="status">Loading vacancies…</p>;
  if (list.error) return <p role="alert">{errorMessage(list.error)}</p>;
  const page = filters.page ?? 0;
  return (
    <div className="space-y-3">
      {list.data.items.length === 0 && <p>No vacancies match these filters.</p>}
      <ul className="space-y-2">
        {list.data.items.map((vacancy) => (
          <li key={vacancy.id}>
            <button
              type="button"
              aria-current={selected === vacancy.id}
              onClick={() => select(vacancy)}
              className="w-full rounded-xl border border-borderPrimary bg-backgroundSecondary p-4 text-left aria-[current=true]:border-primary"
            >
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold break-words text-textPrimary">{vacancy.title}</span>
                <StatusLabel vacancy={vacancy} />
              </span>
              <span className="mt-1 block text-sm text-textSecondary">
                {[vacancy.departmentName, vacancy.location, vacancy.employmentType && EMPLOYMENT_TYPES[vacancy.employmentType]].filter(Boolean).join(" · ")}
              </span>
              <span className="block text-sm text-textSecondary">{closingLabel(vacancy)}</span>
            </button>
          </li>
        ))}
      </ul>
      {(list.data.hasPrevious || list.data.hasNext) && (
        <nav aria-label="Pages" className="flex items-center gap-3">
          <Button type="button" disabled={!list.data.hasPrevious} onClick={() => change({ ...filters, page: page - 1 })}>Previous</Button>
          <span className="text-sm">Page {page + 1}</span>
          <Button type="button" disabled={!list.data.hasNext} onClick={() => change({ ...filters, page: page + 1 })}>Next</Button>
        </nav>
      )}
    </div>
  );
}

/** All submitted text is rendered as React text, never as HTML. */
export function VacancyDetail({ vacancy }: { vacancy: Vacancy }) {
  return (
    <div className="space-y-2">
      <h2 className="flex flex-wrap items-center gap-2 text-xl font-semibold break-words text-textPrimary">
        {vacancy.title} <StatusLabel vacancy={vacancy} />
      </h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-textSecondary">Department</dt><dd>{vacancy.departmentName ?? "Not set"}</dd>
        <dt className="text-textSecondary">Location</dt><dd className="break-words">{vacancy.location ?? "Not set"}</dd>
        <dt className="text-textSecondary">Employment type</dt><dd>{vacancy.employmentType ? EMPLOYMENT_TYPES[vacancy.employmentType] : "Not set"}</dd>
        <dt className="text-textSecondary">Openings</dt><dd>{vacancy.openings ?? "Not set"}</dd>
        <dt className="text-textSecondary">Closing date</dt><dd>{closingLabel(vacancy)}</dd>
      </dl>
      <p className="whitespace-pre-wrap break-words">{vacancy.description}</p>
    </div>
  );
}
