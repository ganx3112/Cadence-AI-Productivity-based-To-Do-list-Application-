import React, { useRef } from 'react';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { useBackButtonDismiss, useOutsideDismiss } from '../../hooks/useOutsideDismiss';
import { useAppStore } from '../../store/useAppStore';

interface NotificationsPopoverProps {
  open: boolean;
  onClose: () => void;
}

export const NotificationsPopover: React.FC<NotificationsPopoverProps> = ({ open, onClose }) => {
  const {
    snapshot,
    markAllNotificationsRead,
    deleteNotification,
    setSelectedTaskId,
  } = useAppStore();

  const popoverRef = useRef<HTMLDivElement>(null);
  useBackButtonDismiss(open, onClose);
  useOutsideDismiss(popoverRef, open, onClose);

  if (!open) return null;

  return (
    <>
      <div
        aria-hidden="true"
        data-testid="notifications-backdrop"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        className="fixed inset-0 z-[35] bg-transparent"
      />
      <div
        ref={popoverRef}
        className="fixed right-4 top-14 z-40 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-[var(--shadow-float)]"
        role="region"
        aria-label="Notifications and reminders center"
      >
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <Bell className="h-3.5 w-3.5 text-[var(--accent)]" />
          Reminders & Nudges
        </div>
        {snapshot.notifications.length > 0 && (
          <button
            type="button"
            onClick={() => void markAllNotificationsRead()}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Mark all read
          </button>
        )}
      </div>

      <div className="max-h-80 divide-y divide-[var(--border-subtle)] overflow-y-auto">
        {snapshot.notifications.length === 0 ? (
          <p className="p-6 text-center text-xs text-[var(--text-muted)]">
            No notifications right now.
          </p>
        ) : (
          snapshot.notifications.map((n) => (
            <div
              key={n.id}
              className={`flex items-start justify-between gap-2 p-3 text-xs ${
                !n.read ? 'bg-[var(--accent-soft)]/35' : ''
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  if (n.taskId) setSelectedTaskId(n.taskId);
                  onClose();
                }}
                className="flex-1 text-left"
              >
                <div className="font-semibold text-[var(--text-primary)]">{n.title}</div>
                <div className="mt-0.5 text-[var(--text-secondary)]">{n.message}</div>
              </button>
              <button
                type="button"
                onClick={() => void deleteNotification(n.id)}
                aria-label="Delete notification"
                className="rounded p-1 text-[var(--text-muted)] hover:text-red-500"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))
        )}
      </div>
      </div>
    </>
  );
};
