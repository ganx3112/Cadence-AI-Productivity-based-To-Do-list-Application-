import React, { useEffect, useState } from 'react';
import type { PluginListenerHandle } from '@capacitor/core';
import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { AlertCircle, Download, Loader2, RefreshCw } from 'lucide-react';
import {
  checkForOtaUpdate,
  extractErrorMessage,
  normalizeOtaBundleUrl,
  OTA_MANIFEST_URL,
  OTA_UPDATE_EVENT,
  OTA_VERSION_STORAGE_KEY,
  type RemoteVersionManifest,
} from '../../services/otaUpdater';
import { Modal } from './Modal';

export { OTA_MANIFEST_URL, OTA_VERSION_STORAGE_KEY };

function formatFullErrorDetails(
  err: unknown,
  downloadFailedDetail: unknown
): string {
  const errObj =
    err && typeof err === 'object' ? (err as Record<string, unknown>) : null;
  const message =
    typeof errObj?.message === 'string' && errObj.message.trim()
      ? errObj.message.trim()
      : extractErrorMessage(err, 'Failed to download and apply update.');
  const code =
    errObj?.code !== undefined && errObj.code !== null && String(errObj.code).trim()
      ? String(errObj.code).trim()
      : 'none';

  let serializedErr = '';
  try {
    serializedErr = JSON.stringify(err);
  } catch {
    serializedErr = String(err);
  }
  if ((!serializedErr || serializedErr === '{}') && err instanceof Error) {
    try {
      serializedErr = JSON.stringify(err, Object.getOwnPropertyNames(err));
    } catch {
      serializedErr = `${err.name}: ${err.message}`;
    }
  }

  let failedDetailStr = '';
  if (downloadFailedDetail !== null && downloadFailedDetail !== undefined) {
    const failedVersion =
      typeof (downloadFailedDetail as { version?: unknown })?.version === 'string'
        ? (downloadFailedDetail as { version: string }).version
        : '';
    const versionPart = failedVersion ? ` (failedVersion: ${failedVersion})` : '';
    try {
      failedDetailStr = ` | downloadFailed${versionPart}: ${JSON.stringify(downloadFailedDetail)}`;
    } catch {
      failedDetailStr = ` | downloadFailed${versionPart}: ${String(downloadFailedDetail)}`;
    }
  }

  return `${message} | code: ${code} | raw: ${serializedErr}${failedDetailStr}`;
}

export const UpdateModal: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [currentVersion, setCurrentVersion] = useState<string>('');
  const [remoteData, setRemoteData] = useState<RemoteVersionManifest | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadPercent, setDownloadPercent] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const onManualUpdate = (evt: Event) => {
      const custom = evt as CustomEvent<{
        currentVersion: string;
        remoteVersion: string;
        url: string;
      }>;
      if (!custom.detail?.remoteVersion || !custom.detail?.url) return;
      setCurrentVersion(custom.detail.currentVersion);
      setRemoteData({
        version: custom.detail.remoteVersion,
        url: custom.detail.url,
      });
      setErrorMsg(null);
      setOpen(true);
    };

    window.addEventListener(OTA_UPDATE_EVENT, onManualUpdate);
    return () => {
      window.removeEventListener(OTA_UPDATE_EVENT, onManualUpdate);
    };
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let cancelled = false;

    const runCheck = async () => {
      const result = await checkForOtaUpdate();
      if (cancelled) return;
      if (result.status === 'update-available') {
        setCurrentVersion(result.currentVersion);
        setRemoteData({ version: result.remoteVersion, url: result.url });
        setErrorMsg(null);
        setOpen(true);
      }
    };

    const timer = window.setTimeout(() => {
      void runCheck();
    }, 2000);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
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
    const baseDownloadUrl = normalizeOtaBundleUrl(remoteData.url);
    const cacheSep = baseDownloadUrl.includes('?') ? '&' : '?';
    const downloadUrl = `${baseDownloadUrl}${cacheSep}v=${encodeURIComponent(remoteData.version)}`;

    let capturedDownloadFailed: unknown = null;
    const listenerHandles: PluginListenerHandle[] = [];

    if (Capacitor.isNativePlatform()) {
      // Clear any stale/failed non-active bundle matching the target version before re-downloading
      try {
        const [currentRes, listRes] = await Promise.all([
          CapacitorUpdater.current().catch(() => null),
          CapacitorUpdater.list().catch(() => ({ bundles: [] })),
        ]);
        const activeId = currentRes?.bundle?.id ?? '';
        for (const b of listRes?.bundles ?? []) {
          if (
            b.version === remoteData.version &&
            b.id &&
            b.id !== 'builtin' &&
            b.id !== activeId
          ) {
            await CapacitorUpdater.delete({ id: b.id }).catch(() => {});
          }
        }
      } catch {
        // Ignore cleanup errors and attempt download anyway
      }

      try {
        const directHandle = await (
          CapacitorUpdater.addListener as unknown as (
            eventName: string,
            cb: (event: unknown) => void
          ) => Promise<PluginListenerHandle>
        )('downloadFailed', (eventData) => {
          capturedDownloadFailed = eventData;
        });
        if (directHandle) listenerHandles.push(directHandle);
      } catch {
        // Ignore if plugin runtime only supports updaterEvent
      }

      try {
        const updaterHandle = await CapacitorUpdater.addListener('updaterEvent', (event) => {
          if (event.type === 'downloadFailed') {
            capturedDownloadFailed = event.data;
          }
        });
        if (updaterHandle) listenerHandles.push(updaterHandle);
      } catch {
        // Ignore if unavailable
      }
    }

    try {
      const bundle = await CapacitorUpdater.download({
        url: downloadUrl,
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
      const fullError = formatFullErrorDetails(err, capturedDownloadFailed);
      setErrorMsg(`${fullError} (${downloadUrl})`);
      setDownloading(false);
      setDownloadPercent(null);
    } finally {
      for (const handle of listenerHandles) {
        try {
          await handle.remove();
        } catch {
          // ignore cleanup errors
        }
      }
    }
  };

  const modalTitle = remoteData
    ? `Update Available (v${remoteData.version})`
    : 'Update Available';

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!downloading) setOpen(false);
      }}
      title={modalTitle}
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
              Version v{remoteData?.version}
            </div>
            <p className="text-[var(--text-muted)]">
              {currentVersion ? `Installed version: v${currentVersion}. ` : ''}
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
            <span className="break-all whitespace-pre-wrap">{errorMsg}</span>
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
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:opacity-55"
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
