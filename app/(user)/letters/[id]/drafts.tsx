"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/app/components/ui/Button";
import { useAuth } from "@/app/context/AuthContext";
import {
  errorMessage, lettersApi, useGeneration, useLetterMutation, when,
  type GenerationJob, type GenerationOverview, type GeneratorKind, type LetterDraft, type LetterRequest,
} from "../api";

const JOB_LABEL: Record<GenerationJob["status"], string> = {
  QUEUED: "Waiting to start",
  RUNNING: "Generating",
  SUCCEEDED: "Done",
  FAILED: "Failed",
};

const SOURCE_LABEL: Record<LetterDraft["source"], string> = {
  TEMPLATE: "Template (deterministic)",
  AI: "AI-assisted",
  HR_EDIT: "Edited by HR",
};

/**
 * HR draft workspace for one approved request: generate (template or AI-assisted, chosen
 * explicitly), follow the job, edit the newest draft into a new version and approve it.
 * The API enforces the same HR-only rules on every call.
 */
export function DraftPanel({ request: r }: { request: LetterRequest }) {
  const generation = useGeneration(r.id, true);
  const { user } = useAuth();
  const client = useQueryClient();
  const status = generation.data?.status;
  const seen = useRef(status);
  // When the worker finishes, refresh the request (status, history) as well.
  useEffect(() => {
    if (status && seen.current && status !== seen.current) void client.invalidateQueries({ queryKey: ["letters", user?.id, "detail", r.id] });
    seen.current = status;
  }, [status, client, user?.id, r.id]);

  if (generation.isPending) return <p role="status">Loading drafts…</p>;
  if (generation.isError || !generation.data) return <div role="alert" className="space-y-2">
    <p>Drafts could not be loaded. {errorMessage(generation.error)}</p>
    <Button onClick={() => { void generation.refetch(); }}>Try again</Button>
  </div>;
  const o = generation.data;
  const current = o.drafts.find((d) => d.id === o.currentDraftId);
  return <section aria-label="Letter draft" className="space-y-4 rounded-xl border border-borderPrimary p-4">
    <h2 className="text-lg font-semibold">Letter draft</h2>
    <p className="text-sm text-textSecondary">
      Drafts use only the approved facts shown above. Approving a draft does not issue the letter; issuing comes later.
    </p>
    <Generate overview={o} hasDraft={!!current} />
    <JobStatus overview={o} />
    {current && <DraftEditor key={current.id} overview={o} draft={current} />}
    {o.drafts.length > 1 && <Versions drafts={o.drafts.filter((d) => d.id !== current?.id)} />}
  </section>;
}

function Generate({ overview: o, hasDraft }: { overview: GenerationOverview; hasDraft: boolean }) {
  const generate = useLetterMutation(lettersApi.generate);
  const busy = o.status === "GENERATING" || !!o.activeJob || generate.isPending;
  const allowed = ["APPROVED_FOR_GENERATION", "GENERATION_FAILED", "DRAFT_READY"].includes(o.status);
  const run = (generator: GeneratorKind) => {
    if (hasDraft && !window.confirm("Generate a new draft? It becomes the newest version and any draft approval is withdrawn.")) return;
    generate.mutate({ id: o.requestId, version: o.requestVersion, generator });
  };
  return <div className="space-y-2">
    <h3 className="font-medium">{hasDraft ? "Generate again" : "Generate draft"}</h3>
    <ul className="space-y-2">
      {o.generators.map((g) => <li key={g.kind} className="rounded-lg border border-borderPrimary p-3 text-sm space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{g.label}</span>
          {g.kind === "AI" && <span className="rounded-full bg-purple-100 px-2 py-0.5 text-xs text-purple-800 dark:bg-purple-900/40 dark:text-purple-200">AI-assisted</span>}
          {g.kind === "TEMPLATE" && <span className="text-xs text-textSecondary">Always available</span>}
        </div>
        <p className="text-textSecondary">
          {g.kind === "TEMPLATE"
            ? "Fills the approved template version with the approved facts."
            : g.available
              ? `Rewords the template with ${g.model}. Facts are filled in afterwards from the approved snapshot; a draft that adds facts of its own is rejected.`
              : "Not configured for this environment. Use the template generator."}
        </p>
        <p className="text-xs text-textSecondary">Sent outside: {g.kind === "TEMPLATE" ? "nothing." : g.dataShared}</p>
        <Button disabled={!allowed || busy || !g.available} onClick={() => run(g.kind)}>
          {g.kind === "AI" ? "Generate AI-assisted draft" : "Generate from template"}
        </Button>
      </li>)}
    </ul>
    {generate.isError && <p role="alert" className="text-sm">{errorMessage(generate.error)}</p>}
  </div>;
}

