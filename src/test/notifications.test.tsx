import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Capacitor } from '@capacitor/core';

const mockLocalNotifications = vi.hoisted(() => ({
  checkPermissions: vi.fn(),
  requestPermissions: vi.fn(),
  checkExactNotificationSetting: vi.fn(),
  changeExactNotificationSetting: vi.fn(),
  createChannel: vi.fn(),
  getPending: vi.fn(),
  cancel: vi.fn(),
  schedule: vi.fn(),
  addListener: vi.fn(),
}));

vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: mockLocalNotifications,
}));

vi.mock('@capacitor/app', () => ({
  App: {
    addListener: vi.fn().mockResolvedValue({ remove: vi.fn().mockResolvedValue(undefined) }),
    getLaunchUrl: vi.fn().mockResolvedValue(null),
  },
}));

vi.mock('../services/supabase', () => ({
  isSupabaseConfigured: false,
  supabase: null,
}));

import { NotificationPermissionModal } from '../components/common/NotificationPermissionModal';
import {
  CADENCE_NOTIFICATION_CHANNEL_ID,
  POMODORO_NOTIFICATION_ID,
  clampToActiveCoachWindow,
  getTaskNotificationId,
  isWithinActiveCoachWindow,
  schedulePomodoroNotification,
  syncTaskReminderNotifications,
} from '../services/notifications';
import { AppProvider } from '../store/useAppStore';
import type { Task } from '../types/domain';

describe('Native Android LocalNotifications integration', () => {
  beforeEach(() => {
    window.location.hash = '#/today';
    vi.clearAllMocks();
    mockLocalNotifications.checkPermissions.mockResolvedValue({ display: 'prompt' });
    mockLocalNotifications.requestPermissions.mockResolvedValue({ display: 'granted' });
    mockLocalNotifications.checkExactNotificationSetting.mockResolvedValue({
      exact_alarm: 'granted',
    });
    mockLocalNotifications.changeExactNotificationSetting.mockResolvedValue({
      exact_alarm: 'granted',
    });
    mockLocalNotifications.createChannel.mockResolvedValue(undefined);
    mockLocalNotifications.getPending.mockResolvedValue({ notifications: [] });
    mockLocalNotifications.cancel.mockResolvedValue(undefined);
    mockLocalNotifications.schedule.mockResolvedValue({ notifications: [] });
    mockLocalNotifications.addListener.mockResolvedValue({
      remove: vi.fn().mockResolvedValue(undefined),
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('auto-prompts Enable Notifications modal on native platform when not granted and triggers requestPermissions', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);

    render(
      <AppProvider>
        <NotificationPermissionModal />
      </AppProvider>
    );

    await waitFor(
      () => {
        expect(screen.getByRole('dialog', { name: 'Enable Notifications' })).toBeInTheDocument();
      },
      { timeout: 3000 }
    );

    fireEvent.click(screen.getByRole('button', { name: /^Enable Notifications$/i }));

    await waitFor(() => {
      expect(mockLocalNotifications.requestPermissions).toHaveBeenCalledTimes(1);
      expect(mockLocalNotifications.createChannel).toHaveBeenCalledWith(
        expect.objectContaining({
          id: CADENCE_NOTIFICATION_CHANNEL_ID,
          importance: 4,
          vibration: true,
        })
      );
    });
  });

  it('schedules task reminders and Pomodoro alerts with high-importance channel on native Android', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    mockLocalNotifications.checkPermissions.mockResolvedValue({ display: 'granted' });

    const futureDate = new Date(Date.now() + 60 * 60 * 1000);
    const yyyy = futureDate.getFullYear();
    const mm = String(futureDate.getMonth() + 1).padStart(2, '0');
    const dd = String(futureDate.getDate()).padStart(2, '0');
    const hh = String(futureDate.getHours()).padStart(2, '0');
    const min = String(futureDate.getMinutes()).padStart(2, '0');

    const task: Task = {
      id: 'task-native-1',
      title: 'Review Android build',
      description: '',
      priority: 1,
      status: 'todo',
      projectId: 'inbox',
      sectionId: null,
      tags: [],
      startDate: null,
      dueDate: `${yyyy}-${mm}-${dd}`,
      dueTime: `${hh}:${min}`,
      deadline: null,
      estimatedMinutes: 30,
      energyLevel: 'high',
      recurrence: null,
      subtasks: [],
      attachments: [],
      isPinned: false,
      isFavorite: false,
      order: 0,
      postponeCount: 0,
      reminderMinutesBefore: 15,
      completedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await syncTaskReminderNotifications([task], true);

    expect(mockLocalNotifications.schedule).toHaveBeenCalledWith(
      expect.objectContaining({
        notifications: [
          expect.objectContaining({
            id: getTaskNotificationId(task.id),
            channelId: CADENCE_NOTIFICATION_CHANNEL_ID,
            title: 'Upcoming Task: Review Android build',
          }),
        ],
      })
    );

    await schedulePomodoroNotification('work', new Date(Date.now() + 25 * 60 * 1000));
    expect(mockLocalNotifications.schedule).toHaveBeenLastCalledWith(
      expect.objectContaining({
        notifications: [
          expect.objectContaining({
            id: POMODORO_NOTIFICATION_ID,
            channelId: CADENCE_NOTIFICATION_CHANNEL_ID,
            title: 'Focus session complete!',
          }),
        ],
      })
    );
  });

  it('strictly enforces 5:00 AM to 11:00 PM active window for AI Coach notifications', () => {
    const lateNight = new Date(2026, 11, 6, 23, 30, 0);
    expect(isWithinActiveCoachWindow(lateNight)).toBe(false);
    const clampedLate = clampToActiveCoachWindow(lateNight);
    expect(clampedLate.getHours()).toBe(5);
    expect(clampedLate.getDate()).toBe(7);
    expect(isWithinActiveCoachWindow(clampedLate)).toBe(true);

    const earlyMorning = new Date(2026, 11, 6, 3, 15, 0);
    expect(isWithinActiveCoachWindow(earlyMorning)).toBe(false);
    const clampedEarly = clampToActiveCoachWindow(earlyMorning);
    expect(clampedEarly.getHours()).toBe(5);
    expect(clampedEarly.getDate()).toBe(6);
    expect(isWithinActiveCoachWindow(clampedEarly)).toBe(true);

    const afternoon = new Date(2026, 11, 6, 17, 0, 0);
    expect(isWithinActiveCoachWindow(afternoon)).toBe(true);
    expect(clampToActiveCoachWindow(afternoon).getHours()).toBe(17);
  });
});
