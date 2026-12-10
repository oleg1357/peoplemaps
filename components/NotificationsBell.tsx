"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchNotifications, markNotificationsRead } from "@/lib/api-client";
import type { NotificationEntry } from "@/lib/types";
import { IconBell } from "./icons";
import { cn } from "@/lib/utils";

// "Just now" / "12 min ago" / "3 h ago" / "6 d ago" / "12 Aug".
function formatAgo(iso: string): string {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return "";
  const secs = Math.max(0, Math.round((Date.now() - then) / 1000));
  if (secs < 60) return "Just now";
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} d ago`;
  return new Date(then).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });
}

// The signed-in contributor's notifications: content that went through
// moderation and replies to their reviews. Rendered by Nav only when signed in.
// On phones it expands inside the burger dropdown; on wider screens it opens as
// a panel under the bell.
export function NotificationsBell() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationEntry[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const refresh = useCallback(async () => {
    const res = await fetchNotifications();
    setItems(res.notifications);
    setUnread(res.unread);
    setLoading(false);
  }, []);

  // Load on mount, then again whenever the user comes back to the tab, so the
  // badge is fresh without polling.
  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const onFocus = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  // Refetch when the panel opens: it is the moment the list is read.
  useEffect(() => {
    if (open) void refresh();
  }, [open, refresh]);

  // Close after any navigation.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Close on an outside click and on Escape (handing focus back to the bell).
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const markOne = (id?: string) => {
    if (!id) return;
    const item = items.find((n) => n._id === id);
    if (!item || item.read) return;
    setItems((list) => list.map((n) => (n._id === id ? { ...n, read: true } : n)));
    setUnread((count) => Math.max(0, count - 1));
    void markNotificationsRead([id]);
  };

  const markAll = () => {
    if (unread === 0) return;
    setItems((list) => list.map((n) => ({ ...n, read: true })));
    setUnread(0);
    void markNotificationsRead();
  };

  return (
    <div ref={rootRef} className="relative flex max-[1000px]:flex-col">
      <button
        type="button"
        ref={buttonRef}
        className={cn(
          "relative inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-transparent text-ink/80 transition-colors hover:bg-green/12 hover:text-ink max-[1000px]:h-11 max-[1000px]:w-11",
          open && "border-border bg-green/12 text-green-text"
        )}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        aria-controls="notifications-panel"
        onClick={() => setOpen((o) => !o)}
      >
        <IconBell size={19} />
        {unread > 0 && (
          <span className="absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] leading-none font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          id="notifications-panel"
          className="absolute top-[calc(100%+10px)] right-0 z-10 w-[320px] overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface shadow-(--shadow-lg) max-[1000px]:static max-[1000px]:mt-1 max-[1000px]:w-full max-[1000px]:shadow-none"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2.5">
            <span className="text-[12px] font-semibold tracking-[0.06em] text-muted-foreground uppercase">
              Notifications
            </span>
            {unread > 0 && (
              <button
                type="button"
                className="cursor-pointer rounded-full px-2 py-1 text-[12px] font-medium text-green-text transition-colors hover:bg-green/12"
                onClick={markAll}
              >
                Mark all read
              </button>
            )}
          </div>

          <ul className="max-h-[min(60vh,380px)] overflow-y-auto p-1.5 max-[1000px]:max-h-[50vh]">
            {items.length === 0 ? (
              <li className="px-2 py-6 text-center text-[13px] text-muted-foreground">
                {loading ? "Loading…" : "You're all caught up."}
              </li>
            ) : (
              items.map((n) => (
                <li key={n._id ?? `${n.kind}-${n.createdAt}`}>
                  <Link
                    href={n.href ?? "/map"}
                    className={cn(
                      "flex items-start gap-2 rounded-[var(--radius-sm)] px-2 py-2 transition-colors hover:bg-green/10",
                      !n.read && "bg-green/6"
                    )}
                    onClick={() => {
                      markOne(n._id);
                      setOpen(false);
                    }}
                    prefetch={false}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full",
                        n.read ? "bg-transparent" : "bg-green-dark"
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          "block text-[13px] leading-snug",
                          n.read ? "text-muted-foreground" : "font-medium text-ink"
                        )}
                      >
                        {n.message}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-muted-foreground">
                        {formatAgo(n.createdAt)}
                      </span>
                    </span>
                  </Link>
                </li>
              ))
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
