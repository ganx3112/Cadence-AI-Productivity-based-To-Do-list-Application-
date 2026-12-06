import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthPage } from '../components/auth/AuthPage';
import { THEME_STORAGE_KEY, ThemeProvider } from '../context/ThemeContext';
import {
  fetchGoogleCalendarEvents,
  getStoredGoogleCalendarToken,
  GOOGLE_PROVIDER_TOKEN_KEY,
  saveGoogleCalendarToken,
} from '../services/googleCalendar';
import { AppProvider } from '../store/useAppStore';

describe('Google Calendar token persistence, 401/403 distinction, and AuthPage theme sync', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = '';
    document.documentElement.removeAttribute('data-color-theme');
    vi.restoreAllMocks();
  });

  it('persists provider_token with expiry timestamp and rejects expired tokens', () => {
    saveGoogleCalendarToken('test-google-token', 3600);
    const raw = localStorage.getItem(GOOGLE_PROVIDER_TOKEN_KEY);
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw!) as { token: string; expiresAt: number };
    expect(parsed.token).toBe('test-google-token');
    expect(parsed.expiresAt).toBeGreaterThan(Date.now());
    expect(getStoredGoogleCalendarToken()).toBe('test-google-token');

    localStorage.setItem(
      GOOGLE_PROVIDER_TOKEN_KEY,
      JSON.stringify({ token: 'expired-token', expiresAt: Date.now() - 1000 })
    );
    expect(getStoredGoogleCalendarToken()).toBeNull();
    expect(localStorage.getItem(GOOGLE_PROVIDER_TOKEN_KEY)).toBeNull();
  });

  it('distinguishes HTTP 401 session expiration from HTTP 403 disabled Google Calendar API', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 403 }));

    const res401 = await fetchGoogleCalendarEvents(
      'tok',
      '2026-01-01T00:00:00Z',
      '2026-01-02T00:00:00Z'
    );
    expect(res401.unauthorized).toBe(true);
    expect(res401.forbidden).toBe(false);
    expect(res401.errorMessage).toMatch(/expired/i);

    const res403 = await fetchGoogleCalendarEvents(
      'tok',
      '2026-01-01T00:00:00Z',
      '2026-01-02T00:00:00Z'
    );
    expect(res403.unauthorized).toBe(false);
    expect(res403.forbidden).toBe(true);
    expect(res403.errorMessage).toMatch(/Google Cloud Console/i);

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('applies saved light/accent/background theme immediately on Login page via ThemeProvider', async () => {
    localStorage.setItem(
      THEME_STORAGE_KEY,
      JSON.stringify({
        themeMode: 'dark',
        colorTheme: 'sage',
        customAccent: '#0f766e',
        backgroundStyle: 'dots',
        density: 'comfortable',
        fontSize: 'md',
        reducedMotion: false,
      })
    );

    const { container } = render(
      <ThemeProvider>
        <AppProvider>
          <AuthPage />
        </AppProvider>
      </ThemeProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Welcome back/i })).toBeInTheDocument();
    });

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.getAttribute('data-color-theme')).toBe('sage');
    expect(container.querySelector('.bg-pattern-dots')).not.toBeNull();
  });
});
