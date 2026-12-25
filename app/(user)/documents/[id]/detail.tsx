"use client";

import Link from "next/link";
import { Button } from "@/app/components/ui/Button";
import { DownloadButton } from "../download-button";
import { StatusBadge } from "../status-badge";
import { categoryLabel, day, errorMessage, errorStatus, formatSize, isDocumentId, useDocument, when } from "../api";

export default function DocumentDetail({ id }: { id: string }) {
  const doc = useDocument(id);
  const back = <Link href="/documents" className="text-sm underline">← My documents</Link>;
  // Missing and "not yours" look the same, as the API makes them.
  const notFound = !isDocumentId(id) || errorStatus(doc.error) === 404;

  return <div className="flex h-full min-h-0 bg-background overflow-auto">
    <div className="w-full max-w-3xl p-5 space-y-4 text-textPrimary">
      {back}
      {notFound ? <div role="alert" className="space-y-1">
        <h1 className="text-2xl font-bold">Document not found</h1>
        <p className="text-textSecondary">It may not exist, or it is not available to you.</p>
      </div> : doc.isPending ? <p role="status">Loading document…</p> : doc.isError ? <div role="alert" className="space-y-2">
        <p>The document could not be loaded. {errorMessage(doc.error)}</p>
        <Button onClick={() => { void doc.refetch(); }}>Try again</Button>
      </div> : <article className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-bold">{doc.data.title}</h1>
          <StatusBadge status={doc.data.status} />
        </div>
        <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
          <dt className="text-textSecondary">Category</dt><dd>{categoryLabel(doc.data.category)}</dd>
          <dt className="text-textSecondary">File</dt><dd>{doc.data.fileName} ({formatSize(doc.data.sizeBytes)})</dd>
          <dt className="text-textSecondary">Issued</dt><dd>{when(doc.data.createdAt)}</dd>
          <dt className="text-textSecondary">Last updated</dt><dd>{when(doc.data.updatedAt)}</dd>
          {doc.data.archivedAt && <><dt className="text-textSecondary">Archived</dt><dd>{when(doc.data.archivedAt)}</dd></>}
          {doc.data.retainUntil && <><dt className="text-textSecondary">Kept until</dt><dd>{day(doc.data.retainUntil)}</dd></>}
        </dl>
        {doc.data.status === "ARCHIVED" && <p className="text-sm text-textSecondary">
          This document is archived. You can still download it until the retention period ends.
        </p>}
        {doc.data.status === "DELETED"
          ? <p className="text-sm text-textSecondary">This document was deleted under the retention policy and can no longer be downloaded.</p>
          : <DownloadButton document={doc.data} />}
      </article>}
    </div>
  </div>;
}
