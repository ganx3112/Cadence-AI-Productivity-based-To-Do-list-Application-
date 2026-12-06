import { Capacitor } from '@capacitor/core';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import type { Task, UserProfile, UserRole } from '../types/domain';

export const CADENCE_NOTIFICATION_CHANNEL_ID = 'cadence_reminders';
export const POMODORO_NOTIFICATION_ID = 900001;
export const COACH_NOTIFICATION_ID_START = 950000;
export const COACH_NOTIFICATION_ID_END = 950020;
const MAX_SCHEDULED_TASK_REMINDERS = 50;
const REMINDER_HORIZON_MS = 30 * 24 * 60 * 60 * 1000;

let channelReadyPromise: Promise<void> | null = null;

export function getTaskNotificationId(taskId: string): number {
  let hash = 0;
  for (let i = 0; i < taskId.length; i += 1) {
    hash = (hash * 31 + taskId.charCodeAt(i)) | 0;
  }
  return 1_000_000 + (Math.abs(hash) % 2_000_000_000);
}

export async function ensureNativeNotificationChannel(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  if (!channelReadyPromise) {
    channelReadyPromise = LocalNotifications.createChannel({
      id: CADENCE_NOTIFICATION_CHANNEL_ID,
      name: 'Task & Focus Reminders',
      description: 'High-priority reminders for scheduled tasks and Pomodoro timers',
      importance: 4, // NotificationManager.IMPORTANCE_HIGH (sound, vibration, heads-up)
      visibility: 1, // NotificationCompat.VISIBILITY_PUBLIC (lock screen)
      vibration: true,
      lights: true,
      lightColor: '#4f46e5',
    }).catch(() => {
      channelReadyPromise = null;
    });
  }
  await channelReadyPromise;
}

export async function getNativeNotificationPermissionState(): Promise<'granted' | 'denied' | 'prompt'> {
  if (!Capacitor.isNativePlatform()) return 'granted';
  try {
    const status = await LocalNotifications.checkPermissions();
    if (status.display === 'granted') return 'granted';
    if (status.display === 'denied') return 'denied';
    return 'prompt';
  } catch {
    return 'prompt';
  }
}

export async function requestNativeNotificationPermission(): Promise<'granted' | 'denied'> {
  if (!Capacitor.isNativePlatform()) return 'granted';
  try {
    const res = await LocalNotifications.requestPermissions();
    if (res.display === 'granted') {
      await ensureNativeNotificationChannel();
      return 'granted';
    }
    return 'denied';
  } catch {
    return 'denied';
  }
}

export async function checkNativeExactAlarmPermission(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return true;
  try {
    const status = await LocalNotifications.checkExactNotificationSetting();
    return status.exact_alarm === 'granted';
  } catch {
    return false;
  }
}

export async function openNativeExactAlarmSettings(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.changeExactNotificationSetting();
  } catch {
    // ignore unsupported platform
  }
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (Capacitor.isNativePlatform()) {
    const res = await requestNativeNotificationPermission();
    return res;
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  return Notification.requestPermission();
}

export async function triggerBrowserNotification(title: string, body: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await getNativeNotificationPermissionState();
      if (perm !== 'granted') return;
      await ensureNativeNotificationChannel();
      await LocalNotifications.schedule({
        notifications: [
          {
            id: Math.floor(Date.now() % 800_000) + 1000,
            title,
            body,
            channelId: CADENCE_NOTIFICATION_CHANNEL_ID,
            schedule: { at: new Date(Date.now() + 250), allowWhileIdle: true },
            foreground: true,
            autoCancel: true,
            isExactNotification: false,
          },
        ],
      });
    } catch {
      // ignore native notification errors
    }
    return;
  }

  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, {
          body,
          icon: '/favicon.svg',
          badge: '/favicon.svg',
        });
        return;
      }
    }
    new Notification(title, { body, icon: '/favicon.svg' });
  } catch {
    // ignore browser notification failures in restricted contexts
  }
}

