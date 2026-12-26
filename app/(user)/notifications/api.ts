import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api, { type ApiError } from "@/app/lib/axios";
import { useAuth } from "@/app/context/AuthContext";
import type { components } from "@/app/types/contracts/notification";

type S = components["schemas"];
export type Notification = S["Notification"];
export type NotificationPage = S["NotificationPage"];
export type TargetPath = S["TargetPath"];

/**
 * The only links a notification may open: the backend contract's enum, checked again here.
 * `satisfies Record<TargetPath, true>` makes typecheck fail when the contract adds or drops a
 * target, so this list cannot silently fall behind it (letters once did).
 */
const TARGET_PATHS = {
  "/leave-management": true, "/timesheets": true, "/timesheets/review": true, "/claims": true,
  "/claims/review": true, "/referrals": true, "/events": true, "/letters": true, "/letters/review": true,
} as const satisfies Record<TargetPath, true>;
const TARGETS: ReadonlySet<string> = new Set(Object.keys(TARGET_PATHS));

export function safeTarget(path: unknown): TargetPath | null {
  return typeof path === "string" && TARGETS.has(path) ? (path as TargetPath) : null;
}

/** Polling, not push, for this first version. TanStack Query pauses intervals while the tab is hidden. */
export const POLL_MS = 30_000;

export const notificationsApi = {
  list: async (page: number, unreadOnly: boolean) =>
    (await api.get<NotificationPage>("/notifications/me", { params: { page, limit: 20, unreadOnly } })).data,
  unread: async () => (await api.get<S["UnreadCount"]>("/notifications/unread-count")).data,
  markRead: async (id: string) => (await api.patch<Notification>(`/notifications/${encodeURIComponent(id)}/read`)).data,
  markAllRead: async (before?: string) =>
    (await api.post<S["ReadAll"]>("/notifications/read-all", undefined, { params: { before } })).data,
};

const root = (user?: string) => ["notifications", user] as const;

export function useUnreadCount() {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...root(user?.id), "unread"],
    queryFn: notificationsApi.unread,
    enabled: !!user, // signed out: no polling at all
    refetchInterval: POLL_MS,
    refetchIntervalInBackground: false,
    retry: 1,
  });
}

export function useNotifications(page: number, unreadOnly: boolean) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...root(user?.id), "list", { page, unreadOnly }],
    queryFn: () => notificationsApi.list(page, unreadOnly),
    enabled: !!user,
    refetchInterval: POLL_MS,
    refetchIntervalInBackground: false,
    placeholderData: keepPreviousData,
  });
}

export function useMarkRead() {
  const { user } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: notificationsApi.markRead,
    onSettled: () => client.invalidateQueries({ queryKey: root(user?.id) }),
  });
}

export function useMarkAllRead() {
  const { user } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: notificationsApi.markAllRead,
    onSettled: () => client.invalidateQueries({ queryKey: root(user?.id) }),
  });
}

export const errorMessage = (error: unknown) =>
  (error as ApiError)?.message || "The request failed. Please try again.";
