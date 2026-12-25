"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/app/components/ui/Button";
import { vacanciesApi, type EmploymentType, type Vacancy, type VacancyFilters, type VacancyInput } from "../vacancies/api";
import { EMPLOYMENT_TYPES, errorMessage, field, Filters, useDepartments, VacancyDetail, VacancyList } from "../vacancies/shared";

// Drafts may be incomplete; the service applies the publication rules when opening.
const schema = z.object({
  title: z.string().trim().min(1, "Enter a title").max(200),
  description: z.string().trim().min(1, "Enter a description").max(10000),
  departmentId: z.string(),
  location: z.string().trim().max(200),
  employmentType: z.string(),
  openings: z.string().regex(/^\d{0,4}$/, "Openings must be a whole number"),
  closingDate: z.string(),
});
type Values = z.infer<typeof schema>;

const toValues = (vacancy?: Vacancy): Values => ({
  title: vacancy?.title ?? "",
  description: vacancy?.description ?? "",
  departmentId: vacancy?.departmentId?.toString() ?? "",
  location: vacancy?.location ?? "",
  employmentType: vacancy?.employmentType ?? "",
  openings: vacancy?.openings?.toString() ?? "",
  closingDate: vacancy?.closingDate ?? "",
});

const toInput = (values: Values, version?: number): VacancyInput => ({
  version: version ?? null,
  title: values.title,
  description: values.description,
  departmentId: values.departmentId ? Number(values.departmentId) : null,
  location: values.location || null,
  employmentType: (values.employmentType || null) as EmploymentType | null,
  openings: values.openings ? Number(values.openings) : null,
  closingDate: values.closingDate || null,
});

function Editor({ vacancy, saved }: { vacancy?: Vacancy; saved: (vacancy: Vacancy) => void }) {
  const client = useQueryClient();
  const departments = useDepartments();
  const [notice, setNotice] = useState("");
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: toValues(vacancy) });
  const mutation = useMutation({
    mutationFn: (request: { action: "save"; values: Values } | { action: "open" | "close" }) => {
      if (request.action !== "save") return vacanciesApi.transition(vacancy!.id, request.action, vacancy!.version);
      return vacancy
        ? vacanciesApi.edit(vacancy.id, toInput(request.values, vacancy.version))
        : vacanciesApi.create(toInput(request.values));
    },
    onSuccess: (result, request) => {
      setNotice("");
      form.reset(toValues(result));
      saved(result);
      client.invalidateQueries({ queryKey: ["vacancies"] });
      toast.success(request.action === "open" ? "Vacancy opened" : request.action === "close" ? "Vacancy closed" : "Vacancy saved");
    },
    onError: (error) => setNotice(errorMessage(error)),
  });
  const errors = form.formState.errors;
  const error = (name: keyof Values) => errors[name] && <span role="alert" className="block text-red-600">{errors[name]?.message}</span>;
  return (
    <form noValidate className="space-y-3 text-sm" onSubmit={form.handleSubmit((values) => mutation.mutate({ action: "save", values }))}>
      <h2 className="text-xl font-semibold">{vacancy ? "Edit vacancy" : "New vacancy"}</h2>
      {notice && <p role="alert" className="text-red-600">{notice}</p>}
      <fieldset disabled={mutation.isPending} className="space-y-3">
        <label className="block">Title<input className={field} maxLength={200} {...form.register("title")} />{error("title")}</label>
        <label className="block">Description (plain text)<textarea className={field} rows={6} maxLength={10000} {...form.register("description")} />{error("description")}</label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            Department
            {/* Keyed on the options so the saved value is applied once they arrive. */}
            <select key={departments.data?.length ?? 0} className={field} {...form.register("departmentId")}>
              <option value="">Select a department</option>
              {departments.data?.map((d) => <option key={d.departmentId} value={d.departmentId}>{d.name}</option>)}
            </select>
          </label>
          <label>Location<input className={field} maxLength={200} {...form.register("location")} />{error("location")}</label>
          <label>
            Employment type
            <select className={field} {...form.register("employmentType")}>
              <option value="">Select a type</option>
              {Object.entries(EMPLOYMENT_TYPES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <label>Openings<input className={field} inputMode="numeric" {...form.register("openings")} />{error("openings")}</label>
          <label>Closing date<input className={field} type="date" {...form.register("closingDate")} /></label>
        </div>
        {departments.data?.length === 0 && <p role="status">No departments are available yet. A system administrator needs to run the department backfill.</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit">{vacancy?.status === "OPEN" ? "Save changes" : "Save draft"}</Button>
          {vacancy?.status === "DRAFT" && (
            <Button type="button" disabled={form.formState.isDirty} onClick={() => mutation.mutate({ action: "open" })}>Open vacancy</Button>
          )}
          {vacancy?.status === "OPEN" && (
            <Button type="button" onClick={() => { if (window.confirm(`Close “${vacancy.title}”? A closed vacancy cannot be reopened.`)) mutation.mutate({ action: "close" }); }}>
              Close vacancy
            </Button>
          )}
        </div>
        {vacancy?.status === "DRAFT" && <p className="text-textSecondary">Save changes before opening. Drafts are visible only to HR and administrators.</p>}
      </fieldset>
    </form>
  );
}

export default function ManageVacancies() {
  const [filters, setFilters] = useState<VacancyFilters>({ page: 0 });
  // undefined shows the blank "new vacancy" form.
  const [selected, setSelected] = useState<Vacancy>();
  return (
    <main className="h-full overflow-y-auto p-5 text-textPrimary">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Vacancy management</h1>
        <Button type="button" onClick={() => setSelected(undefined)}>New vacancy</Button>
      </div>
      <Filters value={filters} change={setFilters} statuses />
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <VacancyList filters={filters} change={setFilters} selected={selected?.id} select={setSelected} />
        <section aria-label="Selected vacancy" className="self-start rounded-xl border border-borderPrimary p-4">
          {selected?.status === "CLOSED"
            ? <VacancyDetail vacancy={selected} />
            : <Editor key={selected?.id ?? "new"} vacancy={selected} saved={setSelected} />}
        </section>
      </div>
    </main>
  );
}
