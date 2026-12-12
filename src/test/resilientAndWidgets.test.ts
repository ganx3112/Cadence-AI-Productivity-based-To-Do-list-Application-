import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Capacitor } from '@capacitor/core';

const mockHttpRequest = vi.hoisted(() => vi.fn());

vi.mock('@capacitor/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@capacitor/core')>();
  return {
    ...actual,
    CapacitorHttp: {
      ...actual.CapacitorHttp,
      request: mockHttpRequest,
    },
  };
});

import { createEmptyWorkspace } from '../data/seedData';
import {
  GOOGLE_CALENDAR_EVENT_MAP_KEY,
  readGoogleCalendarEventMap,
  upsertGoogleCalendarEventForTask,
  writeGoogleCalendarEventMap,
} from '../services/googleCalendar';
import { resilientFetch } from '../services/resilientFetch';
import { serializeWidgetState, type WidgetTaskPayload } from '../services/widgetBridge';
import type { Task } from '../types/domain';
import { addDays, toLocalDateKey } from '../utils/dates';

function makeTask(overrides: Partial<Task> = {}): Task {
  const nowIso = new Date().toISOString();
  return {
    id: 'task-1',
    title: 'Sample Task',
    description: '',
    priority: 2,
    status: 'todo',
    projectId: 'inbox',
    sectionId: null,
    tags: [],
    startDate: null,
    dueDate: toLocalDateKey(),
    dueTime: '09:00',
    deadline: null,
    estimatedMinutes: 30,
    energyLevel: 'medium',
    recurrence: null,
    subtasks: [],
    attachments: [],
    isPinned: false,
    isFavorite: false,
    order: 0,
    postponeCount: 0,
    reminderMinutesBefore: null,
    completedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
    ...overrides,
  };
}

