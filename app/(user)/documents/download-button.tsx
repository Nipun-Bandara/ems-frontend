"use client";

import { Button } from "@/app/components/ui/Button";
import { errorMessage, useDownload, type Document } from "./api";

/**
 * Asks the API for a fresh signed URL (authorized and audited server-side), then offers it. The
 * link expires in minutes; pressing Download again issues a new one.
 */
export function DownloadButton({ document: d }: { document: Document }) {
  const download = useDownload();
  if (d.status === "DELETED") return null;
  const link = download.data;
  return <div className="space-y-1">
    <Button disabled={download.isPending} onClick={() => download.mutate(d.id)} aria-label={`Download ${d.title}`}>
      {download.isPending ? "Preparing…" : "Download"}
    </Button>
    {link && <p className="text-sm">
      <a href={link.url} target="_blank" rel="noopener noreferrer" className="underline">Open {link.fileName}</a>
      {" "}· link expires at {new Date(link.expiresAt).toLocaleTimeString()}. Press Download again for a new link.
    </p>}
    {download.isError && <p role="alert" className="text-sm">{errorMessage(download.error)}</p>}
  </div>;
}
