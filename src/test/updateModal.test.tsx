import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Capacitor } from '@capacitor/core';

const mockHttpGet = vi.hoisted(() => vi.fn());

const mockUpdater = vi.hoisted(() => ({
  notifyAppReady: vi.fn(),
  current: vi.fn(),
  list: vi.fn(),
  delete: vi.fn(),
  download: vi.fn(),
  set: vi.fn(),
  reload: vi.fn(),
  addListener: vi.fn(),
}));

vi.mock('@capacitor/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@capacitor/core')>();
  return {
    ...actual,
    CapacitorHttp: {
      ...actual.CapacitorHttp,
      get: mockHttpGet,
    },
  };
});

vi.mock('@capgo/capacitor-updater', () => ({
  CapacitorUpdater: mockUpdater,
}));

import {
  OTA_MANIFEST_URL,
  OTA_VERSION_STORAGE_KEY,
  UpdateModal,
} from '../components/common/UpdateModal';
import { SettingsView } from '../components/settings/SettingsView';
import {
  OTA_BUNDLE_URL,
  isNewerVersion,
} from '../services/otaUpdater';
import { AppProvider } from '../store/useAppStore';

describe('UpdateModal OTA flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockHttpGet.mockReset();
    mockUpdater.notifyAppReady.mockResolvedValue({});
    mockUpdater.current.mockResolvedValue({ bundle: { id: 'builtin', version: 'builtin' } });
    mockUpdater.list.mockResolvedValue({ bundles: [] });
    mockUpdater.delete.mockResolvedValue(undefined);
    mockUpdater.download.mockResolvedValue({ id: 'bundle-2', version: '1.0.2' });
    mockUpdater.set.mockResolvedValue(undefined);
    mockUpdater.reload.mockResolvedValue(undefined);
    mockUpdater.addListener.mockResolvedValue({
      remove: vi.fn().mockResolvedValue(undefined),
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('compares semantic version strings accurately', () => {
    expect(isNewerVersion('1.0.2', '1.0.1')).toBe(true);
    expect(isNewerVersion('1.0.10', '1.0.2')).toBe(true);
    expect(isNewerVersion('v1.0.3', '1.0.2')).toBe(true);
    expect(isNewerVersion('1.0.2', '1.0.2')).toBe(false);
    expect(isNewerVersion('1.0.1', '1.0.2')).toBe(false);
  });

  it('uses CapacitorHttp.get with cache-buster and triggers download, set, and reload when newer version exists', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    localStorage.setItem(OTA_VERSION_STORAGE_KEY, '1.0.1');

    mockHttpGet.mockResolvedValueOnce({
      status: 200,
      headers: {},
      url: OTA_MANIFEST_URL,
      data: {
        version: '1.0.2',
        url: OTA_BUNDLE_URL,
      },
    });
    mockUpdater.list.mockResolvedValueOnce({
      bundles: [
        { id: 'builtin', version: 'builtin', downloaded: '', checksum: '', status: 'success' },
        { id: 'stale-bundle-id', version: '1.0.2', downloaded: '', checksum: '', status: 'error' },
      ],
    });

    render(<UpdateModal />);

    expect(mockHttpGet).not.toHaveBeenCalled();

    await waitFor(
      () => {
        expect(
          screen.getByRole('dialog', { name: 'Update Available (v1.0.2)' })
        ).toBeInTheDocument();
      },
      { timeout: 3500 }
    );

    expect(mockHttpGet).toHaveBeenCalledTimes(1);
    const callArg = mockHttpGet.mock.calls[0][0] as { url: string };
    expect(OTA_MANIFEST_URL).toBe(
      'https://ganx3112.github.io/Cadence-AI-Productivity-based-To-Do-list-Application-/version.json'
    );
    expect(OTA_BUNDLE_URL).toBe(
      'https://ganx3112.github.io/Cadence-AI-Productivity-based-To-Do-list-Application-/dist.zip'
    );
    expect(callArg.url).toMatch(
      new RegExp(`^${OTA_MANIFEST_URL.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\?t=\\d+$`)
    );
    expect(screen.getByText('Version v1.0.2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Update Now/i }));

    await waitFor(() => {
      expect(mockUpdater.delete).toHaveBeenCalledWith({ id: 'stale-bundle-id' });
      expect(mockUpdater.download).toHaveBeenCalledWith({
        url: `${OTA_BUNDLE_URL}?v=1.0.2`,
        version: '1.0.2',
      });
      expect(mockUpdater.set).toHaveBeenCalledWith({ id: 'bundle-2', version: '1.0.2' });
      expect(mockUpdater.reload).toHaveBeenCalledTimes(1);
    });

    expect(localStorage.getItem(OTA_VERSION_STORAGE_KEY)).toBe('1.0.2');
  });

  it('displays actual native error message, code, JSON payload, downloadFailed event, and URL when download fails', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    localStorage.setItem(OTA_VERSION_STORAGE_KEY, '1.0.1');

    let downloadFailedCb: ((event: unknown) => void) | null = null;
    mockUpdater.addListener.mockImplementation(
      (eventName: string, cb: (event: unknown) => void) => {
        if (eventName === 'downloadFailed') {
          downloadFailedCb = cb;
        }
        return Promise.resolve({ remove: vi.fn().mockResolvedValue(undefined) });
      }
    );

    mockHttpGet.mockResolvedValueOnce({
      status: 200,
      headers: {},
      url: OTA_MANIFEST_URL,
      data: {
        version: '1.0.2',
        url: OTA_BUNDLE_URL,
      },
    });
    const nativeErr = {
      message: 'Failed to download bundle zip: HTTP 404',
      code: 'DOWNLOAD_ERR_404',
    };
    mockUpdater.download.mockImplementationOnce(async () => {
      downloadFailedCb?.({ version: '1.0.2', reason: 'timeout_or_http' });
      throw nativeErr;
    });

    render(<UpdateModal />);

    await waitFor(
      () => {
        expect(
          screen.getByRole('dialog', { name: 'Update Available (v1.0.2)' })
        ).toBeInTheDocument();
      },
      { timeout: 3500 }
    );

    fireEvent.click(screen.getByRole('button', { name: /Update Now/i }));

    await waitFor(() => {
      const alert = screen.getByRole('alert');
      expect(alert).toHaveTextContent('Failed to download bundle zip: HTTP 404');
      expect(alert).toHaveTextContent('DOWNLOAD_ERR_404');
      expect(alert).toHaveTextContent(JSON.stringify(nativeErr));
      expect(alert).toHaveTextContent('failedVersion: 1.0.2');
      expect(alert).toHaveTextContent('timeout_or_http');
      expect(alert).toHaveTextContent(`${OTA_BUNDLE_URL}?v=1.0.2`);
    });
    expect(mockUpdater.addListener).toHaveBeenCalledWith('downloadFailed', expect.any(Function));
  });

  it('does not show update popup when localStorage already matches remote version', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    localStorage.setItem(OTA_VERSION_STORAGE_KEY, '1.0.2');

    mockHttpGet.mockResolvedValueOnce({
      status: 200,
      headers: {},
      url: OTA_MANIFEST_URL,
      data: JSON.stringify({
        version: '1.0.2',
        url: OTA_BUNDLE_URL,
      }),
    });

    render(<UpdateModal />);

    await waitFor(
      () => {
        expect(mockHttpGet).toHaveBeenCalledTimes(1);
      },
      { timeout: 3500 }
    );
    expect(screen.queryByRole('dialog', { name: /Update Available/i })).not.toBeInTheDocument();
  });

  it('Settings Check for Updates shows up-to-date message, network errors, and opens UpdateModal on newer version', async () => {
    localStorage.setItem(OTA_VERSION_STORAGE_KEY, '1.0.2');
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);

    mockHttpGet
      .mockResolvedValueOnce({
        status: 200,
        headers: {},
        url: OTA_MANIFEST_URL,
        data: { version: '1.0.2', url: 'https://example.com/dist.zip' },
      })
      .mockRejectedValueOnce(new Error('Network offline'))
      .mockResolvedValueOnce({
        status: 200,
        headers: {},
        url: OTA_MANIFEST_URL,
        data: { version: '1.0.5', url: 'https://example.com/dist.zip' },
      });

    render(
      <AppProvider>
        <SettingsView />
        <UpdateModal />
      </AppProvider>
    );

    const checkBtn = await screen.findByRole('button', { name: /Check for Updates/i });
    expect(screen.getByText('Current version: v1.0.2')).toBeInTheDocument();

    fireEvent.click(checkBtn);
    await waitFor(() => {
      expect(screen.getByText("You're on the latest version (v1.0.2).")).toBeInTheDocument();
    });

    fireEvent.click(checkBtn);
    await waitFor(() => {
      expect(screen.getByText('Network offline')).toBeInTheDocument();
    });

    fireEvent.click(checkBtn);
    await waitFor(() => {
      expect(
        screen.getByRole('dialog', { name: 'Update Available (v1.0.5)' })
      ).toBeInTheDocument();
    });
    expect(mockHttpGet).toHaveBeenCalledTimes(3);
  });
});
