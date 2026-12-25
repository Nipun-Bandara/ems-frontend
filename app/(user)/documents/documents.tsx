"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/app/components/ui/Button";
import { DownloadButton } from "./download-button";
import { StatusBadge } from "./status-badge";
import { CATEGORIES, categoryLabel, day, errorMessage, formatSize, useMyDocuments, type Category } from "./api";

export default function Documents() {
  const [page, setPage] = useState(0);
  const [category, setCategory] = useState<Category | undefined>();
  const list = useMyDocuments(page, category);
  const items = list.data?.items ?? [];

  return <div className="flex h-full min-h-0 bg-background overflow-auto">
    <div className="w-full max-w-3xl p-5 space-y-4 text-textPrimary">
      <h1 className="text-3xl font-bold">My documents</h1>
      <p className="text-sm text-textSecondary">Letters, contracts and other documents HR has issued to you. Downloads use short-lived private links.</p>
      <label className="flex items-center gap-2 text-sm">
        Category
        <select
          className="rounded-md border border-borderPrimary bg-background px-2 py-1"
          value={category ?? ""}
          onChange={(e) => { setCategory((e.target.value || undefined) as Category | undefined); setPage(0); }}
        >
          <option value="">All categories</option>
          {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      </label>
      {list.isPending && <p role="status">Loading documents…</p>}
      {list.isError && !list.data && <div role="alert" className="space-y-2">
        <p>Your documents could not be loaded. {errorMessage(list.error)}</p>
        <Button onClick={() => { void list.refetch(); }}>Try again</Button>
      </div>}
      {list.data && items.length === 0 && <p className="text-textSecondary">
        {category ? `No ${categoryLabel(category).toLowerCase()} documents.` : "You have no documents yet. Documents HR issues to you will appear here."}
      </p>}
      {items.length > 0 && <ul className="divide-y divide-borderPrimary rounded-xl border border-borderPrimary">
        {items.map((d) => <li key={d.id} className="p-4 space-y-2" aria-label={d.title}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold"><Link href={`/documents/${d.id}`} className="hover:underline">{d.title}</Link></h2>
              <p className="text-sm text-textSecondary">{categoryLabel(d.category)} · {d.fileName} · {formatSize(d.sizeBytes)} · issued {day(d.createdAt)}</p>
            </div>
            <div className="flex items-center gap-3">
              <StatusBadge status={d.status} />
              <Link href={`/documents/${d.id}`} className="text-sm underline">Details</Link>
            </div>
          </div>
          <DownloadButton document={d} />
        </li>)}
      </ul>}
      {list.data && (page > 0 || list.data.hasNext) && <nav aria-label="Pages" className="flex items-center gap-3">
        <Button disabled={page === 0 || list.isFetching} onClick={() => setPage((p) => Math.max(0, p - 1))}>Newer</Button>
        <span className="text-sm">Page {page + 1}</span>
        <Button disabled={!list.data.hasNext || list.isFetching} onClick={() => setPage((p) => p + 1)}>Older</Button>
      </nav>}
    </div>
  </div>;
}
