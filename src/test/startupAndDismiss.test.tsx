import React, { useRef, useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/supabase', () => ({
  isSupabaseConfigured: false,
  supabase: null,
}));

import { NotificationsPopover } from '../components/layout/NotificationsPopover';
import { createEmptyWorkspace } from '../data/seedData';
import {
  dismissTopOverlay,
  getOpenOverlayCount,
  useBackButtonDismiss,
  useOutsideDismiss,
} from '../hooks/useOutsideDismiss';
import {
  clearWorkspaceCache,
  getWorkspaceCacheKey,
  readWorkspaceCache,
  writeWorkspaceCache,
} from '../services/workspaceCache';
import { AppProvider, useAppStore } from '../store/useAppStore';

const ImmediateBootProbe: React.FC = () => {
  const { loading, snapshot } = useAppStore();
  return (
    <div>
      <span data-testid="loading-flag">{String(loading)}</span>
      <span data-testid="first-task">{snapshot.tasks[0]?.title ?? 'none'}</span>
    </div>
  );
};

const OutsideDismissHarness: React.FC<{ initialOpen?: boolean }> = ({
  initialOpen = true,
}) => {
  const [open, setOpen] = useState(initialOpen);
  const panelRef = useRef<HTMLDivElement>(null);
  useBackButtonDismiss(open, () => setOpen(false));
  useOutsideDismiss(panelRef, open, () => setOpen(false));

  return (
    <div>
      <button type="button" data-testid="outside-target">
        Outside
      </button>
      {open && (
        <div ref={panelRef} data-testid="popup-panel">
          Inside popup
        </div>
      )}
    </div>
  );
};

describe('Instant workspace cache and outside-tap / back-button dismissal', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('hydrates cached tasks immediately from cadence_cache_v1 without skeleton wait', async () => {
    const snap = createEmptyWorkspace();
    snap.tasks = [
      {
        id: 't-cached-1',
        title: 'Cached instant inbox task',
        description: '',
        priority: 2,
        status: 'todo',
        projectId: 'inbox',
        sectionId: null,
        tags: [],
        startDate: null,
        dueDate: null,
        dueTime: null,
        deadline: null,
        estimatedMinutes: 30,
        energyLevel: 'medium',
        recurrence: null,
        subtasks: [],
        attachments: [],
        isPinned: false,
        isFavorite: false,
        order: 0,
        postponeCount: 0,
        reminderMinutesBefore: 15,
        completedAt: null,
        createdAt: '2026-12-06T00:00:00.000Z',
        updatedAt: '2026-12-06T00:00:00.000Z',
      },
    ];

    writeWorkspaceCache({
      userId: null,
      authEmail: '',
      updatedAt: Date.now(),
      snapshot: snap,
    });

    expect(localStorage.getItem(getWorkspaceCacheKey(null))).toBeTruthy();
    expect(readWorkspaceCache(null)?.snapshot.tasks[0]?.title).toBe(
      'Cached instant inbox task'
    );

    render(
      <AppProvider>
        <ImmediateBootProbe />
      </AppProvider>
    );

    // Synchronous initial render already shows cached task with loading=false (no skeleton)
    expect(screen.getByTestId('loading-flag').textContent).toBe('false');
    expect(screen.getByTestId('first-task').textContent).toBe('Cached instant inbox task');

    await waitFor(() => {
      expect(screen.getByTestId('loading-flag').textContent).toBe('false');
    });

    clearWorkspaceCache();
    expect(readWorkspaceCache()).toBeNull();
  });

  it('dismisses popups on outside pointerdown/mousedown and LIFO Android back button stack', () => {
    render(<OutsideDismissHarness />);
    expect(screen.getByTestId('popup-panel')).toBeInTheDocument();
    expect(getOpenOverlayCount()).toBe(1);

    // Tapping inside keeps it open
    fireEvent.pointerDown(screen.getByTestId('popup-panel'));
    expect(screen.getByTestId('popup-panel')).toBeInTheDocument();

    // Tapping outside dismisses immediately
    fireEvent.pointerDown(screen.getByTestId('outside-target'));
    expect(screen.queryByTestId('popup-panel')).not.toBeInTheDocument();
    expect(getOpenOverlayCount()).toBe(0);
  });

  it('dismisses topmost overlay via dismissTopOverlay (Android hardware back)', () => {
    const onCloseFirst = vi.fn();
    const onCloseTop = vi.fn();

    const TwoOverlays: React.FC = () => {
      useBackButtonDismiss(true, onCloseFirst);
      useBackButtonDismiss(true, onCloseTop);
      return null;
    };

    render(<TwoOverlays />);
    expect(dismissTopOverlay()).toBe(true);
    expect(onCloseTop).toHaveBeenCalledTimes(1);
    expect(onCloseFirst).not.toHaveBeenCalled();
  });

  it('closes NotificationsPopover when tapping the transparent outside backdrop', async () => {
    const onClose = vi.fn();
    render(
      <AppProvider>
        <NotificationsPopover open onClose={onClose} />
      </AppProvider>
    );

    await waitFor(() => {
      expect(
        screen.getByRole('region', { name: 'Notifications and reminders center' })
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('notifications-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
