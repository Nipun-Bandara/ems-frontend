"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/app/context/AuthContext";
import { Button } from "@/app/components/ui/Button";
import { errorMessage, field } from "../vacancies/shared";
import { eventsApi, type Event, type EventFilters, type EventStatus } from "./api";
import { CancelEvent, EventEditor } from "./editor";
import { dateTimeLabel, nextDay, scheduleLabel, zonedDayStart, zonedToday, zoneLabel } from "./time";

function Capacity({ event }: { event: Event }) {
  if (event.capacity == null) return <>{event.attending} attending · no limit</>;
  return <>{event.remaining === 0 ? "Full" : `${event.remaining} of ${event.capacity} places left`} · {event.attending} attending</>;
}

function Badge({ event }: { event: Event }) {
  const label = event.status === "CANCELLED" ? "Cancelled" : event.myRsvp === "GOING" ? "You're going" : event.remaining === 0 ? "Full" : null;
  return label ? <span className="rounded-full border border-borderPrimary px-2 py-0.5 text-xs font-medium">{label}</span> : null;
}

function Attendees({ event }: { event: Event }) {
  const { user } = useAuth();
  const [page, setPage] = useState(0);
  const query = useQuery({ queryKey: ["events", user?.id, event.id, "attendees", page, event.attending], queryFn: () => eventsApi.attendees(event.id, page) });
  if (query.isPending) return <p role="status">Loading attendees…</p>;
  if (query.error) return <p role="alert">{errorMessage(query.error)}</p>;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-semibold">Attendees ({query.data.attending}), HR only</summary>
      {query.data.items.length === 0 ? <p>Nobody yet.</p> : <ul className="mt-1 list-disc pl-5">{query.data.items.map((a) => <li key={a.userId}>User {a.userId}</li>)}</ul>}
      {(query.data.hasNext || query.data.hasPrevious) && (
        <div className="mt-1 flex gap-2">
          <Button type="button" disabled={!query.data.hasPrevious} onClick={() => setPage(page - 1)}>Previous</Button>
          <Button type="button" disabled={!query.data.hasNext} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      )}
    </details>
  );
}

function Detail({ id, zone, canManage, edit }: { id: string; zone: string; canManage: boolean; edit: (event: Event) => void }) {
  const { user } = useAuth();
  const client = useQueryClient();
  const key = ["events", user?.id, "detail", id];
  const query = useQuery({ queryKey: key, queryFn: () => eventsApi.get(id) });
  const [cancelling, setCancelling] = useState(false);
  const rsvp = useMutation({
    mutationFn: (going: boolean) => (going ? eventsApi.attend(id) : eventsApi.withdraw(id)),
    // Server state is the source of truth for remaining places.
    onSettled: () => client.invalidateQueries({ queryKey: ["events"] }),
  });
  if (query.isPending) return <p role="status">Loading event…</p>;
  if (query.error) return <p role="alert">{errorMessage(query.error)}</p>;
  const event = query.data;
  const started = new Date(event.startsAt) <= new Date();
  return (
    <article className="space-y-3 text-sm">
      <h2 className="flex flex-wrap items-center gap-2 text-xl font-semibold break-words">{event.title} <Badge event={event} /></h2>
      {event.status === "CANCELLED" && (
        <p role="status" className="rounded-lg border border-red-600 p-2">
          Cancelled{event.cancelledAt ? ` on ${dateTimeLabel(event.cancelledAt, zone)}` : ""}. Reason: {event.cancellationReason}
        </p>
      )}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-textSecondary">When</dt>
        <dd><time dateTime={event.startsAt}>{scheduleLabel(event.startsAt, event.endsAt, zone)}</time><span className="block text-xs text-textSecondary">{zoneLabel(zone, new Date(event.startsAt))}</span></dd>
        <dt className="text-textSecondary">Where</dt><dd className="break-words">{event.location}</dd>
        <dt className="text-textSecondary">Organizer</dt><dd className="break-words">{event.organizer}</dd>
        <dt className="text-textSecondary">Places</dt><dd aria-live="polite"><Capacity event={event} /></dd>
      </dl>
      {event.description && <p className="whitespace-pre-wrap break-words">{event.description}</p>}
      {rsvp.error && <p role="alert" className="text-red-600">{errorMessage(rsvp.error)}</p>}
      {event.status === "PUBLISHED" && !started && (
        event.myRsvp === "GOING" ? (
          <div className="flex flex-wrap items-center gap-2">
            <span role="status">You&apos;re going.</span>
            <Button type="button" disabled={rsvp.isPending} onClick={() => rsvp.mutate(false)}>{rsvp.isPending ? "Updating…" : "Withdraw RSVP"}</Button>
          </div>
        ) : (
          <Button type="button" disabled={rsvp.isPending || !event.rsvpOpen} onClick={() => rsvp.mutate(true)}>
            {rsvp.isPending ? "Updating…" : event.rsvpOpen ? "RSVP: I'm going" : "Event is full"}
          </Button>
        )
      )}
      {event.status === "PUBLISHED" && started && <p>This event has started; RSVPs are closed.</p>}
      {canManage && (
        <div className="space-y-3 border-t border-borderPrimary pt-3">
          <Attendees event={event} />
          {event.status === "PUBLISHED" && !started && (
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={() => edit(event)}>Edit event</Button>
              {!cancelling && <Button type="button" onClick={() => setCancelling(true)}>Cancel event…</Button>}
            </div>
          )}
          {cancelling && event.status === "PUBLISHED" && <CancelEvent event={event} done={(result) => { client.setQueryData(key, result); setCancelling(false); }} />}
        </div>
      )}
    </article>
  );
}

