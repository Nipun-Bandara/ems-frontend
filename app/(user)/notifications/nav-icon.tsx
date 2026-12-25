"use client";

import { Bell } from "lucide-react";
import { useUnreadCount } from "./api";

/** Sidebar icon with the unread badge; visible when the sidebar is collapsed too. */
export default function NotificationNavIcon() {
  const unread = useUnreadCount().data?.unread ?? 0;
  const label = unread > 99 ? "99+" : String(unread);
  return <span className="relative inline-flex shrink-0">
    <Bell className="h-5 w-5 text-textPrimary" aria-hidden />
    {unread > 0 && <span
      data-testid="unread-badge"
      className="absolute -right-2 -top-2 min-w-4 rounded-full bg-red-600 px-1 text-center text-[10px] font-semibold leading-4 text-white"
    >{label}<span className="sr-only"> unread notifications</span></span>}
  </span>;
}