export async function schedulePomodoroNotification(
  mode: 'work' | 'short_break' | 'long_break',
  fireAt: Date
): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  if (fireAt.getTime() <= Date.now()) return;

  try {
    const perm = await getNativeNotificationPermissionState();
    if (perm !== 'granted') return;

    await ensureNativeNotificationChannel();
    await LocalNotifications.cancel({ notifications: [{ id: POMODORO_NOTIFICATION_ID }] }).catch(() => {});
    const exactGranted = await checkNativeExactAlarmPermission();

    await LocalNotifications.schedule({
      notifications: [
        {
          id: POMODORO_NOTIFICATION_ID,
          title: mode === 'work' ? 'Focus session complete!' : 'Break finished!',
          body:
            mode === 'work'
              ? 'Time for a well-earned break.'
              : 'Ready for your next focus sprint?',
          channelId: CADENCE_NOTIFICATION_CHANNEL_ID,
          schedule: { at: fireAt, allowWhileIdle: true },
          foreground: true,
          autoCancel: true,
          isExactNotification: exactGranted,
        },
      ],
    });
  } catch {
    // ignore scheduling errors
  }
}

export async function cancelPomodoroNotification(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.cancel({ notifications: [{ id: POMODORO_NOTIFICATION_ID }] });
  } catch {
    // ignore cancel errors
  }
}

function parseTaskReminderDate(task: Task): Date | null {
  if (task.status === 'done' || !task.dueDate || !task.dueTime) return null;
  const [y, m, d] = task.dueDate.split('-').map(Number);
  const [hh, mm] = task.dueTime.split(':').map(Number);
  if (!y || !m || !d || Number.isNaN(hh) || Number.isNaN(mm)) return null;
  const due = new Date(y, m - 1, d, hh, mm, 0, 0);
  const offsetMin = task.reminderMinutesBefore ?? 15;
  return new Date(due.getTime() - offsetMin * 60_000);
}

export async function syncTaskReminderNotifications(
  tasks: Task[],
  enabled: boolean
): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  try {
    const pending = await LocalNotifications.getPending().catch(() => ({ notifications: [] }));
    const existingTaskPending = pending.notifications.filter(
      (n) =>
        n.id !== POMODORO_NOTIFICATION_ID &&
        (n.id < COACH_NOTIFICATION_ID_START || n.id > COACH_NOTIFICATION_ID_END)
    );

    if (!enabled) {
      if (existingTaskPending.length > 0) {
        await LocalNotifications.cancel({
          notifications: existingTaskPending.map((n) => ({ id: n.id })),
        });
      }
      return;
    }

    const perm = await getNativeNotificationPermissionState();
    if (perm !== 'granted') return;

    await ensureNativeNotificationChannel();
    const exactGranted = await checkNativeExactAlarmPermission();
    const nowMs = Date.now();
    const maxMs = nowMs + REMINDER_HORIZON_MS;

    const upcoming = tasks
      .map((task) => ({ task, fireAt: parseTaskReminderDate(task) }))
      .filter(
        (entry): entry is { task: Task; fireAt: Date } =>
          entry.fireAt !== null &&
          entry.fireAt.getTime() > nowMs + 1000 &&
          entry.fireAt.getTime() <= maxMs
      )
      .sort((a, b) => a.fireAt.getTime() - b.fireAt.getTime())
      .slice(0, MAX_SCHEDULED_TASK_REMINDERS);

    const activeIds = new Set(upcoming.map((u) => getTaskNotificationId(u.task.id)));
    const stale = existingTaskPending.filter((n) => !activeIds.has(n.id));
    if (stale.length > 0) {
      await LocalNotifications.cancel({
        notifications: stale.map((n) => ({ id: n.id })),
      });
    }

    if (upcoming.length === 0) return;

    const notifications: LocalNotificationSchema[] = upcoming.map(({ task, fireAt }) => {
      const offset = task.reminderMinutesBefore ?? 15;
      return {
        id: getTaskNotificationId(task.id),
        title: `Upcoming Task: ${task.title}`,
        body:
          offset === 0
            ? `Scheduled right now (${task.dueTime})`
            : `Scheduled at ${task.dueTime} (${offset}m reminder)`,
        channelId: CADENCE_NOTIFICATION_CHANNEL_ID,
        schedule: { at: fireAt, allowWhileIdle: true },
        foreground: true,
        autoCancel: true,
        isExactNotification: exactGranted,
        extra: { taskId: task.id },
      };
    });

    await LocalNotifications.schedule({ notifications });
  } catch {
    // ignore native scheduling errors
  }
}

