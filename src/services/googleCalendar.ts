import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import type { GoogleCalendarEvent, Task } from '../types/domain';
import { supabase } from './supabase';

export const GOOGLE_CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
export const GOOGLE_PROVIDER_TOKEN_KEY = 'cadence_google_provider_token';

export function getStoredGoogleCalendarToken(): string | null {
  try {
    const val = localStorage.getItem(GOOGLE_PROVIDER_TOKEN_KEY);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

export function saveGoogleCalendarToken(token: string | null): void {
  try {
    if (token && token.trim()) {
      localStorage.setItem(GOOGLE_PROVIDER_TOKEN_KEY, token.trim());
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

  const scopeOptions = includeCalendarScope
    ? {
        scopes: GOOGLE_CALENDAR_SCOPE,
        queryParams: { access_type: 'offline', prompt: 'consent' },
      }
    : {};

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
): Promise<{ events: GoogleCalendarEvent[]; unauthorized: boolean }> {
  const url = new URL('https://www.googleapis.com/calendar/v3/calendars/primary/events');
  url.searchParams.set('timeMin', timeMinIso);
  url.searchParams.set('timeMax', timeMaxIso);
  url.searchParams.set('singleEvents', 'true');
  url.searchParams.set('orderBy', 'startTime');
  url.searchParams.set('maxResults', '60');

  const res = await fetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (res.status === 401 || res.status === 403) {
    return { events: [], unauthorized: true };
  }
  if (!res.ok) {
    throw new Error(`Google Calendar HTTP ${res.status}`);
  }

  const data = (await res.json()) as { items?: GoogleCalendarEvent[] };
  return { events: data.items ?? [], unauthorized: false };
}

export async function createGoogleCalendarEvent(
  token: string,
  task: Task
): Promise<{ ok: boolean; unauthorized: boolean; error?: string }> {
  if (!task.dueDate || !task.dueTime) {
    return { ok: false, unauthorized: false, error: 'Task needs dueDate and dueTime' };
  }

  const [y, m, d] = task.dueDate.split('-').map(Number);
  const [hh, mm] = task.dueTime.split(':').map(Number);
  const startDate = new Date(y, (m || 1) - 1, d || 1, hh || 9, mm || 0, 0, 0);
  const durationMin = Math.max(15, task.estimatedMinutes || 30);
  const endDate = new Date(startDate.getTime() + durationMin * 60_000);

  const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      summary: task.title,
      description: task.description || 'Scheduled from Cadence',
      start: { dateTime: startDate.toISOString() },
      end: { dateTime: endDate.toISOString() },
    }),
  });

  if (res.status === 401 || res.status === 403) {
    return { ok: false, unauthorized: true, error: 'Google Calendar token expired' };
  }
  if (!res.ok) {
    return { ok: false, unauthorized: false, error: `Google Calendar HTTP ${res.status}` };
  }
  return { ok: true, unauthorized: false };
}
