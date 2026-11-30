'use client';

import { BellIcon } from '@heroicons/react/24/outline';
import { formatDistanceToNow } from 'date-fns';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, useTransition } from 'react';

import { markAllNotificationsRead, markNotificationRead } from '@/app/notifications/actions';

type NotifItem = {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  read: boolean;
  createdAt: string;
};

const POLL_INTERVAL_MS = 10_000;
const FAST_POLL_MS = 3_000;

export function NotificationBell({
  notifications: initial,
  unreadCount: initialUnread,
}: {
  notifications: NotifItem[];
  unreadCount: number;
}) {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState(initial);
  const [unreadCount, setUnreadCount] = useState(initialUnread);
  const [, startTransition] = useTransition();
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const searchParams = useSearchParams();
  // Poll faster on the order confirmation page so the webhook notification
  // appears within a few seconds instead of waiting the full 10 s interval.
  const pollInterval = searchParams.get('status') === 'confirmed' ? FAST_POLL_MS : POLL_INTERVAL_MS;

  const fetchLatest = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch {
      // silently ignore network errors
    }
  }, []);

  // Poll regularly to pick up notifications created after page load.
  // Uses a faster interval on the order confirmation page so the webhook
  // notification appears within seconds of returning from the payment gateway.
  useEffect(() => {
    const id = setInterval(fetchLatest, pollInterval);
    return () => clearInterval(id);
  }, [fetchLatest, pollInterval]);

  // When router.refresh() causes the RSC to re-render with new props,
  // useState ignores the new initialUnread. Detect the change and re-fetch.
  const prevInitialUnread = useRef(initialUnread);
  useEffect(() => {
    if (initialUnread !== prevInitialUnread.current) {
      prevInitialUnread.current = initialUnread;
      fetchLatest();
    }
  }, [initialUnread, fetchLatest]);

  // Refresh immediately when the dropdown is opened
  useEffect(() => {
    if (open) fetchLatest();
  }, [open, fetchLatest]);

  useEffect(() => {
    function onPointerDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  function handleItemClick(notif: NotifItem) {
    setOpen(false);
    if (!notif.read) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n)),
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      startTransition(() => {
        markNotificationRead(notif.id);
      });
    }
    if (notif.link) router.push(notif.link);
  }

  function handleMarkAll() {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
    startTransition(() => {
      markAllNotificationsRead();
    });
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Notifications"
        className="relative flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-700"
      >
        <BellIcon className="h-5 w-5" />
        {unreadCount > 0 ? (
          <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-red-500" />
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 z-30 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-sm font-semibold text-slate-900">Notifications</p>
            {unreadCount > 0 ? (
              <button
                type="button"
                onClick={handleMarkAll}
                className="text-xs text-brand-600 hover:underline"
              >
                Mark all as read
              </button>
            ) : null}
          </div>

          {notifications.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-slate-400">No notifications yet.</p>
          ) : (
            <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
              {notifications.map((notif) => (
                <button
                  key={notif.id}
                  type="button"
                  onClick={() => handleItemClick(notif)}
                  className={`w-full px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                    notif.read ? '' : 'bg-blue-50/50'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <span
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                        notif.read ? 'bg-transparent' : 'bg-brand-500'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">{notif.title}</p>
                      {notif.body ? (
                        <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{notif.body}</p>
                      ) : null}
                      <p className="mt-1 text-xs text-slate-400">
                        {formatDistanceToNow(new Date(notif.createdAt), { addSuffix: true })}
                      </p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
