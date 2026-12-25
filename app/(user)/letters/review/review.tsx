"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/app/components/ui/Button";
import { LetterStatusBadge } from "../status";
import { STATUS, TYPE_LABEL, errorMessage, useReviewQueue, when, type LetterStatus } from "../api";

const FILTERS: LetterStatus[] = ["REQUESTED", "APPROVED_FOR_GENERATION", "GENERATING", "DRAFT_READY", "GENERATION_FAILED", "REJECTED", "CANCELLED"];

export default function LetterReview() {
  const [status, setStatus] = useState<LetterStatus>("REQUESTED");
  const [page, setPage] = useState(0);
  const queue = useReviewQueue(status, page);
  const items = queue.data?.items ?? [];

  return <div className="flex h-full min-h-0 bg-background overflow-auto">
    <div className="w-full max-w-3xl p-5 space-y-4 text-textPrimary">
      <h1 className="text-3xl font-bold">Letter requests</h1>
      <p className="text-sm text-textSecondary">Open an approved request to generate a draft, edit it and approve it. Approving a draft does not issue the letter; issuing comes later.</p>
      <div role="group" aria-label="Status" className="flex flex-wrap gap-3 text-sm">
        {FILTERS.map((s) => <button key={s} type="button" aria-pressed={status === s} className={status === s ? "font-semibold underline" : ""}
          onClick={() => { setStatus(s); setPage(0); }}>{STATUS[s].label}</button>)}
      </div>
      {queue.isPending && <p role="status">Loading requests…</p>}
      {queue.isError && !queue.data && <div role="alert" className="space-y-2">
        <p>Requests could not be loaded. {errorMessage(queue.error)}</p>
        <Button onClick={() => { void queue.refetch(); }}>Try again</Button>
      </div>}
      {queue.data && items.length === 0 && <p className="text-textSecondary">{status === "REQUESTED" ? "No requests are waiting for review." : "No requests with this status."}</p>}
      {items.length > 0 && <ul className="divide-y divide-borderPrimary rounded-xl border border-borderPrimary">
        {items.map((r) => {
          const name = r.requestedFacts.facts["employee.fullName"]?.value ?? `Employee #${r.ownerUserId}`;
          return <li key={r.id} className="p-4 space-y-1" aria-label={`${TYPE_LABEL[r.type]} for ${name}`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold"><Link href={`/letters/${r.id}`} className="hover:underline">{TYPE_LABEL[r.type]} — {name}</Link></h2>
                <p className="text-sm text-textSecondary">For {r.recipient} · requested {when(r.createdAt)}</p>
              </div>
              <LetterStatusBadge status={r.status} />
            </div>
            {r.missingFacts.length > 0 && <p className="text-sm font-medium">{r.missingFacts.length} required fact{r.missingFacts.length > 1 ? "s" : ""} missing</p>}
          </li>;
        })}
      </ul>}
      {queue.data && (page > 0 || queue.data.hasNext) && <nav aria-label="Pages" className="flex items-center gap-3">
        <Button disabled={page === 0 || queue.isFetching} onClick={() => setPage((p) => Math.max(0, p - 1))}>Previous</Button>
        <span className="text-sm">Page {page + 1}</span>
        <Button disabled={!queue.data.hasNext || queue.isFetching} onClick={() => setPage((p) => p + 1)}>Next</Button>
      </nav>}
    </div>
  </div>;
}
