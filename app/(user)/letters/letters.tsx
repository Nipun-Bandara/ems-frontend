"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/app/components/ui/Button";
import { LetterStatusBadge } from "./status";
import { STATUS, TYPE_LABEL, errorMessage, lettersApi, useLetterMutation, useMyLetters, usePermissions, when } from "./api";

const field = "w-full rounded-lg border border-borderPrimary bg-background px-3 py-2 text-textPrimary disabled:opacity-60";

const schema = z.object({
  type: z.enum(["EMPLOYMENT_CONFIRMATION", "SERVICE_LETTER"], { message: "Choose a letter type" }),
  purpose: z.string().trim().min(3, "Purpose must be at least 3 characters").max(500),
  recipient: z.string().trim().min(2, "Recipient must be at least 2 characters").max(300),
});
type Values = z.infer<typeof schema>;

export default function Letters() {
  const permissions = usePermissions();
  const [page, setPage] = useState(0);
  const list = useMyLetters(page);
  const items = list.data?.items ?? [];

  return <div className="flex h-full min-h-0 bg-background overflow-auto">
    <div className="w-full max-w-3xl p-5 space-y-6 text-textPrimary">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Letters</h1>
        {permissions.data?.reviewer && <Link href="/letters/review" className="text-sm underline">Review requests</Link>}
      </div>
      <RequestForm />
      <section className="space-y-3">
        <h2 className="text-xl font-semibold">My requests</h2>
        {list.isPending && <p role="status">Loading requests…</p>}
        {list.isError && !list.data && <div role="alert" className="space-y-2">
          <p>Your requests could not be loaded. {errorMessage(list.error)}</p>
          <Button onClick={() => { void list.refetch(); }}>Try again</Button>
        </div>}
        {list.data && items.length === 0 && <p className="text-textSecondary">You have not requested any letters yet.</p>}
        {items.length > 0 && <ul className="divide-y divide-borderPrimary rounded-xl border border-borderPrimary">
          {items.map((r) => <li key={r.id} className="p-4 space-y-1" aria-label={`${TYPE_LABEL[r.type]} request`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold"><Link href={`/letters/${r.id}`} className="hover:underline">{TYPE_LABEL[r.type]}</Link></h3>
                <p className="text-sm text-textSecondary">For {r.recipient} · requested {when(r.createdAt)}</p>
              </div>
              <LetterStatusBadge status={r.status} />
            </div>
            <p className="text-sm">{STATUS[r.status].explain}</p>
            {r.missingFacts.length > 0 && r.status === "REQUESTED" && <p className="text-sm font-medium">Some employment facts are missing from your record; HR cannot approve until they are added.</p>}
          </li>)}
        </ul>}
        {list.data && (page > 0 || list.data.hasNext) && <nav aria-label="Pages" className="flex items-center gap-3">
          <Button disabled={page === 0 || list.isFetching} onClick={() => setPage((p) => Math.max(0, p - 1))}>Newer</Button>
          <span className="text-sm">Page {page + 1}</span>
          <Button disabled={!list.data.hasNext || list.isFetching} onClick={() => setPage((p) => p + 1)}>Older</Button>
        </nav>}
      </section>
    </div>
  </div>;
}

function RequestForm() {
  const permissions = usePermissions();
  const create = useLetterMutation(lettersApi.create);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { purpose: "", recipient: "" } });
  const errors = form.formState.errors;
  const types = (permissions.data?.types ?? []).filter((t) => t.templateVersion != null);

  if (permissions.isPending) return <p role="status">Loading…</p>;
  if (permissions.isError) return <p role="alert">Letter requests are unavailable right now. {errorMessage(permissions.error)}</p>;
  if (!permissions.data.requester) return <p role="alert" className="rounded-lg border border-borderPrimary p-3 text-sm">
    Your employment record has not reached the document service yet, so you cannot request letters. Please contact HR.
  </p>;

  const submit = form.handleSubmit((values) => create.mutate(values, { onSuccess: () => form.reset({ purpose: "", recipient: "" }) }));
  return <form onSubmit={submit} className="space-y-3 rounded-xl border border-borderPrimary p-4" noValidate>
    <h2 className="text-xl font-semibold">Request a letter</h2>
    <p className="text-sm text-textSecondary">Employment details come from HR records, not from this form. HR reviews every request.</p>
    <fieldset className="space-y-1">
      <legend className="text-sm font-medium">Letter type</legend>
      {types.map((t) => <label key={t.type} className="flex items-center gap-2 text-sm">
        <input type="radio" value={t.type} {...form.register("type")} />
        {t.label}
      </label>)}
      {errors.type && <p role="alert" className="text-sm text-red-500">{errors.type.message}</p>}
    </fieldset>
    <label className="block text-sm font-medium">Purpose
      <textarea className={field} rows={2} maxLength={500} placeholder="e.g. Visa application" {...form.register("purpose")} />
    </label>
    {errors.purpose && <p role="alert" className="text-sm text-red-500">{errors.purpose.message}</p>}
    <label className="block text-sm font-medium">Addressed to
      <input className={field} maxLength={300} placeholder="e.g. Embassy of Japan, Colombo" {...form.register("recipient")} />
    </label>
    {errors.recipient && <p role="alert" className="text-sm text-red-500">{errors.recipient.message}</p>}
    {create.isError && <p role="alert" className="text-sm text-red-500">{errorMessage(create.error)}</p>}
    {create.isSuccess && <p role="status" className="text-sm">Request sent. <Link className="underline" href={`/letters/${create.data.id}`}>View it</Link>.</p>}
    <Button type="submit" disabled={create.isPending}>{create.isPending ? "Sending…" : "Submit request"}</Button>
  </form>;
}