function JobStatus({ overview: o }: { overview: GenerationOverview }) {
  const job = o.activeJob ?? o.jobs[0];
  if (!job) return null;
  return <div role="status" aria-live="polite" className="text-sm space-y-1">
    <p>
      <span className="font-medium">Generation status:</span> {JOB_LABEL[job.status]}
      {" "}({job.generator === "AI" ? "AI-assisted" : "template"}, attempt {job.attempts} of {job.maxAttempts})
    </p>
    {job.status === "QUEUED" && job.attempts > 0 && <p className="text-textSecondary">The last attempt failed and will be retried automatically.</p>}
    {job.lastError && job.status !== "SUCCEEDED" && <p className="text-textSecondary">Last error: {job.lastError}</p>}
    {job.status === "FAILED" && <p>No draft was saved. Try again, or use the template generator, which is always available.</p>}
  </div>;
}

function DraftEditor({ overview: o, draft: d }: { overview: GenerationOverview; draft: LetterDraft }) {
  const edit = useLetterMutation(lettersApi.editDraft);
  const approve = useLetterMutation(lettersApi.approveDraft);
  const [text, setText] = useState(d.body);
  const changed = text.trim() !== d.body.trim();
  const approved = o.approvedDraftId === d.id;
  const busy = edit.isPending || approve.isPending || o.status !== "DRAFT_READY";
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center gap-2">
      <h3 className="font-medium">Draft version {d.version}</h3>
      {d.aiAssisted && <span className="rounded-full bg-purple-100 px-2 py-0.5 text-xs text-purple-800 dark:bg-purple-900/40 dark:text-purple-200">AI-assisted draft</span>}
      {approved && <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-800 dark:bg-green-900/40 dark:text-green-200">Approved – not issued</span>}
    </div>
    <DraftMeta draft={d} />
    {d.aiAssisted && <p className="text-sm">This wording was written with AI help. Read it in full before approving.</p>}
    <label className="block text-sm font-medium">Letter text
      <textarea aria-label="Letter text" className="mt-1 w-full rounded-lg border border-borderPrimary bg-background px-3 py-2 font-mono text-sm"
        rows={14} maxLength={20000} value={text} onChange={(e) => setText(e.target.value)} />
    </label>
    <p className="text-xs text-textSecondary">{"{{letter.date}}"} is filled in when the letter is issued. Keep the approved facts exactly as shown.</p>
    <div className="flex flex-wrap gap-2">
      <Button disabled={busy || !changed} onClick={() => edit.mutate({ id: o.requestId, draftId: d.id, version: o.requestVersion, body: text })}>
        {edit.isPending ? "Saving…" : "Save as new version"}
      </Button>
      {changed && <Button disabled={busy} onClick={() => setText(d.body)}>Discard changes</Button>}
      <Button disabled={busy || changed || approved} onClick={() => {
        if (window.confirm(`Approve draft version ${d.version}${d.aiAssisted ? " (AI-assisted)" : ""}? This does not issue the letter.`))
          approve.mutate({ id: o.requestId, draftId: d.id, version: o.requestVersion });
      }}>
        {approve.isPending ? "Approving…" : approved ? "Draft approved" : "Approve draft"}
      </Button>
    </div>
    {changed && <p className="text-xs text-textSecondary">Save your changes as a new version before approving.</p>}
    {edit.isError && <p role="alert" className="text-sm">{errorMessage(edit.error)}</p>}
    {approve.isError && <p role="alert" className="text-sm">{errorMessage(approve.error)}</p>}
  </div>;
}

function DraftMeta({ draft: d }: { draft: LetterDraft }) {
  return <p className="text-xs text-textSecondary">
    {SOURCE_LABEL[d.source]} · {d.model ? `model ${d.model}` : d.generatorId} · template version {d.templateVersion}
    {" "}· {d.createdBy === 0 ? "generated" : `by user #${d.createdBy}`} {when(d.createdAt)}
    {d.approvedAt && <> · approved by user #{d.approvedBy} {when(d.approvedAt)}</>}
  </p>;
}

function Versions({ drafts }: { drafts: LetterDraft[] }) {
  return <details className="text-sm">
    <summary className="cursor-pointer">Earlier versions ({drafts.length})</summary>
    <ol className="mt-2 space-y-3">
      {drafts.map((d) => <li key={d.id} className="space-y-1">
        <p className="font-medium">Version {d.version}{d.aiAssisted ? " · AI-assisted" : ""}</p>
        <DraftMeta draft={d} />
        <pre className="whitespace-pre-wrap rounded-lg border border-borderPrimary p-2 text-xs">{d.body}</pre>
      </li>)}
    </ol>
  </details>;
}
