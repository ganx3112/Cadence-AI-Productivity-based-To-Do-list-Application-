import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import type { GoogleCalendarEvent, Task } from '../types/domain';
import { resilientFetch } from './resilientFetch';
import { supabase } from './supabase';

export const GOOGLE_CALENDAR_SCOPE =
  'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.readonly';
export const GOOGLE_PROVIDER_TOKEN_KEY = 'cadence_google_provider_token';
export const GOOGLE_CALENDAR_EVENT_MAP_KEY = 'cadence_gcal_event_map';
const DEFAULT_PROVIDER_TOKEN_TTL_MS = 55 * 60 * 1000;

interface StoredProviderToken {
  token: string;
  expiresAt: number;
}

export interface GoogleCalendarFetchResult {
  events: GoogleCalendarEvent[];
  unauthorized: boolean;
  forbidden: boolean;
  errorMessage?: string;
}

export interface GoogleCalendarUpsertResult {
  ok: boolean;
  unauthorized: boolean;
  forbidden?: boolean;
  eventId?: string;
  error?: string;
}

export function readGoogleCalendarEventMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(GOOGLE_CALENDAR_EVENT_MAP_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string' && v.trim()) {
        out[k] = v.trim();
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function writeGoogleCalendarEventMap(map: Record<string, string>): void {
  try {
    localStorage.setItem(GOOGLE_CALENDAR_EVENT_MAP_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function clearGoogleCalendarEventMap(): void {
  try {
    localStorage.removeItem(GOOGLE_CALENDAR_EVENT_MAP_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getStoredGoogleCalendarToken(): string | null {
  try {
    const raw = localStorage.getItem(GOOGLE_PROVIDER_TOKEN_KEY);
    if (!raw || !raw.trim()) return null;
    try {
      const parsed = JSON.parse(raw) as Partial<StoredProviderToken>;
      if (parsed && typeof parsed.token === 'string' && parsed.token.trim()) {
        if (typeof parsed.expiresAt === 'number' && Date.now() >= parsed.expiresAt) {
          localStorage.removeItem(GOOGLE_PROVIDER_TOKEN_KEY);
          return null;
        }
        return parsed.token.trim();
      }
    } catch {
      // Backwards compatibility if a plain string token was stored directly
      return raw.trim();
    }
    return null;
  } catch {
    return null;
  }
}

export function saveGoogleCalendarToken(token: string | null, expiresInSeconds?: number): void {
  try {
    if (token && token.trim()) {
      const ttlMs =
        typeof expiresInSeconds === 'number' && expiresInSeconds > 60
          ? (expiresInSeconds - 60) * 1000
          : DEFAULT_PROVIDER_TOKEN_TTL_MS;
      const payload: StoredProviderToken = {
        token: token.trim(),
        expiresAt: Date.now() + ttlMs,
      };
      localStorage.setItem(GOOGLE_PROVIDER_TOKEN_KEY, JSON.stringify(payload));
    } else {
      localStorage.removeItem(GOOGLE_PROVIDER_TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export async function startGoogleOAuthFlow(
  includeCalendarScope = true
): Promise<{ error?: string }> {
  if (!supabase) {
    return {
      error:
        'Cloud authentication is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.',
    };
  }

  const scopeOptions: { scopes?: string; queryParams: Record<string, string> } = includeCalendarScope
    ? {
        scopes: GOOGLE_CALENDAR_SCOPE,
        queryParams: { access_type: 'offline', prompt: 'consent select_account' },
      }
    : {
        queryParams: { prompt: 'select_account' },
      };

  if (Capacitor.isNativePlatform()) {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: 'com.cadence.app://login-callback',
        skipBrowserRedirect: true,
        ...scopeOptions,
      },
    });
    if (error) return { error: error.message };
    if (data?.url) {
      await Browser.open({ url: data.url });
      return {};
    }
    return { error: 'Unable to start Google sign-in: missing OAuth URL.' };
  }

  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin,
      ...scopeOptions,
    },
  });
  if (error) return { error: error.message };
  return {};
}

export async function fetchGoogleCalendarEvents(
  token: string,
  timeMinIso: string,
  timeMaxIso: string
): Promise<GoogleCalendarFetchResult> {
  const url = new URL('https://www.googleapis.com/calendar/v3/calendars/primary/events');
  url.searchParams.set('timeMin', timeMinIso);
  url.searchParams.set('timeMax', timeMaxIso);
  url.searchParams.set('singleEvents', 'true');
  url.searchParams.set('orderBy', 'startTime');
  url.searchParams.set('maxResults', '60');

  const res = await resilientFetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (res.status === 401) {
    return {
      events: [],
      unauthorized: true,
      forbidden: false,
      errorMessage: 'Session expired. Please reconnect Google Calendar.',
    };
  }
  if (res.status === 403) {
    return {
      events: [],
      unauthorized: false,
      forbidden: true,
      errorMessage:
        'Google Calendar API access denied (403). Enable the Google Calendar API in Google Cloud Console and reconnect with calendar permissions.',
    };
  }
  if (!res.ok) {
    throw new Error(`Google Calendar HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    items?: Array<
      GoogleCalendarEvent & {
        extendedProperties?: { private?: { cadenceTaskId?: string } };
      }
    >;
  };

  const items = data.items ?? [];
  const map = readGoogleCalendarEventMap();
  let mapDirty = false;
  for (const item of items) {
    const taskId = item.extendedProperties?.private?.cadenceTaskId;
    if (taskId && item.id && map[taskId] !== item.id) {
      map[taskId] = item.id;
      mapDirty = true;
    }
  }
  if (mapDirty) {
    writeGoogleCalendarEventMap(map);
  }

  return { events: items, unauthorized: false, forbidden: false };
}

function buildGoogleEventPayload(task: Task): Record<string, unknown> {
  const [y, m, d] = (task.dueDate ?? '').split('-').map(Number);
  const [hh, mm] = (task.dueTime ?? '').split(':').map(Number);
  const startDate = new Date(y, (m || 1) - 1, d || 1, hh || 9, mm || 0, 0, 0);
  const durationMin = Math.max(15, task.estimatedMinutes || 30);
  const endDate = new Date(startDate.getTime() + durationMin * 60_000);

  return {
    summary: task.title,
    description: task.description || 'Scheduled from Cadence',
    start: { dateTime: startDate.toISOString() },
    end: { dateTime: endDate.toISOString() },
    extendedProperties: {
      private: {
        cadenceTaskId: task.id,
      },
    },
  };
}

function handleGoogleWriteErrorStatus(status: number): GoogleCalendarUpsertResult | null {
  if (status === 401) {
    return {
      ok: false,
      unauthorized: true,
      forbidden: false,
      error: 'Google Calendar session expired. Please reconnect.',
    };
  }
  if (status === 403) {
    return {
      ok: false,
      unauthorized: false,
      forbidden: true,
      error: 'Google Calendar API needs to be enabled in Google Cloud Console (HTTP 403).',
    };
  }
  return null;
}

/**
 * Creates or updates (PATCH) a Google Calendar event for a Cadence task without creating duplicates.
 */
export async function upsertGoogleCalendarEventForTask(
  token: string,
  task: Task
): Promise<GoogleCalendarUpsertResult> {
  if (!task.dueDate || !task.dueTime) {
    return { ok: false, unauthorized: false, error: 'Task needs dueDate and dueTime' };
  }

  const payload = buildGoogleEventPayload(task);
  const eventMap = readGoogleCalendarEventMap();
  const existingEventId = eventMap[task.id];

  if (existingEventId) {
    const patchRes = await resilientFetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(existingEventId)}`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      }
    );

    const statusErr = handleGoogleWriteErrorStatus(patchRes.status);
    if (statusErr) return statusErr;

    if (patchRes.ok) {
      return { ok: true, unauthorized: false, forbidden: false, eventId: existingEventId };
    }

    if (patchRes.status !== 404 && patchRes.status !== 410) {
      return {
        ok: false,
        unauthorized: false,
        error: `Google Calendar HTTP ${patchRes.status}`,
      };
    }

    // Event was deleted remotely — clear stale mapping and fall through to POST
    delete eventMap[task.id];
    writeGoogleCalendarEventMap(eventMap);
  }

  const postRes = await resilientFetch(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    }
  );

  const postStatusErr = handleGoogleWriteErrorStatus(postRes.status);
  if (postStatusErr) return postStatusErr;

  if (!postRes.ok) {
    return { ok: false, unauthorized: false, error: `Google Calendar HTTP ${postRes.status}` };
  }

  let createdEventId: string | undefined;
  try {
    const created = (await postRes.json()) as { id?: string };
    if (created?.id) {
      createdEventId = created.id;
      eventMap[task.id] = created.id;
      writeGoogleCalendarEventMap(eventMap);
    }
  } catch {
    // ignore JSON parse issues if server returned empty body
  }

  return { ok: true, unauthorized: false, forbidden: false, eventId: createdEventId };
}

export async function createGoogleCalendarEvent(
  token: string,
  task: Task
): Promise<GoogleCalendarUpsertResult> {
  return upsertGoogleCalendarEventForTask(token, task);
}
