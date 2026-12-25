"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/app/components/ui/Button";
import { useAuth } from "@/app/context/AuthContext";
import {
  errorMessage, errorStatus, lettersApi, useIssued, useLetterMutation, usePdf, useSignedLink, when,
  type IssuedLetter, type LetterRender, type LetterRequest, type PdfOverview, type SignedLink,
} from "../api";

const RENDER_LABEL: Record<LetterRender["status"], string> = {
  QUEUED: "Waiting to start",
  RUNNING: "Preparing PDF",
  SUCCEEDED: "PDF ready",
  FAILED: "Failed",
};

const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
const pages = (n: number) => `${n} page${n === 1 ? "" : "s"}`;

/**
 * HR: turn the approved draft into a PDF, check it, then issue it. The API enforces the same
 * rules: only a verified PDF of the approved, newest draft can be issued, never your own.
 */
export function PdfPanel({ request: r }: { request: LetterRequest }) {
  const pdf = usePdf(r.id, true);
  const { user } = useAuth();
  const client = useQueryClient();
  // A render does not change the request; if its status moved (e.g. another HR user issued it
  // or edited the draft), refresh the request too.
  const pdfStatus = pdf.data?.status;
  useEffect(() => {
    if (pdfStatus && pdfStatus !== r.status) void client.invalidateQueries({ queryKey: ["letters", user?.id, "detail", r.id] });
  }, [pdfStatus, r.status, r.id, client, user?.id]);

  if (pdf.isPending) return <p role="status">Loading PDF status…</p>;
  if (pdf.isError || !pdf.data) return <div role="alert" className="space-y-2">
    <p>The PDF status could not be loaded. {errorMessage(pdf.error)}</p>
    <Button onClick={() => { void pdf.refetch(); }}>Try again</Button>
  </div>;
  const o = pdf.data;
  if (o.issued) return null;
  return <section aria-label="Issue letter" className="space-y-4 rounded-xl border border-borderPrimary p-4">
    <h2 className="text-lg font-semibold">Issue letter</h2>
    <p className="text-sm text-textSecondary">
      The PDF is made from the approved draft only, with the standard letter layout. Check it, then issue it. Issuing
      files the PDF in the employee&apos;s documents and tells them it is ready. The PDF is not digitally signed.
    </p>
    {!o.approvedDraftId
      ? <p className="text-sm">Approve the newest draft above first. Editing or regenerating a draft withdraws its approval and any PDF made from it.</p>
      : <Prepare overview={o} />}
    <RenderStatus overview={o} />
    {o.issuableRender && <Issue overview={o} render={o.issuableRender} />}
  </section>;
}

function Prepare({ overview: o }: { overview: PdfOverview }) {
  const prepare = useLetterMutation(lettersApi.preparePdf);
  if (!o.canPrepare && !prepare.isError) return null;
  return <div className="space-y-1">
    <Button disabled={!o.canPrepare || prepare.isPending || !o.approvedDraftId}
      onClick={() => prepare.mutate({ id: o.requestId, version: o.requestVersion, draftId: o.approvedDraftId! })}>
      {prepare.isPending ? "Queuing…" : `Prepare PDF of draft v${o.approvedDraftVersion}`}
    </Button>
    {prepare.isError && <p role="alert" className="text-sm">{errorMessage(prepare.error)}</p>}
  </div>;
}

function RenderStatus({ overview: o }: { overview: PdfOverview }) {
  const latest = o.activeRender ?? o.renders[0];
  if (!latest || latest.id === o.issuableRender?.id) return null;
  const stale = latest.draftId !== o.approvedDraftId;
  return <div role="status" aria-live="polite" className="space-y-1 text-sm">
    <p>
      <span className="font-medium">PDF status:</span> {RENDER_LABEL[latest.status]} (draft v{latest.draftVersion}, attempt {latest.attempts} of {latest.maxAttempts})
    </p>
    {latest.status === "QUEUED" && latest.attempts > 0 && <p className="text-textSecondary">The last attempt failed and will be retried automatically.</p>}
    {latest.lastError && latest.status !== "SUCCEEDED" && <p className="text-textSecondary">Last error: {latest.lastError}</p>}
    {latest.status === "FAILED" && <p>No PDF was issued. You can prepare it again.</p>}
    {stale && latest.status === "SUCCEEDED" && <p>This PDF is of an older draft and cannot be issued.</p>}
  </div>;
}

