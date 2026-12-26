import api from "@/app/lib/axios";
import type { components } from "@/app/types/contracts/engagement";

type S = components["schemas"];
export type Event = S["Event"];
export type EventPage = S["EventPage"];
export type EventInput = S["EventInput"];
export type EventUpdate = S["EventUpdate"];
export type EventStatus = S["EventStatus"];
export type Rsvp = S["Rsvp"];
export type AttendeePage = S["AttendeePage"];
export type History = S["History"];
export type Settings = S["Settings"];

export interface EventFilters {
  /** "upcoming" lists events that have not ended; "range" lists those overlapping [from, to). */
  mode: "upcoming" | "range";
  from?: string;
  to?: string;
  status?: EventStatus;
  page: number;
}

export const eventsApi = {
  settings: async () => (await api.get<Settings>("/engagement/settings")).data,
  canManage: async () => {
    try {
      await api.get("/engagement/admin/ping");
      return true;
    } catch {
      return false;
    }
  },
  list: async (filters: EventFilters) =>
    (
      await api.get<EventPage>("/engagement/events", {
        params: {
          page: filters.page,
          limit: 12,
          status: filters.status,
          ...(filters.mode === "range" ? { from: filters.from, to: filters.to } : { upcoming: true }),
        },
      })
    ).data,
  get: async (id: string) => (await api.get<Event>(`/engagement/events/${id}`)).data,
  create: async (input: EventInput) => (await api.post<Event>("/engagement/events", input)).data,
  update: async (id: string, input: EventUpdate) => (await api.put<Event>(`/engagement/events/${id}`, input)).data,
  cancel: async (id: string, version: number, reason: string) =>
    (await api.post<Event>(`/engagement/events/${id}/cancel`, { version, reason })).data,
  attend: async (id: string) => (await api.post<Rsvp>(`/engagement/events/${id}/rsvp`)).data,
  withdraw: async (id: string) => (await api.delete<Rsvp>(`/engagement/events/${id}/rsvp`)).data,
  attendees: async (id: string, page: number) =>
    (await api.get<AttendeePage>(`/engagement/admin/events/${id}/attendees`, { params: { page, limit: 50 } })).data,
  history: async (id: string) => (await api.get<History[]>(`/engagement/admin/events/${id}/history`)).data,
};
