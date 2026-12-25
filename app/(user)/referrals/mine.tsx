"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/app/context/AuthContext";
import { Button } from "@/app/components/ui/Button";
import { errorMessage } from "../vacancies/shared";
import { referralsApi } from "./api";
import { CvLink, ReferralStatusLabel, when } from "./shared";

function Detail({ id }: { id: string }) {
  const { user } = useAuth();
  const query = useQuery({ queryKey: ["referrals", user?.id, "mine", id], queryFn: () => referralsApi.get(id) });
  if (query.isPending) return <p role="status">Loading referral…</p>;
  if (query.error) return <p role="alert">{errorMessage(query.error)}</p>;
  const r = query.data;
  return (
    <div className="space-y-3">
      <h2 className="flex flex-wrap items-center gap-2 text-xl font-semibold break-words">{r.vacancyTitle} <ReferralStatusLabel status={r.status} /></h2>
      {r.anonymized ? <p>Candidate details were removed under the retention policy.</p> : (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-textSecondary">Candidate</dt><dd className="break-words">{r.candidateName}</dd>
          <dt className="text-textSecondary">Email</dt><dd className="break-all">{r.candidateEmail}</dd>
        </dl>
      )}
      {r.cvFilename && <CvLink filename={r.cvFilename} fetchLink={() => referralsApi.cv(r.id)} />}
      <h3 className="font-semibold">History</h3>
      <ol className="space-y-1 text-sm">
        {r.history.map((h, i) => <li key={i}><ReferralStatusLabel status={h.status} /> {when(h.occurredAt)}</li>)}
      </ol>
    </div>
  );
}

export default function MyReferrals() {
  const { user } = useAuth();
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string>();
  const list = useQuery({ queryKey: ["referrals", user?.id, "mine", "page", page], queryFn: () => referralsApi.mine(page), enabled: !!user });
  return (
    <main className="h-full overflow-y-auto p-5 text-textPrimary">
      <h1 className="text-2xl font-semibold">My referrals</h1>
      <p className="mb-4 text-sm text-textSecondary">Candidates you referred and where HR is with them. Refer someone from an open vacancy.</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          {list.isPending ? <p role="status">Loading referrals…</p>
            : list.error ? <p role="alert">{errorMessage(list.error)}</p>
            : list.data.items.length === 0 ? <p>You have not referred anyone yet.</p>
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
        <section aria-label="Referral details" className="self-start rounded-xl border border-borderPrimary p-4">
          {selected ? <Detail key={selected} id={selected} /> : <p>Select a referral to see its progress.</p>}
        </section>
      </div>
    </main>
  );
}
