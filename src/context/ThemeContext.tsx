import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getDefaultPreferences } from '../data/seedData';
import type { UserPreferences } from '../types/domain';

export type ThemePreferences = Pick<
  UserPreferences,
  | 'themeMode'
  | 'colorTheme'
  | 'customAccent'
  | 'backgroundStyle'
  | 'density'
  | 'fontSize'
  | 'reducedMotion'
>;

export const THEME_STORAGE_KEY = 'cadence_theme_pref';
const LEGACY_THEME_STORAGE_KEY = 'cadence_theme_preferences';

export function hasStoredThemePreference(): boolean {
  try {
    return Boolean(
      localStorage.getItem(THEME_STORAGE_KEY) ??
        localStorage.getItem(LEGACY_THEME_STORAGE_KEY)
    );
  } catch {
    return false;
  }
}

export function extractThemePreferences(
  prefs: Partial<UserPreferences> | null | undefined
): ThemePreferences {
  const defaults = getDefaultPreferences();
  return {
    themeMode: prefs?.themeMode ?? defaults.themeMode,
    colorTheme: prefs?.colorTheme ?? defaults.colorTheme,
    customAccent: prefs?.customAccent ?? defaults.customAccent,
    backgroundStyle: prefs?.backgroundStyle ?? defaults.backgroundStyle,
    density: prefs?.density ?? defaults.density,
    fontSize: prefs?.fontSize ?? defaults.fontSize,
    reducedMotion: prefs?.reducedMotion ?? defaults.reducedMotion,
  };
}

export function readStoredThemePreferences(): ThemePreferences {
  const defaults = extractThemePreferences(getDefaultPreferences());
  try {
    const raw =
      localStorage.getItem(THEME_STORAGE_KEY) ??
      localStorage.getItem(LEGACY_THEME_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<ThemePreferences>;
    const normalized = extractThemePreferences(parsed);
    if (!localStorage.getItem(THEME_STORAGE_KEY)) {
      localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(normalized));
    }
    return normalized;
  } catch {
    return defaults;
  }
}

export function writeStoredThemePreferences(theme: ThemePreferences): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(theme));
  } catch {
    // ignore storage errors
  }
}

function computeIsDark(mode: ThemePreferences['themeMode']): boolean {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  return Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches);
}

export function applyThemeToDocument(theme: ThemePreferences): boolean {
  const root = document.documentElement;
  const isDark = computeIsDark(theme.themeMode);
  root.classList.toggle('dark', isDark);
  root.setAttribute('data-color-theme', theme.colorTheme);
  root.setAttribute('data-density', theme.density);
  root.setAttribute('data-font-size', theme.fontSize);
  root.classList.toggle('reduced-motion', theme.reducedMotion);

  if (theme.colorTheme === 'custom' && theme.customAccent) {
    root.style.setProperty('--accent', theme.customAccent);
    root.style.setProperty('--accent-hover', theme.customAccent);
    root.style.setProperty('--accent-soft', `${theme.customAccent}22`);
  } else {
    root.style.removeProperty('--accent');
    root.style.removeProperty('--accent-hover');
    root.style.removeProperty('--accent-soft');
  }
  return isDark;
}

interface ThemeContextValue {
  theme: ThemePreferences;
  isDark: boolean;
  setThemePreferences: (patch: Partial<ThemePreferences>) => void;
  syncThemeFromPreferences: (prefs: UserPreferences) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setTheme] = useState<ThemePreferences>(() => {
    const initial = readStoredThemePreferences();
    if (typeof document !== 'undefined') {
      applyThemeToDocument(initial);
    }
    return initial;
  });
  const [isDark, setIsDark] = useState<boolean>(() => computeIsDark(theme.themeMode));

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    const apply = () => {
      setIsDark(applyThemeToDocument(theme));
    };
    apply();
    media?.addEventListener?.('change', apply);
    return () => media?.removeEventListener?.('change', apply);
  }, [theme]);

  const setThemePreferences = useCallback((patch: Partial<ThemePreferences>) => {
    setTheme((prev) => {
      const next = extractThemePreferences({ ...prev, ...patch });
      writeStoredThemePreferences(next);
      return next;
    });
  }, []);

  const syncThemeFromPreferences = useCallback((prefs: UserPreferences) => {
    const next = extractThemePreferences(prefs);
    writeStoredThemePreferences(next);
    setTheme((prev) => {
      if (
        prev.themeMode === next.themeMode &&
        prev.colorTheme === next.colorTheme &&
        prev.customAccent === next.customAccent &&
        prev.backgroundStyle === next.backgroundStyle &&
        prev.density === next.density &&
        prev.fontSize === next.fontSize &&
        prev.reducedMotion === next.reducedMotion
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      isDark,
      setThemePreferences,
      syncThemeFromPreferences,
    }),
    [isDark, setThemePreferences, syncThemeFromPreferences, theme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useThemeOptional(): ThemeContextValue | null {
  return useContext(ThemeContext);
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}
