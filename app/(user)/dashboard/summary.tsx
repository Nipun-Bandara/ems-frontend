"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import api, { type ApiError } from "@/app/lib/axios";
import { useAuth } from "@/app/context/AuthContext";
import type { components } from "@/app/types/contracts/engagement";

type S = components["schemas"];
export type Dashboard = S["Dashboard"];
type Freshness = S["Freshness"];
type Source = S["DashboardSource"];

/** One aggregate read; the engagement service builds it from local projections only. */
export const fetchDashboard = async () => (await api.get<Dashboard>("/engagement/dashboard/me")).data;

export function useDashboard() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["engagement", user?.id, "dashboard"],
    queryFn: fetchDashboard,
    enabled: !!user,
    refetchInterval: 60_000,
    placeholderData: (previous) => previous,
  });
}

const SOURCE_LABEL: Record<Source, string> = {
  leave: "Leave",
  timesheet: "Timesheets",
  claim: "Claims",
  recruitment: "Vacancies",
};

function when(value: string | null | undefined, zone: string) {
  if (!value) return "never";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: zone }).format(new Date(value));
}

function day(value: string, zone: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: zone }).format(new Date(`${value}T00:00:00Z`));
}

/** Explains why a card shows old numbers, no numbers, or numbers still being rebuilt. */
function SourceNotice({ freshness, zone }: { freshness?: Freshness; zone: string }) {
  if (!freshness || freshness.status === "FRESH") return null;
  const label = SOURCE_LABEL[freshness.source];
  if (freshness.status === "UNINITIALIZED") {
    const progress = freshness.rebuild;
    return <p role="status" className="text-sm text-textSecondary">
      {label} data is still being loaded for the first time
      {progress ? ` (${progress.received}${progress.total != null ? ` of ${progress.total}` : ""} records)` : ""}.
      No numbers are shown until it completes.
    </p>;
  }
  if (freshness.status === "REBUILDING") {
    const progress = freshness.rebuild;
    return <p role="status" className="text-sm text-textSecondary">
      Refreshing {label.toLowerCase()} data{progress ? ` (${progress.received}${progress.total != null ? ` of ${progress.total}` : ""})` : ""}. Showing the last complete numbers.
    </p>;
  }
  return <p role="status" className="text-sm font-medium text-amber-700 dark:text-amber-400">
    Out of date: the {label.toLowerCase()} service was last heard from {when(freshness.lastHeardAt, zone)}. These are the last known numbers, not live values.
  </p>;
}

function Card({ title, href, linkText, stale, children }: {
  title: string; href: string; linkText: string; stale?: boolean; children: ReactNode;
}) {
  return <section
    aria-label={title}
    className={`rounded-xl border p-5 space-y-3 text-textPrimary ${stale ? "border-amber-500" : "border-borderPrimary"}`}
  >
    <h2 className="text-lg font-semibold">{title}</h2>
    {children}
    <Link className="block underline text-sm" href={href}>{linkText}</Link>
  </section>;
}

function Stat({ label, value }: { label: ReactNode; value: ReactNode }) {
  return <div className="flex items-baseline justify-between gap-3">
    <dt className="text-textSecondary">{label}</dt>
    <dd className="text-lg font-semibold tabular-nums">{value}</dd>
  </div>;
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-textSecondary">{children}</p>;
}

