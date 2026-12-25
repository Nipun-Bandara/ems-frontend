"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/app/context/AuthContext";
import { Button } from "@/app/components/ui/Button";
import { errorMessage, field } from "../vacancies/shared";
import { NEXT_STATUSES, STATUS_LABELS, referralsApi, type ReferralStatus } from "../referrals/api";
import { CvLink, ReferralStatusLabel, when } from "../referrals/shared";

function Detail({ id }: { id: string }) {
  const { user } = useAuth();
  const client = useQueryClient();
  const key = ["referrals", user?.id, "review", id];
  const query = useQuery({ queryKey: key, queryFn: () => referralsApi.reviewDetail(id) });
  const [note, setNote] = useState("");
  const [notice, setNotice] = useState("");
  const decide = useMutation({
    mutationFn: (status: ReferralStatus) =>
      referralsApi.decide(id, { version: query.data!.version, status, note: note.trim() || null }),
    onSuccess: (result) => {
      client.setQueryData(key, result);
      client.invalidateQueries({ queryKey: ["referrals", user?.id, "review", "list"] });
      setNote("");
      setNotice("");
      toast.success(`Referral marked ${STATUS_LABELS[result.status].toLowerCase()}`);
    },
    onError: (error) => setNotice(errorMessage(error)),
  });
  if (query.isPending) return <p role="status">Loading referral…</p>;
  if (query.error) return <p role="alert">{errorMessage(query.error)}</p>;
  const r = query.data;
  const ownReferral = String(r.referrerUserId) === user?.id;
  const next = NEXT_STATUSES[r.status];
  return (
    <div className="space-y-3 text-sm">
      <h2 className="flex flex-wrap items-center gap-2 text-xl font-semibold break-words">{r.vacancyTitle} <ReferralStatusLabel status={r.status} /></h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-textSecondary">Candidate</dt><dd className="break-words">{r.anonymized ? "Removed under retention" : r.candidateName}</dd>
        {!r.anonymized && <><dt className="text-textSecondary">Email</dt><dd className="break-all">{r.candidateEmail}</dd></>}
        <dt className="text-textSecondary">Referred by</dt><dd>User {r.referrerUserId}</dd>
        <dt className="text-textSecondary">Submitted</dt><dd>{when(r.createdAt)}</dd>
      </dl>
      {r.cvFilename && <CvLink filename={r.cvFilename} fetchLink={() => referralsApi.reviewCv(r.id)} />}
      {notice && <p role="alert" className="text-red-600">{notice}</p>}
      {next.length > 0 && (ownReferral
        ? <p role="status">You submitted this referral, so another HR manager or administrator must review it.</p>
        : <fieldset disabled={decide.isPending} className="space-y-2">
            <legend className="font-semibold">Update status</legend>
            <label className="block">Internal note (required to reject; never shown to the referrer)
              <textarea className={field} rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
            <div className="flex flex-wrap gap-2">
              {next.map((status) => (
                <Button key={status} type="button" disabled={status === "REJECTED" && !note.trim()} onClick={() => decide.mutate(status)}>
                  {status === "IN_REVIEW" ? "Start review" : status === "ACCEPTED" ? "Accept" : "Reject"}
                </Button>
              ))}
            </div>
            {next.includes("ACCEPTED") && <p className="text-textSecondary">Accepting records the recruitment outcome only. It does not create an employee account.</p>}
          </fieldset>)}
      <h3 className="font-semibold">History</h3>
      <ol className="space-y-2">
        {r.history.map((h, i) => (
          <li key={i}>
            <ReferralStatusLabel status={h.status} /> {when(h.occurredAt)} · user {h.actorUserId}
            {h.note && <p className="whitespace-pre-wrap break-words text-textSecondary">{h.note}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function ReferralReview() {
  const { user } = useAuth();
  const [status, setStatus] = useState<ReferralStatus | undefined>("SUBMITTED");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string>();
  const list = useQuery({
    queryKey: ["referrals", user?.id, "review", "list", status, page],
    queryFn: () => referralsApi.review({ status, page }),
    enabled: !!user,
  });
  return (
    <main className="h-full overflow-y-auto p-5 text-textPrimary">
      <h1 className="text-2xl font-semibold">Referral review</h1>
      <label className="mt-4 block max-w-xs text-sm">Status
        <select className={field} value={status ?? ""} onChange={(e) => { setStatus((e.target.value || undefined) as ReferralStatus | undefined); setPage(0); }}>
          <option value="">All statuses</option>
          {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          {list.isPending ? <p role="status">Loading referrals…</p>
            : list.error ? <p role="alert">{errorMessage(list.error)}</p>
            : list.data.items.length === 0 ? <p>No referrals match this filter.</p>
            : <ul className="space-y-2">{list.data.items.map((r) => (
                <li key={r.id}>
                  <button type="button" aria-current={selected === r.id} onClick={() => setSelected(r.id)}
                    className="w-full rounded-xl border border-borderPrimary bg-backgroundSecondary p-4 text-left aria-[current=true]:border-primary">
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold break-words">{r.candidateName ?? "Candidate removed"}</span>
                      <ReferralStatusLabel status={r.status} />
                    </span>
                    <span className="block text-sm text-textSecondary break-words">{r.vacancyTitle} · {when(r.createdAt)}</span>
                  </button>
                </li>))}
              </ul>}
          {list.data && (list.data.hasNext || list.data.hasPrevious) && (
            <nav aria-label="Pages" className="flex items-center gap-3">
              <Button type="button" disabled={!list.data.hasPrevious} onClick={() => setPage(page - 1)}>Previous</Button>
              <span className="text-sm">Page {page + 1}</span>
              <Button type="button" disabled={!list.data.hasNext} onClick={() => setPage(page + 1)}>Next</Button>
            </nav>
          )}
        </div>
        <section aria-label="Selected referral" className="self-start rounded-xl border border-borderPrimary p-4">
          {selected ? <Detail key={selected} id={selected} /> : <p>Select a referral to review it.</p>}
        </section>
      </div>
    </main>
  );
}