export default function Events({ canManage: serverAnswer }: { canManage: boolean | null }) {
  const { user } = useAuth();
  const settings = useQuery({ queryKey: ["events", "settings"], queryFn: eventsApi.settings, staleTime: Infinity });
  // The page asks the service before rendering; only when that was not possible does the client ask.
  const permission = useQuery({ queryKey: ["events", user?.id, "can-manage"], queryFn: eventsApi.canManage, enabled: serverAnswer === null && !!user });
  const canManage = serverAnswer ?? permission.data === true;
  const [filters, setFilters] = useState<EventFilters>({ mode: "upcoming", page: 0 });
  const [selected, setSelected] = useState<string>();
  const [editing, setEditing] = useState<{ event?: Event } | null>(null);
  const zone = settings.data?.timezone;
  const list = useQuery({
    queryKey: ["events", user?.id, "list", filters],
    queryFn: () => eventsApi.list(filters),
    enabled: !!user && !!zone && (filters.mode === "upcoming" || (!!filters.from && !!filters.to)),
  });
  const set = (next: Partial<EventFilters>) => setFilters({ ...filters, ...next, page: 0 });
  const [range, setRange] = useState({ from: "", to: "" });
  const applyRange = () => {
    if (!zone || !range.from || !range.to || range.to < range.from) return;
    set({ mode: "range", from: zonedDayStart(range.from, zone), to: zonedDayStart(nextDay(range.to), zone) });
  };

  if (settings.error) return <p className="p-6" role="alert">{errorMessage(settings.error)}</p>;
  if (!zone) return <p className="p-6" role="status">Loading events…</p>;
  return (
    <main className="h-full overflow-y-auto p-5 text-textPrimary">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Company events</h1>
          <p className="text-sm text-textSecondary">All times in {zoneLabel(zone)}.</p>
        </div>
        {canManage && <Button type="button" onClick={() => setEditing({})}>New event</Button>}
      </div>
      <div className="mt-4 flex flex-wrap items-end gap-3 text-sm">
        <label>Show
          <select className={field} value={filters.mode} onChange={(e) => e.target.value === "upcoming" ? set({ mode: "upcoming", from: undefined, to: undefined }) : applyRange()}>
            <option value="upcoming">Upcoming</option>
            <option value="range" disabled={!range.from || !range.to}>Date range</option>
          </select>
        </label>
        <label>From<input className={field} type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} max={range.to || undefined} /></label>
        <label>To<input className={field} type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} min={range.from || undefined} /></label>
        <Button type="button" disabled={!range.from || !range.to || range.to < range.from} onClick={applyRange}>Show dates</Button>
        {filters.mode === "range" && <Button type="button" onClick={() => set({ mode: "upcoming", from: undefined, to: undefined })}>Back to upcoming</Button>}
        <label>Status
          <select className={field} value={filters.status ?? ""} onChange={(e) => set({ status: (e.target.value || undefined) as EventStatus | undefined })}>
            <option value="">All</option><option value="PUBLISHED">Scheduled</option><option value="CANCELLED">Cancelled</option>
          </select>
        </label>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          {list.isPending ? <p role="status">Loading events…</p>
            : list.error ? <p role="alert">{errorMessage(list.error)}</p>
            : list.data.items.length === 0 ? <p>{filters.mode === "upcoming" ? "No upcoming events." : `No events between ${range.from} and ${range.to}.`}</p>
            : <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">{list.data.items.map((event) => (
                <li key={event.id}>
                  <button type="button" aria-current={selected === event.id} onClick={() => { setSelected(event.id); setEditing(null); }}
                    className="h-full w-full rounded-xl border border-borderPrimary bg-backgroundSecondary p-4 text-left aria-[current=true]:border-primary">
                    <span className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold break-words">{event.title}</span><Badge event={event} /></span>
                    <span className="block text-sm"><time dateTime={event.startsAt}>{scheduleLabel(event.startsAt, event.endsAt, zone)}</time></span>
                    <span className="block text-sm text-textSecondary break-words">{event.location}</span>
                    <span className="block text-sm text-textSecondary">{event.status === "CANCELLED" ? "Cancelled" : <Capacity event={event} />}</span>
                  </button>
                </li>))}
              </ul>}
          {list.data && (list.data.hasNext || list.data.hasPrevious) && (
            <nav aria-label="Pages" className="flex items-center gap-3">
              <Button type="button" disabled={!list.data.hasPrevious} onClick={() => setFilters({ ...filters, page: filters.page - 1 })}>Previous</Button>
              <span className="text-sm">Page {filters.page + 1}</span>
              <Button type="button" disabled={!list.data.hasNext} onClick={() => setFilters({ ...filters, page: filters.page + 1 })}>Next</Button>
            </nav>
          )}
          <p className="text-xs text-textSecondary">Today is {zonedToday(zone)} in {zone}.</p>
        </div>
        <section aria-label="Event details" className="self-start rounded-xl border border-borderPrimary p-4">
          {editing && canManage
            ? <EventEditor key={editing.event?.id ?? "new"} event={editing.event} zone={zone} done={(result) => { setEditing(null); if (result) setSelected(result.id); }} />
            : selected ? <Detail key={selected} id={selected} zone={zone} canManage={canManage} edit={(event) => setEditing({ event })} />
            : <p>Select an event to see details and RSVP.</p>}
        </section>
      </div>
    </main>
  );
}
