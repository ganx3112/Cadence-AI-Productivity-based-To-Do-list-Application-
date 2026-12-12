import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';

export const OTA_VERSION_STORAGE_KEY = 'cadence_ota_version';
export const DEFAULT_APP_VERSION = '1.0.0';
export const OTA_BUNDLE_URL =
  'https://ganx3112.github.io/Cadence-AI-Productivity-based-To-Do-list-Application-/dist.zip';
export const OTA_MANIFEST_URL =
  'https://ganx3112.github.io/Cadence-AI-Productivity-based-To-Do-list-Application-/version.json';

export function normalizeOtaBundleUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (
    !trimmed ||
    trimmed.includes('/releases/') ||
    trimmed.includes('raw.githubusercontent.com')
  ) {
    return OTA_BUNDLE_URL;
  }
  return trimmed;
}

export function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'string' && err.trim()) return err.trim();
  if (
    typeof err === 'object' &&
    err !== null &&
    'message' in err &&
    typeof (err as { message?: unknown }).message === 'string'
  ) {
    const msg = (err as { message: string }).message.trim();
    if (msg) return msg;
  }
  if (typeof err === 'object' && err !== null) {
    try {
      const json = JSON.stringify(err);
      if (json && json !== '{}') return json;
    } catch {
      // ignore serialization error
    }
  }
  return fallback;
}

export const OTA_UPDATE_EVENT = 'cadence:ota-update-available';

export interface RemoteVersionManifest {
  version: string;
  url: string;
}

export type OtaCheckResult =
  | {
      status: 'update-available';
      currentVersion: string;
      remoteVersion: string;
      url: string;
    }
  | {
      status: 'up-to-date';
      currentVersion: string;
      remoteVersion: string;
    }
  | {
      status: 'error';
      currentVersion: string;
      errorMessage: string;
    };

function isRemoteVersionManifest(value: unknown): value is RemoteVersionManifest {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  return (
    typeof obj.version === 'string' &&
    obj.version.trim().length > 0 &&
    typeof obj.url === 'string' &&
    obj.url.trim().length > 0
  );
}

export function normalizeVersion(version: string): string {
  return version.trim().replace(/^v/i, '');
}

export function isNewerVersion(remote: string, current: string): boolean {
  const normRemote = normalizeVersion(remote);
  const normCurrent = normalizeVersion(current);
  if (!normRemote) return false;
  if (!normCurrent) return true;
  if (normRemote === normCurrent) return false;

  const remoteParts = normRemote.split('.').map((p) => Number(p));
  const currentParts = normCurrent.split('.').map((p) => Number(p));
  const allNumeric =
    remoteParts.every((n) => Number.isFinite(n)) &&
    currentParts.every((n) => Number.isFinite(n));

  if (allNumeric) {
    const len = Math.max(remoteParts.length, currentParts.length);
    for (let i = 0; i < len; i += 1) {
      const r = remoteParts[i] ?? 0;
      const c = currentParts[i] ?? 0;
      if (r > c) return true;
      if (r < c) return false;
    }
    return false;
  }

  return normRemote !== normCurrent;
}

export async function getCurrentInstalledVersion(): Promise<string> {
  const envVersion = (import.meta.env.VITE_APP_VERSION ?? '').trim();
  let storedVersion = '';
  try {
    storedVersion = (localStorage.getItem(OTA_VERSION_STORAGE_KEY) ?? '').trim();
  } catch {
    storedVersion = '';
  }

  if (Capacitor.isNativePlatform()) {
    try {
      const current = await CapacitorUpdater.current();
      const bundleId = current?.bundle?.id;
      const bundleVersion = current?.bundle?.version?.trim() ?? '';

      if (bundleId === 'builtin') {
        if (envVersion) {
          try {
            localStorage.setItem(OTA_VERSION_STORAGE_KEY, envVersion);
          } catch {
            // ignore storage errors
          }
          return envVersion;
        }
        return storedVersion || DEFAULT_APP_VERSION;
      }

      if (bundleVersion && bundleVersion !== 'builtin') {
        try {
          localStorage.setItem(OTA_VERSION_STORAGE_KEY, bundleVersion);
        } catch {
          // ignore storage errors
        }
        return bundleVersion;
      }
    } catch {
      // Fallback to localStorage / env constant if CapacitorUpdater.current() fails
    }
  }

  if (storedVersion) return storedVersion;
  if (envVersion) {
    try {
      localStorage.setItem(OTA_VERSION_STORAGE_KEY, envVersion);
    } catch {
      // ignore storage errors
    }
    return envVersion;
  }
  return DEFAULT_APP_VERSION;
}

export async function checkForOtaUpdate(): Promise<OtaCheckResult> {
  const currentVersion = await getCurrentInstalledVersion();

  try {
    const manifestUrl = `${OTA_MANIFEST_URL}?t=${Date.now()}`;
    const res = await CapacitorHttp.get({
      url: manifestUrl,
      headers: {
        Accept: 'application/json',
        'Cache-Control': 'no-cache',
      },
    });

    if (res.status < 200 || res.status >= 300) {
      return {
        status: 'error',
        currentVersion,
        errorMessage: `Update server returned HTTP ${res.status}.`,
      };
    }

    const parsed: unknown =
      typeof res.data === 'string' ? JSON.parse(res.data) : res.data;

    if (!isRemoteVersionManifest(parsed)) {
      return {
        status: 'error',
        currentVersion,
        errorMessage: 'Invalid version.json manifest received from server.',
      };
    }

    const remoteVersion = normalizeVersion(parsed.version);
    const url = normalizeOtaBundleUrl(parsed.url);

    if (isNewerVersion(remoteVersion, currentVersion)) {
      return {
        status: 'update-available',
        currentVersion: normalizeVersion(currentVersion),
        remoteVersion,
        url,
      };
    }

    return {
      status: 'up-to-date',
      currentVersion: normalizeVersion(currentVersion),
      remoteVersion,
    };
  } catch (err) {
    return {
      status: 'error',
      currentVersion: normalizeVersion(currentVersion),
      errorMessage: extractErrorMessage(err, 'Unable to reach update server.'),
    };
  }
}

export function dispatchOtaUpdateAvailable(detail: {
  currentVersion: string;
  remoteVersion: string;
  url: string;
}): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OTA_UPDATE_EVENT, { detail }));
}
