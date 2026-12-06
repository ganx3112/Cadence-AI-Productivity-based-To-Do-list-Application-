import { Capacitor, registerPlugin } from '@capacitor/core';
import type { AppIconId } from '../types/domain';

export interface AppIconVariantMeta {
  id: AppIconId;
  label: string;
  bgHex: string;
  accentHex: string;
  barHex: string;
}

export const APP_ICON_STORAGE_KEY = 'cadence_app_icon_pref';
const LEGACY_APP_ICON_STORAGE_KEY = 'cadence_app_icon';

export const APP_ICON_VARIANTS: AppIconVariantMeta[] = [
  {
    id: 'midnight_purple',
    label: 'Midnight Purple',
    bgHex: '#1e1b4b',
    accentHex: '#818cf8',
    barHex: '#f8fafc',
  },
  {
    id: 'crimson_red',
    label: 'Crimson Red',
    bgHex: '#7f1d1d',
    accentHex: '#fca5a5',
    barHex: '#ffffff',
  },
  {
    id: 'ocean_blue',
    label: 'Ocean Blue',
    bgHex: '#0c4a6e',
    accentHex: '#38bdf8',
    barHex: '#f8fafc',
  },
  {
    id: 'emerald_green',
    label: 'Emerald Green',
    bgHex: '#064e3b',
    accentHex: '#34d399',
    barHex: '#ffffff',
  },
];

interface AppIconPluginInterface {
  setIcon(options: { variant: AppIconId }): Promise<{ variant: string }>;
}

const NativeAppIcon = registerPlugin<AppIconPluginInterface>('AppIcon');

export function getAppIconMeta(id?: AppIconId | null): AppIconVariantMeta {
  return APP_ICON_VARIANTS.find((v) => v.id === id) ?? APP_ICON_VARIANTS[0];
}

export function hasStoredAppIconPreference(): boolean {
  try {
    return Boolean(
      localStorage.getItem(APP_ICON_STORAGE_KEY) ??
        localStorage.getItem(LEGACY_APP_ICON_STORAGE_KEY)
    );
  } catch {
    return false;
  }
}

export function getStoredAppIcon(): AppIconId {
  try {
    const raw =
      localStorage.getItem(APP_ICON_STORAGE_KEY) ??
      localStorage.getItem(LEGACY_APP_ICON_STORAGE_KEY);
    if (APP_ICON_VARIANTS.some((v) => v.id === raw)) {
      if (!localStorage.getItem(APP_ICON_STORAGE_KEY)) {
        localStorage.setItem(APP_ICON_STORAGE_KEY, raw as string);
      }
      return raw as AppIconId;
    }
  } catch {
    // ignore storage errors
  }
  return 'midnight_purple';
}

export function saveAppIconPreference(variant: AppIconId): void {
  try {
    localStorage.setItem(APP_ICON_STORAGE_KEY, variant);
  } catch {
    // ignore storage errors
  }
}

export async function applyAppIconVariant(variant: AppIconId): Promise<void> {
  saveAppIconPreference(variant);
  if (Capacitor.isNativePlatform()) {
    try {
      await NativeAppIcon.setIcon({ variant });
    } catch {
      // ignore if native alias update unavailable
    }
  }
}