export function isWithinActiveCoachWindow(date: Date): boolean {
  const hour = date.getHours();
  return hour >= 5 && hour < 23;
}

export function clampToActiveCoachWindow(date: Date): Date {
  const next = new Date(date.getTime());
  const hour = next.getHours();
  if (hour >= 23) {
    next.setDate(next.getDate() + 1);
    next.setHours(5, 0, 0, 0);
  } else if (hour < 5) {
    next.setHours(5, 0, 0, 0);
  }
  return next;
}

export function buildRoutineCoachMessage(role: UserRole | null, taskTitle: string): string {
  if (role === 'school_student') {
    return `You're free right now — great time to finish ${taskTitle}!`;
  }
  if (role === 'college_student') {
    return `You're in your free slot — knock out ${taskTitle} now to stay stress-free!`;
  }
  return `You have a free window now — wrap up ${taskTitle} to stay ahead.`;
}

function nextOccurrenceForHHmm(hhmm: string, nowMs: number): Date | null {
  const [hh, mm] = hhmm.split(':').map(Number);
  if (Number.isNaN(hh) || Number.isNaN(mm)) return null;
  const candidate = new Date(nowMs);
  candidate.setHours(hh, mm, 0, 0);
  if (candidate.getTime() <= nowMs + 5000) {
    candidate.setDate(candidate.getDate() + 1);
  }
  return clampToActiveCoachWindow(candidate);
}

export async function syncRoutineCoachNotifications(
  profile: UserProfile,
  tasks: Task[],
  enabled: boolean
): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  try {
    const pending = await LocalNotifications.getPending().catch(() => ({ notifications: [] }));
    const existingCoach = pending.notifications.filter(
      (n) => n.id >= COACH_NOTIFICATION_ID_START && n.id <= COACH_NOTIFICATION_ID_END
    );

    if (existingCoach.length > 0) {
      await LocalNotifications.cancel({
        notifications: existingCoach.map((n) => ({ id: n.id })),
      });
    }

    if (!enabled || !profile.onboardingCompleted) return;

    const openTasks = tasks
      .filter((t) => t.status !== 'done')
      .sort((a, b) => a.priority - b.priority);
    if (openTasks.length === 0) return;

    const perm = await getNativeNotificationPermissionState();
    if (perm !== 'granted') return;

    await ensureNativeNotificationChannel();
    const exactGranted = await checkNativeExactAlarmPermission();
    const nowMs = Date.now();

    const slotTimes = [profile.routine.freeStart];
    if (profile.routine.studyStart && (profile.role === 'school_student' || profile.role === 'college_student')) {
      slotTimes.push(profile.routine.studyStart);
    }

    const scheduled: LocalNotificationSchema[] = [];
    slotTimes.forEach((timeStr, idx) => {
      const fireAt = nextOccurrenceForHHmm(timeStr, nowMs);
      if (!fireAt || !isWithinActiveCoachWindow(fireAt)) return;
      const targetTask = openTasks[idx % openTasks.length];
      scheduled.push({
        id: COACH_NOTIFICATION_ID_START + idx,
        title: 'Cadence AI Coach',
        body: buildRoutineCoachMessage(profile.role, targetTask.title),
        channelId: CADENCE_NOTIFICATION_CHANNEL_ID,
        schedule: { at: fireAt, allowWhileIdle: true },
        foreground: true,
        autoCancel: true,
        isExactNotification: exactGranted,
        extra: { taskId: targetTask.id },
      });
    });

    if (scheduled.length > 0) {
      await LocalNotifications.schedule({ notifications: scheduled });
    }
  } catch {
    // ignore coach notification scheduling errors
  }
}

export function playGentleChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18); // A5
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {
    // ignore audio autoplay restrictions
  }
}
