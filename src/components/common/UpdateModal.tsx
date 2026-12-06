import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { AlertCircle, Download, Loader2, RefreshCw } from 'lucide-react';
import { Modal } from './Modal';

export const OTA_VERSION_STORAGE_KEY = 'cadence_ota_version';
export const OTA_MANIFEST_URL =
  'https://github.com/ganx3112/Cadence-AI-Productivity-based-To-Do-list-Application-/releases/latest/download/version.json';

interface RemoteVersionManifest {
  version: string;
  url: string;
}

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

export const UpdateModal: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [currentVersion, setCurrentVersion] = useState<string>('');
  const [remoteData, setRemoteData] = useState<RemoteVersionManifest | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadPercent, setDownloadPercent] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let cancelled = false;

    const checkForUpdate = async () => {
      try {
        const builtinVersion = (import.meta.env.VITE_APP_VERSION ?? '').trim();
        let activeVersion = localStorage.getItem(OTA_VERSION_STORAGE_KEY) ?? '';

        try {
          const current = await CapacitorUpdater.current();
          if (current?.bundle?.id === 'builtin' && builtinVersion) {
            activeVersion = builtinVersion;
            localStorage.setItem(OTA_VERSION_STORAGE_KEY, builtinVersion);
          } else if (!activeVersion && current?.bundle?.version && current.bundle.version !== 'builtin') {
            activeVersion = current.bundle.version;
            localStorage.setItem(OTA_VERSION_STORAGE_KEY, activeVersion);
          }
        } catch {
          // ignore if native current() lookup fails
        }

        if (!activeVersion && builtinVersion) {
          activeVersion = builtinVersion;
          localStorage.setItem(OTA_VERSION_STORAGE_KEY, builtinVersion);
        }

        const res = await fetch(OTA_MANIFEST_URL, { cache: 'no-store' });
        if (!res.ok) return;
        const json: unknown = await res.json();
        if (!isRemoteVersionManifest(json) || cancelled) return;

        if (json.version.trim() !== activeVersion.trim()) {
          setCurrentVersion(activeVersion);
          setRemoteData({ version: json.version.trim(), url: json.url.trim() });
          setOpen(true);
        }
      } catch {
        // Silently ignore offline or manifest fetch errors
      }
    };

    void checkForUpdate();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!downloading || !Capacitor.isNativePlatform()) return;
    const listenerPromise = CapacitorUpdater.addListener('updaterEvent', (event) => {
      if (event.type === 'download' && typeof event.data.percent === 'number') {
        setDownloadPercent(Math.max(0, Math.min(100, Math.round(event.data.percent))));
      }
    });
    return () => {
      void listenerPromise.then((handle) => handle.remove());
    };
  }, [downloading]);

  const handleUpdateNow = async () => {
    if (!remoteData || downloading) return;
    setDownloading(true);
    setDownloadPercent(0);
    setErrorMsg(null);

    const previousStoredVersion = localStorage.getItem(OTA_VERSION_STORAGE_KEY);
    try {
      const bundle = await CapacitorUpdater.download({
        url: remoteData.url,
        version: remoteData.version,
      });
      localStorage.setItem(OTA_VERSION_STORAGE_KEY, remoteData.version);
      await CapacitorUpdater.set(bundle);
      await CapacitorUpdater.reload();
    } catch (err) {
      if (previousStoredVersion !== null) {
        localStorage.setItem(OTA_VERSION_STORAGE_KEY, previousStoredVersion);
      } else {
        localStorage.removeItem(OTA_VERSION_STORAGE_KEY);
      }
      setErrorMsg(err instanceof Error ? err.message : 'Failed to download and apply update.');
      setDownloading(false);
      setDownloadPercent(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!downloading) setOpen(false);
      }}
      title="New Update Available"
      subtitle="A newer version of Cadence is ready to install."
      maxWidth="max-w-md"
    >
      <div className="space-y-4 text-xs">
        <div className="flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <RefreshCw className={`h-4 w-4 ${downloading ? 'animate-spin' : ''}`} />
          </div>
          <div className="space-y-1">
            <div className="font-semibold text-[var(--text-primary)]">
              Version {remoteData?.version}
            </div>
            <p className="text-[var(--text-muted)]">
              {currentVersion
                ? `Installed version: ${currentVersion}. `
                : ''}
              Update now to get the latest improvements and fixes without reinstalling the APK.
            </p>
          </div>
        </div>

        {downloading && (
          <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-3">
            <div className="flex items-center justify-between font-medium text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" />
                Downloading update bundle...
              </span>
              {downloadPercent !== null && <span>{downloadPercent}%</span>}
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-all"
                style={{ width: `${downloadPercent ?? 25}%` }}
              />
            </div>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-red-600 dark:text-red-300"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={downloading}
            onClick={() => setOpen(false)}
            className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] disabled:opacity-45"
          >
            Later
          </button>
          <button
            type="button"
            disabled={downloading || !remoteData}
            onClick={() => void handleUpdateNow()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-55"
          >
            {downloading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            {downloading ? 'Updating...' : 'Update Now'}
          </button>
        </div>
      </div>
    </Modal>
  );
};