export default function DashboardSummary() {
  const { user } = useAuth();
  const dashboard = useDashboard();

  if (!user || dashboard.isPending) {
    return <div role="status" aria-live="polite" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {["Leave", "Timesheets", "Claims"].map((name) => (
        <div key={name} className="h-36 animate-pulse rounded-xl border border-borderPrimary" aria-hidden />
      ))}
      <span className="sr-only">Loading your dashboard…</span>
    </div>;
  }
  if (dashboard.isError && !dashboard.data) {
    const status = (dashboard.error as unknown as ApiError)?.status;
    return <section role="alert" className="rounded-xl border border-red-500 p-5 space-y-2 text-textPrimary">
      <h2 className="text-lg font-semibold">Dashboard unavailable</h2>
      <p>{status === 401 ? "Your session has ended. Sign in again." : "The dashboard could not be loaded. Your data is unchanged."}</p>
      <button type="button" className="underline" onClick={() => { void dashboard.refetch(); }}>Try again</button>
    </section>;
  }

  const d = dashboard.data!;
  const zone = d.timezone;
  const source = (name: Source) => d.sources.find((s) => s.source === name);
  const stale = (name: Source) => source(name)?.status === "STALE";
  const reviewTotal = [d.reviews.leave, d.reviews.timesheets, d.reviews.claims];
  const anyReviewKnown = reviewTotal.some((n) => n != null);
  const anyReview = reviewTotal.some((n) => (n ?? 0) > 0);

  return <div className="space-y-3">
    {dashboard.isError && <p role="alert" className="text-sm">
      Could not refresh just now; showing the numbers from {when(d.generatedAt, zone)}.
    </p>}
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <Card title="Leave" href="/leave-management" linkText="Leave balances and requests" stale={stale("leave")}>
        <SourceNotice freshness={source("leave")} zone={zone} />
        {d.leave && <>
          {d.leave.balances.length === 0
            ? <Empty>No leave allocated for {d.leave.year} yet.</Empty>
            : <ul className="text-sm space-y-1" aria-label={`Leave available in ${d.leave.year}`}>
              {d.leave.balances.map((b) => <li key={b.typeId} className="flex justify-between">
                <span>{b.typeName}</span><span className="tabular-nums">{b.available} days available</span>
              </li>)}
            </ul>}
          <dl className="space-y-1">
            <Stat label="Waiting for approval" value={d.leave.pending} />
            {d.leave.finalizing > 0 && <Stat label="Approved, being finalized" value={d.leave.finalizing} />}
            <Stat label="Upcoming approved leave" value={d.leave.upcomingApproved} />
          </dl>
          {d.leave.nextApproved && <p className="text-sm">
            Next: {day(d.leave.nextApproved.startDate, zone)}
            {d.leave.nextApproved.endDate !== d.leave.nextApproved.startDate ? ` to ${day(d.leave.nextApproved.endDate, zone)}` : ""}
          </p>}
        </>}
      </Card>

      <Card title="Timesheets" href="/timesheets" linkText="My timesheets" stale={stale("timesheet")}>
        <SourceNotice freshness={source("timesheet")} zone={zone} />
        {d.timesheets && (d.timesheets.submitted + d.timesheets.returned === 0
          ? <Empty>No timesheets waiting on anyone.</Empty>
          : <dl className="space-y-1">
            <Stat label="Submitted, awaiting review" value={d.timesheets.submitted} />
            <Stat label="Returned for changes" value={d.timesheets.returned} />
          </dl>)}
      </Card>

      <Card title="Expense claims" href="/claims" linkText="My claims" stale={stale("claim")}>
        <SourceNotice freshness={source("claim")} zone={zone} />
        {d.claims && (d.claims.submitted === 0
          ? <Empty>No claims awaiting a decision.</Empty>
          : <dl className="space-y-1">
            <Stat label="Submitted, awaiting decision" value={d.claims.submitted} />
            {d.claims.submittedTotals.map((t) => <Stat key={t.currency} label={`Pending total (${t.currency})`} value={t.total} />)}
          </dl>)}
      </Card>

      {anyReviewKnown && (anyReview || user.roles.some((r) => r !== "EMPLOYEE" && r !== "USER")) && (
        <Card title="Waiting for your review" href="/leave-management" linkText="Leave approvals"
          stale={stale("leave") || stale("timesheet") || stale("claim")}>
          {(["leave", "timesheet", "claim"] as const).map((name) =>
            <SourceNotice key={name} freshness={source(name)} zone={zone} />)}
          {anyReview
            ? <dl className="space-y-1">
              {d.reviews.leave != null && <Stat label="Leave requests" value={d.reviews.leave} />}
              {d.reviews.timesheets != null && <Stat label={<Link className="underline" href="/timesheets/review">Timesheets</Link>} value={d.reviews.timesheets} />}
              {d.reviews.claims != null && <Stat label={<Link className="underline" href="/claims/review">Expense claims</Link>} value={d.reviews.claims} />}
            </dl>
            : <Empty>Nothing is waiting for your review.</Empty>}
        </Card>
      )}

      <Card title="Upcoming events" href="/events" linkText="All company events">
        {d.events.upcoming === 0
          ? <Empty>No events in the next 30 days.</Empty>
          : <>
            <p className="text-sm">{d.events.upcoming} in the next 30 days · you are going to {d.events.going}</p>
            <ul className="text-sm space-y-1">
              {d.events.next.map((e) => <li key={e.id} className="flex justify-between gap-2">
                <span>{e.title}{e.going ? " (going)" : ""}</span>
                <span className="text-textSecondary whitespace-nowrap">{when(e.startsAt, zone)}</span>
              </li>)}
            </ul>
          </>}
      </Card>

      <Card title="Goals and todos" href="#goals-and-todos" linkText="Manage goals and todos">
        {d.goals.activeGoals + d.goals.openTodos === 0
          ? <Empty>No active goals or open todos.</Empty>
          : <dl className="space-y-1">
            <Stat label="Active goals" value={d.goals.activeGoals} />
            {d.goals.overdueGoals > 0 && <Stat label="Goals past target date" value={d.goals.overdueGoals} />}
            <Stat label="Open todos" value={d.goals.openTodos} />
            {d.goals.dueToday > 0 && <Stat label="Due today" value={d.goals.dueToday} />}
            {d.goals.overdueTodos > 0 && <Stat label="Overdue todos" value={d.goals.overdueTodos} />}
          </dl>}
      </Card>

      <Card title="Open vacancies" href="/vacancies" linkText="Browse vacancies" stale={stale("recruitment")}>
        <SourceNotice freshness={source("recruitment")} zone={zone} />
        {d.vacancies && (d.vacancies.open === 0
          ? <Empty>No vacancies are open right now.</Empty>
          : <dl><Stat label="Open internal vacancies" value={d.vacancies.open} /></dl>)}
      </Card>
    </div>
    <p className="text-xs text-textSecondary">Updated {when(d.generatedAt, zone)} · {zone}</p>
  </div>;
}
