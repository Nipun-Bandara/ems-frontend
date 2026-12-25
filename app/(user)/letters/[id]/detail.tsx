"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/app/components/ui/Button";
import { useAuth } from "@/app/context/AuthContext";
import { FactsTable } from "../facts";
import { LetterStatusBadge } from "../status";
import { DraftPanel } from "./drafts";
import { IssuedSection, PdfPanel } from "./issue";
import {
  STATUS, TYPE_LABEL, errorMessage, errorStatus, factLabel, isLetterId, lettersApi, useLetter, useLetterMutation, usePermissions, when,
  type LetterRequest,
} from "../api";

const DRAFTABLE: LetterRequest["status"][] = ["APPROVED_FOR_GENERATION", "GENERATING", "DRAFT_READY", "GENERATION_FAILED"];

export default function LetterDetail({ id }: { id: string }) {
  const letter = useLetter(id);
  const { user } = useAuth();
  const permissions = usePermissions();
  const notFound = !isLetterId(id) || errorStatus(letter.error) === 404;
  const r = letter.data;
  const own = r != null && String(r.ownerUserId) === String(user?.id);

  return <div className="flex h-full min-h-0 bg-background overflow-auto">
    <div className="w-full max-w-3xl p-5 space-y-5 text-textPrimary">
      <Link href={own || !permissions.data?.reviewer ? "/letters" : "/letters/review"} className="text-sm underline">
        ← {own || !permissions.data?.reviewer ? "Letters" : "Review requests"}
      </Link>
      {notFound ? <div role="alert" className="space-y-1">
        <h1 className="text-2xl font-bold">Request not found</h1>
        <p className="text-textSecondary">It may not exist, or it is not available to you.</p>
      </div> : letter.isPending ? <p role="status">Loading request…</p> : letter.isError || !r ? <div role="alert" className="space-y-2">
        <p>The request could not be loaded. {errorMessage(letter.error)}</p>
        <Button onClick={() => { void letter.refetch(); }}>Try again</Button>
      </div> : <article className="space-y-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold">{TYPE_LABEL[r.type]}</h1>
            <LetterStatusBadge status={r.status} />
          </div>
          <p className="text-sm">{STATUS[r.status].explain}</p>
        </div>
        <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
          {!own && <><dt className="text-textSecondary">Employee</dt><dd>#{r.ownerUserId}</dd></>}
          <dt className="text-textSecondary">Purpose</dt><dd className="whitespace-pre-wrap">{r.purpose}</dd>
          <dt className="text-textSecondary">Addressed to</dt><dd>{r.recipient}</dd>
          <dt className="text-textSecondary">Template</dt><dd>{r.template.title} (version {r.template.version})</dd>
          <dt className="text-textSecondary">Requested</dt><dd>{when(r.createdAt)}</dd>
          {r.rejectionReason && <><dt className="text-textSecondary">Rejection reason</dt><dd className="whitespace-pre-wrap font-medium">{r.rejectionReason}</dd></>}
        </dl>
        {r.approvedFacts
          ? <FactsTable snapshot={r.approvedFacts} title="Approved facts" pending={false} />
          : <FactsTable snapshot={r.requestedFacts} title="Facts on record when requested" pending={r.status === "REQUESTED"} />}
        {own && (r.status === "REQUESTED" || r.status === "APPROVED_FOR_GENERATION") && <CancelButton request={r} />}
        {!own && permissions.data?.reviewer && r.status === "REQUESTED" && <ReviewPanel request={r} />}
        <IssuedSection request={r} />
        {!own && permissions.data?.reviewer && DRAFTABLE.includes(r.status) && <DraftPanel request={r} />}
        {!own && permissions.data?.reviewer && r.status === "DRAFT_READY" && <PdfPanel request={r} />}
        {permissions.data?.reviewer && own && r.status === "REQUESTED" && <p className="text-sm text-textSecondary">Another HR reviewer must review your own request.</p>}
        <History request={r} />
      </article>}
    </div>
  </div>;
}

function CancelButton({ request: r }: { request: LetterRequest }) {
  const cancel = useLetterMutation(lettersApi.cancel);
  return <div className="space-y-1">
    <Button disabled={cancel.isPending} onClick={() => { if (window.confirm("Cancel this letter request?")) cancel.mutate({ id: r.id, version: r.version }); }}>
      Cancel request
    </Button>
    {cancel.isError && <p role="alert" className="text-sm">{errorMessage(cancel.error)}</p>}
  </div>;
}

function ReviewPanel({ request: r }: { request: LetterRequest }) {
  const approve = useLetterMutation(lettersApi.approve);
  const reject = useLetterMutation(lettersApi.reject);
  const [reason, setReason] = useState("");
  const missing = r.requestedFacts.missing;
  const busy = approve.isPending || reject.isPending;
  const trimmed = reason.trim();
  return <section aria-label="Review" className="space-y-3 rounded-xl border border-borderPrimary p-4">
    <h2 className="text-lg font-semibold">Review</h2>
    <p className="text-sm text-textSecondary">Approving re-reads the employee&apos;s current records and stores them as the approved facts. It is refused if a required fact is missing.</p>
    {missing.length > 0 && <p className="text-sm">Missing when requested: {missing.map(factLabel).join(", ")}.</p>}
    <Button disabled={busy} onClick={() => approve.mutate({ id: r.id, version: r.version })}>{approve.isPending ? "Approving…" : "Approve for generation"}</Button>
    {approve.isError && <p role="alert" className="text-sm">{errorMessage(approve.error)}</p>}
    <label className="block text-sm font-medium">Rejection reason (required to reject)
      <textarea className="w-full rounded-lg border border-borderPrimary bg-background px-3 py-2" rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
    </label>
    <Button disabled={busy || trimmed.length < 3} onClick={() => reject.mutate({ id: r.id, version: r.version, reason: trimmed })}>{reject.isPending ? "Rejecting…" : "Reject"}</Button>
    {reject.isError && <p role="alert" className="text-sm">{errorMessage(reject.error)}</p>}
  </section>;
}

function History({ request: r }: { request: LetterRequest }) {
  if (!r.history?.length) return null;
  return <section aria-label="History" className="space-y-2">
    <h2 className="text-lg font-semibold">History</h2>
    <ol className="space-y-1 text-sm">
      {r.history.map((h) => <li key={h.id}>
        <time dateTime={h.at}>{when(h.at)}</time> — {STATUS[h.toStatus].label} {h.actorUserId === 0 ? "(system)" : `by user #${h.actorUserId}`}
        {h.reason && <span className="block pl-4 text-textSecondary">Reason: {h.reason}</span>}
      </li>)}
    </ol>
  </section>;
}
