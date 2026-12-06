import React, { useEffect, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { AlertCircle, Bell, Clock, Loader2, ShieldAlert, Timer } from 'lucide-react';
import {
  checkNativeExactAlarmPermission,
  ensureNativeNotificationChannel,
  getNativeNotificationPermissionState,
  openNativeExactAlarmSettings,
  requestNativeNotificationPermission,
} from '../../services/notifications';
import { useAppStore } from '../../store/useAppStore';
import { Modal } from './Modal';

export const NotificationPermissionModal: React.FC = () => {
  const {
    snapshot,
    notificationPromptOpen,
    setNotificationPromptOpen,
    updatePreferences,
    pushToast,
  } = useAppStore();

  const [busy, setBusy] = useState(false);
  const [deniedState, setDeniedState] = useState(false);
  const [exactAlarmMissing, setExactAlarmMissing] = useState(false);
  const grantedHandledRef = useRef(false);

  useEffect(() => {
    if (!notificationPromptOpen) {
      grantedHandledRef.current = false;
      return;
    }
    if (!Capacitor.isNativePlatform()) return;

    let cancelled = false;
    const refreshStatus = async () => {
      const state = await getNativeNotificationPermissionState();
      const exact = await checkNativeExactAlarmPermission();
      if (cancelled) return;

      setExactAlarmMissing(!exact);
      if (state === 'granted') {
        await ensureNativeNotificationChannel();
        if (!grantedHandledRef.current) {
          grantedHandledRef.current = true;
          const alreadyEnabled = snapshot.preferences.notificationsEnabled;
          if (!alreadyEnabled) {
            await updatePreferences({ notificationsEnabled: true });
            pushToast('Notifications enabled');
          }
          setNotificationPromptOpen(false);
        }
      } else {
        setDeniedState(state === 'denied');
      }
    };

    void refreshStatus();

    const listenerPromise = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        void refreshStatus();
      }
    });

    return () => {
      cancelled = true;
      void listenerPromise.then((handle) => handle.remove());
    };
  }, [
    notificationPromptOpen,
    pushToast,
    setNotificationPromptOpen,
    snapshot.preferences.notificationsEnabled,
    updatePreferences,
  ]);

  const handleEnable = async () => {
    setBusy(true);
    try {
      const result = await requestNativeNotificationPermission();
      if (result === 'granted') {
        if (!grantedHandledRef.current) {
          grantedHandledRef.current = true;
          if (!snapshot.preferences.notificationsEnabled) {
            await updatePreferences({ notificationsEnabled: true });
            pushToast('Notifications enabled');
          }
        }
        setNotificationPromptOpen(false);
        setDeniedState(false);
      } else {
        setDeniedState(true);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={notificationPromptOpen}
      onClose={() => setNotificationPromptOpen(false)}
      title="Enable Notifications"
      subtitle="Stay ahead of deadlines and focus sprints, even when your screen is locked."
      maxWidth="max-w-md"
    >
      <div className="space-y-4 text-xs">
        <div className="space-y-2.5">
          <div className="flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45 p-3">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
            <div>
              <div className="font-semibold text-[var(--text-primary)]">Scheduled Task Reminders</div>
              <p className="mt-0.5 text-[var(--text-muted)]">
                Receive timely system alerts before tasks are due, even while the app is closed.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45 p-3">
            <Timer className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
            <div>
              <div className="font-semibold text-[var(--text-primary)]">Pomodoro Focus Alerts</div>
              <p className="mt-0.5 text-[var(--text-muted)]">
                High-priority sound and vibration alerts when focus sessions or breaks finish.
              </p>
            </div>
          </div>
        </div>

        {deniedState && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-amber-700 dark:text-amber-300"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="space-y-1">
              <p className="font-semibold">Permission previously denied</p>
              <p className="text-[11px] leading-relaxed">
                Android has blocked notifications for Cadence. Open your device{' '}
                <strong>Settings → Apps → Cadence → Notifications</strong>, turn on{' '}
                <strong>Allow notifications</strong>, and return here.
              </p>
            </div>
          </div>
        )}

        {exactAlarmMissing && !deniedState && (
          <div className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-3 text-[var(--text-secondary)]">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
            <div className="flex-1 space-y-1.5">
              <p className="text-[11px]">
                For exact-to-the-minute Pomodoro &amp; task alarms on Android 12+, allow{' '}
                <strong>Alarms &amp; reminders</strong> in Android Settings.
              </p>
              <button
                type="button"
                onClick={() => void openNativeExactAlarmSettings()}
                className="font-semibold text-[var(--accent)] hover:underline"
              >
                Open Alarms &amp; Reminders Settings
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={busy}
            onClick={() => setNotificationPromptOpen(false)}
            className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
          >
            Not Now
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleEnable()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-55"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Bell className="h-3.5 w-3.5" />}
            {deniedState ? 'Retry Permission' : 'Enable Notifications'}
          </button>
        </div>
      </div>
    </Modal>
  );
};