function Issue({ overview: o, render: p }: { overview: PdfOverview; render: LetterRender }) {
  const preview = useSignedLink(lettersApi.previewPdf);
  const issue = useLetterMutation(lettersApi.issue);
  return <div className="space-y-3">
    <h3 className="font-medium">PDF of draft v{p.draftVersion}</h3>
    <p className="text-xs text-textSecondary">
      {p.pageCount != null && pages(p.pageCount)} · {p.sizeBytes != null && size(p.sizeBytes)} · template version {p.templateVersion} ·
      layout v{p.layoutVersion} · prepared {p.generatedAt && when(p.generatedAt)} · SHA-256 <code>{p.sha256?.slice(0, 16)}…</code>
    </p>
    <div className="flex flex-wrap gap-2">
      <Button disabled={preview.isPending} onClick={() => preview.mutate({ id: o.requestId, renderId: p.id })}>
        {preview.isPending ? "Preparing…" : "Preview PDF"}
      </Button>
      <Button disabled={issue.isPending} onClick={() => {
        if (window.confirm(`Issue this letter? The PDF of draft v${p.draftVersion} (${p.pageCount != null ? pages(p.pageCount) : ""}) is checked once more, `
          + "filed in the employee's documents and they are notified. An issued letter cannot be changed. It is not digitally signed."))
          issue.mutate({ id: o.requestId, version: o.requestVersion, renderId: p.id });
      }}>
        {issue.isPending ? "Issuing…" : "Issue letter"}
      </Button>
    </div>
    {preview.data && <LinkLine link={preview.data} again="Preview PDF" />}
    {preview.isError && <p role="alert" className="text-sm">{errorMessage(preview.error)}</p>}
    {issue.isError && <p role="alert" className="text-sm">{errorMessage(issue.error)} {errorStatus(issue.error) === 503 && "Nothing was issued."}</p>}
  </div>;
}

/** Owner and HR: the issued version and a fresh download link on demand. */
export function IssuedSection({ request: r }: { request: LetterRequest }) {
  const issued = useIssued(r.id, r.status === "ISSUED");
  const download = useSignedLink(lettersApi.downloadIssued);
  if (r.status !== "ISSUED") return null;
  if (issued.isPending) return <p role="status">Loading the issued letter…</p>;
  if (issued.isError || !issued.data) return <div role="alert" className="space-y-2">
    <p>The issued letter could not be loaded. {errorMessage(issued.error)}</p>
    <Button onClick={() => { void issued.refetch(); }}>Try again</Button>
  </div>;
  const i: IssuedLetter = issued.data;
  return <section aria-label="Issued letter" className="space-y-3 rounded-xl border border-borderPrimary p-4">
    <h2 className="text-lg font-semibold">Issued letter</h2>
    <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1 text-sm">
      <dt className="text-textSecondary">Issued</dt><dd>{when(i.issuedAt)}</dd>
      <dt className="text-textSecondary">Version</dt><dd>Draft v{i.draftVersion}{i.aiAssisted ? " (AI-assisted wording, checked and approved by HR)" : ""}, template version {i.templateVersion}</dd>
      <dt className="text-textSecondary">File</dt><dd>{i.fileName} · {pages(i.pageCount)} · {size(i.sizeBytes)}</dd>
      <dt className="text-textSecondary">SHA-256</dt><dd><code className="break-all text-xs">{i.sha256}</code></dd>
    </dl>
    <p className="text-xs text-textSecondary">This PDF is not digitally signed. It is also listed under My documents.</p>
    <Button disabled={download.isPending} onClick={() => download.mutate(r.id)}>{download.isPending ? "Preparing…" : "Download PDF"}</Button>
    {download.data && <LinkLine link={download.data} again="Download PDF" />}
    {download.isError && <p role="alert" className="text-sm">{errorMessage(download.error)}</p>}
  </section>;
}

function LinkLine({ link, again }: { link: SignedLink; again: string }) {
  return <p className="text-sm">
    <a href={link.url} target="_blank" rel="noopener noreferrer" className="underline">Open {link.fileName}</a>
    {" "}· link expires at {new Date(link.expiresAt).toLocaleTimeString()}. Press {again} again for a new link.
  </p>;
}
