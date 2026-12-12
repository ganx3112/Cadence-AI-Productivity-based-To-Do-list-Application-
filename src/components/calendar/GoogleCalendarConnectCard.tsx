import React, { useEffect, useState } from 'react';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { CalendarCheck2, CalendarSync, Loader2, RefreshCw, Unlink } from 'lucide-react';
import { startGoogleOAuthFlow } from '../../services/googleCalendar';
import { useAppStore } from '../../store/useAppStore';

interface GoogleCalendarConnectCardProps {
  compact?: boolean;
}

export const GoogleCalendarConnectCard: React.FC<GoogleCalendarConnectCardProps> = ({
  compact = false,
}) => {
  const {
    snapshot,
    googleCalendarToken,
    googleCalendarUnauthorized,
    googleCalendarForbidden,
    googleCalendarError,
    googleEvents,
    updatePreferences,
    refreshGoogleCalendar,
    disconnectGoogleCalendar,
    pushToast,
  } = useAppStore();

  const [connecting, setConnecting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const isConnected =
    Boolean(googleCalendarToken) && !googleCalendarUnauthorized && !googleCalendarForbidden;

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listenerPromise = Browser.addListener('browserFinished', () => {
      setConnecting(false);
    });
    return () => {
      void listenerPromise.then((handle) => handle.remove());
    };
  }, []);

  const handleConnect = async () => {
    setConnecting(true);
    try {
      const res = await startGoogleOAuthFlow(true);
      if (res.error) {
        pushToast(res.error);
        setConnecting(false);
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to connect Google Calendar');
      setConnecting(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshGoogleCalendar();
      pushToast('Refreshed Google Calendar events');
    } finally {
      setRefreshing(false);
    }
  };

  if (compact && isConnected) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-sm">
        <div className="flex items-center gap-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
          <span className="font-semibold text-[var(--text-primary)]">Google Calendar connected</span>
          <span className="text-xs text-[var(--text-muted)]">
            ({googleEvents.length} upcoming event{googleEvents.length === 1 ? '' : 's'})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={snapshot.preferences.googleCalendarSyncEnabled}
              onChange={(e) =>
                void updatePreferences({ googleCalendarSyncEnabled: e.target.checked })
              }
              className="h-3.5 w-3.5 accent-[var(--accent)]"
            />
            <span>Sync tasks to calendar</span>
          </label>
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>
    );
  }

  if (compact && (googleCalendarUnauthorized || googleCalendarForbidden)) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-sm">
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-[var(--text-primary)]">
            {googleCalendarForbidden
              ? 'Google Calendar API Needs Setup'
              : 'Reconnect Google Calendar'}
          </div>
          <p className="truncate text-xs text-[var(--text-muted)]">
            {googleCalendarError ||
              (googleCalendarForbidden
                ? 'Enable Google Calendar API in Google Cloud Console and reconnect.'
                : 'Your Google Calendar session expired. Reconnect to resume syncing.')}
          </p>
        </div>
        <button
          type="button"
          disabled={connecting}
          onClick={() => void handleConnect()}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-55"
        >
          {connecting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <CalendarSync className="h-3.5 w-3.5" />
          )}
          Reconnect Google Calendar
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[var(--text-primary)]">
            {googleCalendarForbidden
              ? 'Google Calendar API Needs Setup'
              : googleCalendarUnauthorized
              ? 'Reconnect Google Calendar'
              : isConnected
              ? 'Google Calendar Connected'
              : 'Connect Google Calendar'}
          </h3>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {googleCalendarForbidden
              ? googleCalendarError ||
                'Google Calendar returned HTTP 403. Please enable the Google Calendar API in Google Cloud Console and grant calendar access.'
              : googleCalendarUnauthorized
              ? googleCalendarError ||
                'Your Google Calendar session expired. Reconnect with one tap to resume syncing.'
              : 'Keep your schedule unified across Google Calendar and Cadence.'}
          </p>
        </div>

        {isConnected ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={disconnectGoogleCalendar}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-300"
            >
              <Unlink className="h-3.5 w-3.5" />
              Disconnect
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={connecting}
            onClick={() => void handleConnect()}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-55"
          >
            {connecting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CalendarSync className="h-4 w-4" />
            )}
            {googleCalendarUnauthorized ? 'Reconnect Google Calendar' : 'Connect Google Calendar'}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45 p-3.5">
          <CalendarCheck2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent)]" />
          <div>
            <div className="text-sm font-semibold text-[var(--text-primary)]">See events in Cadence</div>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              View your upcoming Google Calendar meetings right alongside tasks and time blocks.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45 p-3.5">
          <CalendarSync className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
          <div className="flex-1">
            <div className="text-sm font-semibold text-[var(--text-primary)]">Sync tasks to calendar</div>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Automatically push scheduled Cadence tasks (with date &amp; time) to Google Calendar.
            </p>
            {isConnected && (
              <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={snapshot.preferences.googleCalendarSyncEnabled}
                  onChange={(e) =>
                    void updatePreferences({ googleCalendarSyncEnabled: e.target.checked })
                  }
                  className="h-4 w-4 accent-[var(--accent)]"
                />
                <span>Enable auto-sync</span>
              </label>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
