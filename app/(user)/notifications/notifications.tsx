"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/app/components/ui/Button";
import { errorMessage, safeTarget, useMarkAllRead, useMarkRead, useNotifications, useUnreadCount, type Notification } from "./api";

const when = (value: string) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));

export default function Notifications() {
  const [page, setPage] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const list = useNotifications(page, unreadOnly);
  const unread = useUnreadCount();
  const markAll = useMarkAllRead();
  const items = list.data?.items ?? [];
  const count = unread.data?.unread;

  function show(onlyUnread: boolean) {
    setUnreadOnly(onlyUnread);
    setPage(0);
  }

  return <div className="flex h-full min-h-0 bg-background overflow-auto">
    <div className="w-full max-w-3xl p-5 space-y-4 text-textPrimary">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Notifications</h1>
        <Button
          disabled={markAll.isPending || !count}
          // Only what this page has loaded: something newer that arrives meanwhile stays unread.
          onClick={() => markAll.mutate(page === 0 && items[0] ? items[0].createdAt : undefined)}
        >Mark all as read</Button>
      </div>
      <p role="status" aria-live="polite">{count == null ? "" : count === 0 ? "You're all caught up." : `${count} unread`}</p>
      <div role="group" aria-label="Filter" className="flex gap-3 text-sm">
        <button type="button" aria-pressed={!unreadOnly} className={!unreadOnly ? "font-semibold underline" : "underline-offset-2"} onClick={() => show(false)}>All</button>
        <button type="button" aria-pressed={unreadOnly} className={unreadOnly ? "font-semibold underline" : "underline-offset-2"} onClick={() => show(true)}>Unread</button>
      </div>
      {markAll.isError && <p role="alert">{errorMessage(markAll.error)}</p>}
      {list.isPending && <p role="status">Loading notifications…</p>}
      {list.isError && !list.data && <div role="alert" className="space-y-2">
        <p>Notifications could not be loaded. {errorMessage(list.error)}</p>
        <Button onClick={() => { void list.refetch(); }}>Try again</Button>
      </div>}
      {list.data && items.length === 0 && <p className="text-textSecondary">
        {unreadOnly ? "No unread notifications." : "No notifications yet. Approvals, reviews and updates will appear here."}
      </p>}
      {items.length > 0 && <ul className="divide-y divide-borderPrimary rounded-xl border border-borderPrimary">
        {items.map((n) => <Item key={n.id} notification={n} />)}
      </ul>}
      {list.data && (page > 0 || list.data.hasNext) && <nav aria-label="Pages" className="flex items-center gap-3">
        <Button disabled={page === 0 || list.isFetching} onClick={() => setPage((p) => Math.max(0, p - 1))}>Newer</Button>
        <span className="text-sm">Page {page + 1}</span>
        <Button disabled={!list.data.hasNext || list.isFetching} onClick={() => setPage((p) => p + 1)}>Older</Button>
      </nav>}
    </div>
  </div>;
}

function Item({ notification: n }: { notification: Notification }) {
  const router = useRouter();
  const markRead = useMarkRead();
  const target = safeTarget(n.targetPath);
  const unread = n.readAt == null;

  /** Reading is explicit: opening the item or pressing "Mark as read", never just being listed. */
  function open() {
    if (unread) markRead.mutate(n.id);
    if (target) router.push(target);
  }

  return <li className={`p-4 space-y-1 ${unread ? "bg-backgroundSecondary" : ""}`} aria-label={`${unread ? "Unread: " : ""}${n.title}`}>
    <div className="flex items-start justify-between gap-3">
      <h2 className={`text-base ${unread ? "font-semibold" : "font-medium"}`}>
        {unread && <span aria-hidden className="mr-2 inline-block h-2 w-2 rounded-full bg-blue-500 align-middle" />}
        {n.title}
      </h2>
      <time className="text-xs text-textSecondary whitespace-nowrap" dateTime={n.createdAt}>{when(n.createdAt)}</time>
    </div>
    <p className="text-sm">{n.body}</p>
    <div className="flex gap-4 text-sm">
      {target && <button type="button" className="underline" onClick={open}>Open</button>}
      {unread && <button type="button" className="underline" disabled={markRead.isPending} onClick={() => markRead.mutate(n.id)}>Mark as read</button>}
    </div>
    {markRead.isError && <p role="alert" className="text-sm">{errorMessage(markRead.error)}</p>}
  </li>;
}
