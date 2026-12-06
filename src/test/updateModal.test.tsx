import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Capacitor } from '@capacitor/core';

const mockUpdater = vi.hoisted(() => ({
  notifyAppReady: vi.fn(),
  current: vi.fn(),
  download: vi.fn(),
  set: vi.fn(),
  reload: vi.fn(),
  addListener: vi.fn(),
}));

vi.mock('@capgo/capacitor-updater', () => ({
  CapacitorUpdater: mockUpdater,
}));

import {
  OTA_MANIFEST_URL,
  OTA_VERSION_STORAGE_KEY,
  UpdateModal,
} from '../components/common/UpdateModal';

describe('UpdateModal OTA flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockUpdater.notifyAppReady.mockResolvedValue({});
    mockUpdater.current.mockResolvedValue({ bundle: { id: 'builtin', version: 'builtin' } });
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

  it('shows New Update Available when remote version differs and triggers download, set, and reload', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    localStorage.setItem(OTA_VERSION_STORAGE_KEY, '1.0.1');

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          version: '1.0.2',
          url: 'https://github.com/ganx3112/Cadence-AI-Productivity-based-To-Do-list-Application-/releases/latest/download/dist.zip',
        }),
        { status: 200 }
      )
    );

    render(<UpdateModal />);

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'New Update Available' })).toBeInTheDocument();
    });

    expect(fetchSpy).toHaveBeenCalledWith(OTA_MANIFEST_URL, { cache: 'no-store' });
    expect(screen.getByText('Version 1.0.2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Update Now/i }));

    await waitFor(() => {
      expect(mockUpdater.download).toHaveBeenCalledWith({
        url: 'https://github.com/ganx3112/Cadence-AI-Productivity-based-To-Do-list-Application-/releases/latest/download/dist.zip',
        version: '1.0.2',
      });
      expect(mockUpdater.set).toHaveBeenCalledWith({ id: 'bundle-2', version: '1.0.2' });
      expect(mockUpdater.reload).toHaveBeenCalledTimes(1);
    });

    expect(localStorage.getItem(OTA_VERSION_STORAGE_KEY)).toBe('1.0.2');
  });

  it('does not show update popup when localStorage already matches remote version', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    localStorage.setItem(OTA_VERSION_STORAGE_KEY, '1.0.2');

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          version: '1.0.2',
          url: 'https://github.com/ganx3112/Cadence-AI-Productivity-based-To-Do-list-Application-/releases/latest/download/dist.zip',
        }),
        { status: 200 }
      )
    );

    render(<UpdateModal />);

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByRole('dialog', { name: 'New Update Available' })).not.toBeInTheDocument();
  });
});