describe('resilientFetch, widgetBridge, and Google Calendar duplicate prevention', () => {
  beforeEach(() => {
    localStorage.clear();
    mockHttpRequest.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('resilientFetch', () => {
    it('passes through normal web window.fetch requests without calling CapacitorHttp', async () => {
      vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);
      const fetchSpy = vi
        .spyOn(window, 'fetch')
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        );

      const res = await resilientFetch('https://api.example.com/health', { method: 'GET' });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true });
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(mockHttpRequest).not.toHaveBeenCalled();
    });

    it('rethrows web TypeError when not running on a native platform', async () => {
      vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);
      vi.spyOn(window, 'fetch').mockRejectedValueOnce(new TypeError('Failed to fetch'));

      await expect(resilientFetch('https://api.example.com/fail')).rejects.toThrow(TypeError);
      expect(mockHttpRequest).not.toHaveBeenCalled();
    });

    it('falls back to CapacitorHttp.request on native TypeError with plain string headers and converts JSON, text, and 204 responses', async () => {
      vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
      vi.spyOn(window, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));

      // 1. JSON body & Headers object
      mockHttpRequest.mockResolvedValueOnce({
        status: 201,
        headers: { 'content-type': 'application/json', 'x-request-id': 'req-42' },
        data: { id: 'created-1', saved: true },
        url: 'https://api.example.com/tasks',
      });

      const jsonRes = await resilientFetch('https://api.example.com/tasks', {
        method: 'POST',
        headers: new Headers({
          Authorization: 'Bearer token-123',
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({ title: 'Native task' }),
      });

      expect(mockHttpRequest).toHaveBeenNthCalledWith(1, {
        url: 'https://api.example.com/tasks',
        method: 'POST',
        headers: {
          authorization: 'Bearer token-123',
          'content-type': 'application/json',
        },
        data: { title: 'Native task' },
      });
      expect(jsonRes.status).toBe(201);
      expect(jsonRes.headers.get('x-request-id')).toBe('req-42');
      expect(await jsonRes.json()).toEqual({ id: 'created-1', saved: true });

      // 2. Plain text response & tuple array headers
      mockHttpRequest.mockResolvedValueOnce({
        status: 200,
        headers: { 'content-type': 'text/plain' },
        data: 'pong',
        url: 'https://api.example.com/ping',
      });

      const textRes = await resilientFetch('https://api.example.com/ping', {
        method: 'POST',
        headers: [['X-Client', 'cadence-android']],
        body: 'ping',
      });

      expect(mockHttpRequest).toHaveBeenNthCalledWith(2, {
        url: 'https://api.example.com/ping',
        method: 'POST',
        headers: {
          'X-Client': 'cadence-android',
          'Content-Type': 'text/plain;charset=UTF-8',
        },
        data: 'ping',
      });
      expect(textRes.status).toBe(200);
      expect(await textRes.text()).toBe('pong');

      // 3. 204 No Content empty body
      mockHttpRequest.mockResolvedValueOnce({
        status: 204,
        headers: {},
        data: '',
        url: 'https://api.example.com/tasks/1',
      });

      const emptyRes = await resilientFetch('https://api.example.com/tasks/1', {
        method: 'DELETE',
      });
      expect(emptyRes.status).toBe(204);
      expect(await emptyRes.text()).toBe('');
    });

    it('throws a diagnostic error containing the target hostname when both window.fetch and CapacitorHttp fail', async () => {
      vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
      vi.spyOn(window, 'fetch').mockRejectedValueOnce(new TypeError('Failed to fetch'));
      mockHttpRequest.mockRejectedValueOnce(new Error('Unable to resolve host'));

      await expect(
        resilientFetch('https://demo.supabase.co/rest/v1/tasks')
      ).rejects.toThrow(/demo\.supabase\.co.*Unable to resolve host.*Failed to fetch/);
    });
  });

  describe('widgetBridge serializeWidgetState', () => {
    it('serializes today tasks, completed count, daily goal, weekly done, streak score, and theme accent hex', () => {
      const todayKey = toLocalDateKey();
      const yesterdayKey = addDays(todayKey, -1);
      const twoDaysAgoKey = addDays(todayKey, -2);
      const tenDaysAgoKey = addDays(todayKey, -10);
      const tomorrowKey = addDays(todayKey, 1);

      const localAtNoonIso = (dateKey: string): string => {
        const [y, m, d] = dateKey.split('-').map(Number);
        return new Date(y, m - 1, d, 12, 0, 0, 0).toISOString();
      };

      const snapshot = createEmptyWorkspace();
      snapshot.preferences.dailyTaskGoal = 4;
      snapshot.preferences.colorTheme = 'sage';
      snapshot.projects = [
        {
          id: 'proj-work',
          name: 'Work',
          color: '#10b981',
          icon: 'briefcase',
          parentId: null,
          isFolder: false,
          isFavorite: false,
          viewMode: 'list',
          order: 0,
          createdAt: localAtNoonIso(todayKey),
        },
      ];

      snapshot.habits = [
        {
          id: 'habit-1',
          name: 'Read',
          description: '',
          frequency: 'daily',
          targetPerWeek: 7,
          color: '#10b981',
          icon: 'book',
          completions: {
            [yesterdayKey]: true,
          },
          createdAt: localAtNoonIso(tenDaysAgoKey),
        },
      ];

      snapshot.tasks = [
        makeTask({
          id: 'done-today-1',
          title: 'Done today 1',
          status: 'done',
          dueDate: todayKey,
          completedAt: localAtNoonIso(todayKey),
        }),
        makeTask({
          id: 'done-today-2',
          title: 'Done today 2',
          status: 'done',
          dueDate: todayKey,
          completedAt: localAtNoonIso(todayKey),
        }),
        makeTask({
          id: 'done-2d-ago',
          title: 'Done two days ago',
          status: 'done',
          dueDate: twoDaysAgoKey,
          completedAt: localAtNoonIso(twoDaysAgoKey),
        }),
        makeTask({
          id: 'done-10d-ago',
          title: 'Done ten days ago',
          status: 'done',
          dueDate: tenDaysAgoKey,
          completedAt: localAtNoonIso(tenDaysAgoKey),
        }),
        makeTask({
          id: 'open-overdue',
          title: 'Overdue task',
          status: 'todo',
          dueDate: yesterdayKey,
          dueTime: '08:30',
          priority: 2,
          projectId: 'proj-work',
          order: 1,
        }),
        makeTask({
          id: 'open-today',
          title: 'Today task',
          status: 'in_progress',
          dueDate: todayKey,
          dueTime: '14:00',
          priority: 1,
          projectId: 'inbox',
          order: 0,
        }),
        makeTask({
          id: 'open-tomorrow',
          title: 'Tomorrow task',
          status: 'todo',
          dueDate: tomorrowKey,
          dueTime: '10:00',
          priority: 3,
          projectId: 'proj-work',
          order: 2,
        }),
      ];

      const payload = serializeWidgetState(snapshot);

      expect(payload.completedToday).toBe(2);
      expect(payload.totalToday).toBe(4);
      expect(payload.dailyGoal).toBe(4);
      expect(payload.weeklyDone).toBe(3);
      expect(payload.weeklyGoal).toBe(28);
      expect(payload.streakScore).toBe(3);
      expect(payload.accentColor).toBe('#10b981');

      const serializedTasks = JSON.parse(payload.tasksJson) as WidgetTaskPayload[];
      expect(serializedTasks).toHaveLength(3);
      expect(serializedTasks.map((t) => t.id)).toEqual([
        'open-overdue',
        'open-today',
        'open-tomorrow',
      ]);
      expect(serializedTasks[0].projectName).toBe('Work');
      expect(serializedTasks[1].projectName).toBe('Inbox');
    });

    it('uses customAccent hex when colorTheme is set to custom', () => {
      const snapshot = createEmptyWorkspace();
      snapshot.preferences.colorTheme = 'custom';
      snapshot.preferences.customAccent = '#0f766e';

      const payload = serializeWidgetState(snapshot);
      expect(payload.accentColor).toBe('#0f766e');
    });
  });

  describe('Google Calendar duplicate prevention & isolation (upsertGoogleCalendarEventForTask)', () => {
    it('stores created googleEventId in cadence_gcal_event_map and uses PATCH on subsequent updates', async () => {
      vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);
      const fetchSpy = vi
        .spyOn(window, 'fetch')
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ id: 'gcal-ev-101' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ id: 'gcal-ev-101' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        );

      const task = makeTask({
        id: 'task-sync-1',
        title: 'DBMS Lab Review',
        dueDate: '2026-04-10',
        dueTime: '10:00',
      });

      const created = await upsertGoogleCalendarEventForTask('gcal-token', task);
      expect(created).toEqual({
        ok: true,
        unauthorized: false,
        forbidden: false,
        eventId: 'gcal-ev-101',
      });
      expect(fetchSpy).toHaveBeenNthCalledWith(
        1,
        'https://www.googleapis.com/calendar/v3/calendars/primary/events',
        expect.objectContaining({ method: 'POST' })
      );
      expect(JSON.parse(localStorage.getItem(GOOGLE_CALENDAR_EVENT_MAP_KEY) || '{}')).toEqual({
        'task-sync-1': 'gcal-ev-101',
      });

      const updated = await upsertGoogleCalendarEventForTask('gcal-token', {
        ...task,
        title: 'DBMS Lab Review (Updated)',
      });
      expect(updated).toEqual({
        ok: true,
        unauthorized: false,
        forbidden: false,
        eventId: 'gcal-ev-101',
      });
      expect(fetchSpy).toHaveBeenNthCalledWith(
        2,
        'https://www.googleapis.com/calendar/v3/calendars/primary/events/gcal-ev-101',
        expect.objectContaining({ method: 'PATCH' })
      );
      expect(fetchSpy).toHaveBeenCalledTimes(2);
    });

    it('falls back to POST if PATCH returns 404 or 410 and keeps other task mappings isolated', async () => {
      vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);
      writeGoogleCalendarEventMap({
        'task-a': 'stale-404-id',
        'task-b': 'stale-410-id',
        'task-c': 'untouched-id',
      });

      const fetchSpy = vi
        .spyOn(window, 'fetch')
        // task-a: PATCH 404 -> POST 200
        .mockResolvedValueOnce(new Response(null, { status: 404 }))
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ id: 'fresh-a-id' }), { status: 200 })
        )
        // task-b: PATCH 410 -> POST 200
        .mockResolvedValueOnce(new Response(null, { status: 410 }))
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ id: 'fresh-b-id' }), { status: 200 })
        );

      const resA = await upsertGoogleCalendarEventForTask(
        'gcal-token',
        makeTask({ id: 'task-a', dueDate: '2026-04-11', dueTime: '09:00' })
      );
      expect(resA.ok).toBe(true);
      expect(resA.eventId).toBe('fresh-a-id');

      const resB = await upsertGoogleCalendarEventForTask(
        'gcal-token',
        makeTask({ id: 'task-b', dueDate: '2026-04-12', dueTime: '11:00' })
      );
      expect(resB.ok).toBe(true);
      expect(resB.eventId).toBe('fresh-b-id');

      expect(fetchSpy).toHaveBeenNthCalledWith(
        1,
        'https://www.googleapis.com/calendar/v3/calendars/primary/events/stale-404-id',
        expect.objectContaining({ method: 'PATCH' })
      );
      expect(fetchSpy).toHaveBeenNthCalledWith(
        2,
        'https://www.googleapis.com/calendar/v3/calendars/primary/events',
        expect.objectContaining({ method: 'POST' })
      );
      expect(fetchSpy).toHaveBeenNthCalledWith(
        3,
        'https://www.googleapis.com/calendar/v3/calendars/primary/events/stale-410-id',
        expect.objectContaining({ method: 'PATCH' })
      );
      expect(fetchSpy).toHaveBeenNthCalledWith(
        4,
        'https://www.googleapis.com/calendar/v3/calendars/primary/events',
        expect.objectContaining({ method: 'POST' })
      );

      expect(readGoogleCalendarEventMap()).toEqual({
        'task-a': 'fresh-a-id',
        'task-b': 'fresh-b-id',
        'task-c': 'untouched-id',
      });
    });

    it('rejects tasks missing dueDate or dueTime without calling Google Calendar API', async () => {
      const fetchSpy = vi.spyOn(window, 'fetch');
      const res = await upsertGoogleCalendarEventForTask(
        'gcal-token',
        makeTask({ id: 'task-no-time', dueTime: null })
      );
      expect(res.ok).toBe(false);
      expect(res.error).toMatch(/dueDate and dueTime/i);
      expect(fetchSpy).not.toHaveBeenCalled();
    });
  });
});
