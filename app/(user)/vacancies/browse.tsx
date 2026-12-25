"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/app/context/AuthContext";
import { vacanciesApi, type VacancyFilters } from "./api";
import { errorMessage, Filters, VacancyDetail, VacancyList } from "./shared";

export default function BrowseVacancies() {
  const { user } = useAuth();
  // published keeps HR's browsing view identical to everyone else's.
  const [filters, setFilters] = useState<VacancyFilters>({ published: true, page: 0 });
  const [selected, setSelected] = useState<string>();
  const detail = useQuery({
    queryKey: ["vacancies", user?.id, "detail", selected],
    queryFn: () => vacanciesApi.get(selected!),
    enabled: !!user && !!selected,
  });
  return (
    <main className="h-full overflow-y-auto p-5 text-textPrimary">
      <h1 className="text-2xl font-semibold">Internal vacancies</h1>
      <p className="mb-4 text-sm text-textSecondary">Roles that are currently open inside the company.</p>
      <Filters value={filters} change={setFilters} />
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <VacancyList filters={filters} change={setFilters} selected={selected} select={(v) => setSelected(v.id)} />
        <section aria-label="Vacancy details" className="self-start rounded-xl border border-borderPrimary p-4">
          {!selected ? <p>Select a vacancy to see its details.</p>
            : detail.isPending ? <p role="status">Loading vacancy…</p>
            : detail.error ? <p role="alert">{errorMessage(detail.error)}</p>
            : <VacancyDetail vacancy={detail.data} />}
        </section>
      </div>
    </main>
  );
}
