import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockSupabaseFrom, mockGetSession } = vi.hoisted(() => ({
  mockSupabaseFrom: vi.fn(),
  mockGetSession: vi.fn(),
}));

vi.mock('../services/supabase', () => ({
  isSupabaseConfigured: false,
  supabase: {
    auth: {
      getSession: mockGetSession,
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
    },
    from: mockSupabaseFrom,
  },
}));

import { createEmptyWorkspace } from '../data/seedData';
import {
  deleteLocalNote,
  readLocalNotes,
  upsertLocalNote,
  writeLocalNotes,
} from '../services/notesStorage';
import {
  extractWidgetRouteFromUrl,
  parsePendingWidgetQueues,
  serializeWidgetState,
  type WidgetNotePayload,
} from '../services/widgetBridge';
import { SupabaseRepository } from '../repositories/SupabaseRepository';
import { InboxView } from '../components/tasks/InboxView';
import { AppProvider, useAppStore } from '../store/useAppStore';
import { App } from '../App';
import type { Note } from '../types/domain';
import { toLocalDateKey } from '../utils/dates';

function makeNote(overrides: Partial<Note> = {}): Note {
  const nowIso = new Date().toISOString();
  return {
    id: 'note-1',
    title: 'Physics Revision',
    body: 'Review optics chapters 3 and 4',
    color: 'indigo',
    tags: ['study'],
    isPinned: false,
    createdAt: nowIso,
    updatedAt: nowIso,
    ...overrides,
  };
}

const NotesStoreHarness: React.FC = () => {
  const { snapshot, createNote, togglePinNote, deleteNote, inboxViewMode, setInboxViewMode } =
    useAppStore();
  return (
    <div>
      <span data-testid="view-mode">{inboxViewMode}</span>
      <span data-testid="note-count">{(snapshot.notes ?? []).length}</span>
      <span data-testid="first-note-pinned">
        {String((snapshot.notes ?? [])[0]?.isPinned ?? false)}
      </span>
      <button
        type="button"
        onClick={() => void createNote({ title: 'Chem Formulas', body: 'H2SO4 notes' })}
      >
        create-note
      </button>
      <button
        type="button"
        onClick={() => {
          const first = (snapshot.notes ?? [])[0];
          if (first) void togglePinNote(first.id);
        }}
      >
        pin-first
      </button>
      <button
        type="button"
        onClick={() => {
          const first = (snapshot.notes ?? [])[0];
          if (first) void deleteNote(first.id);
        }}
      >
        delete-first
      </button>
      <button type="button" onClick={() => setInboxViewMode('notes')}>
        switch-notes
      </button>
    </div>
  );
};

describe('Notes persistence, UI switcher, FAB chooser & widget queues', () => {
  beforeEach(() => {
    localStorage.clear();
    window.location.hash = '#/inbox';
    vi.clearAllMocks();
    mockGetSession.mockResolvedValue({
      data: { session: { user: { id: 'user-notes-1' } } },
    });
  });

  it('stores notes per user in localStorage with upsert, read, and delete', () => {
    const noteA = makeNote({ id: 'n-a', title: 'Alpha' });
    const noteB = makeNote({ id: 'n-b', title: 'Beta', isPinned: true });
    writeLocalNotes([noteA], 'user-1');
    upsertLocalNote(noteB, 'user-1');

    expect(readLocalNotes('user-1')).toHaveLength(2);
    expect(readLocalNotes('user-2')).toHaveLength(0);

    deleteLocalNote('n-a', 'user-1');
    const remaining = readLocalNotes('user-1');
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.id).toBe('n-b');
  });

  it('falls back gracefully to localStorage in SupabaseRepository when public.notes table does not exist', async () => {
    const localNote = makeNote({ id: 'fallback-1', title: 'Local Fallback Note' });
    upsertLocalNote(localNote, 'user-notes-1');

    const missingTableError = { code: '42P01', message: 'relation "public.notes" does not exist' };
    const upsertMock = vi.fn().mockResolvedValue({ error: missingTableError });

    mockSupabaseFrom.mockImplementation((table: string) => {
      const makeChain = (result: unknown) => {
        const chain: Record<string, unknown> = {
          select: () => chain,
          order: () => chain,
          eq: () => chain,
          limit: () => Promise.resolve(result),
          maybeSingle: () => Promise.resolve({ data: null, error: null }),
          upsert: upsertMock,
          delete: () => ({
            eq: () => Promise.resolve({ error: missingTableError }),
          }),
          then: (
            resolve: (val: unknown) => unknown,
            reject?: (err: unknown) => unknown
          ) => Promise.resolve(result).then(resolve, reject),
        };
        return chain;
      };

      if (table === 'notes') {
        return makeChain({ data: null, error: missingTableError });
      }
      return makeChain({ data: [], error: null });
    });

    const repo = new SupabaseRepository();
    const snapshot = await repo.loadSnapshot();
    expect(snapshot.notes?.some((n) => n.id === 'fallback-1')).toBe(true);

    const extra = makeNote({ id: 'fallback-2', title: 'Offline Safe' });
    await expect(repo.saveNote(extra)).resolves.toBeUndefined();
    expect(readLocalNotes('user-notes-1').some((n) => n.id === 'fallback-2')).toBe(true);
  });

  it('supports Notes CRUD and Tasks/Today/Notes dropdown switching inside InboxView', async () => {
    render(
      <AppProvider>
        <NotesStoreHarness />
        <InboxView />
      </AppProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('view-mode')).toHaveTextContent('inbox');
    });

    // Open view switcher dropdown ("Inbox ▾") and choose Notes
    fireEvent.click(screen.getByRole('button', { name: /Switch Tasks or Notes view/i }));
    expect(screen.getByRole('listbox', { name: /Select Inbox view/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('option', { name: /Notes/i }));
    await waitFor(() => {
      expect(screen.getByTestId('view-mode')).toHaveTextContent('notes');
    });
    expect(screen.getByText(/Capture thoughts & notes/i)).toBeInTheDocument();

    // Create, pin, and delete a note via store actions
    fireEvent.click(screen.getByText('create-note'));
    await waitFor(() => {
      expect(screen.getByTestId('note-count')).toHaveTextContent('1');
    });
    expect(screen.getByText('Chem Formulas')).toBeInTheDocument();

    fireEvent.click(screen.getByText('pin-first'));
    await waitFor(() => {
      expect(screen.getByTestId('first-note-pinned')).toHaveTextContent('true');
    });

    fireEvent.click(screen.getByText('delete-first'));
    await waitFor(() => {
      expect(screen.getByTestId('note-count')).toHaveTextContent('0');
    });
  });

  it('shows Add Task / Add Note FAB speed-dial chooser, dismisses on outside tap, and opens NoteCreatorSheet', async () => {
    render(<App />);

    const fab = await screen.findByRole('button', { name: /Create task or note/i });
    fireEvent.click(fab);

    expect(screen.getByRole('menuitem', { name: /Add Task/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Add Note/i })).toBeInTheDocument();

    // Tapping outside dismisses the FAB speed-dial chooser immediately
    fireEvent.pointerDown(document.body);
    await waitFor(() => {
      expect(screen.queryByRole('menuitem', { name: /Add Note/i })).not.toBeInTheDocument();
    });

    // Re-open chooser and click Add Note -> NoteCreatorSheet saves a new note
    fireEvent.click(screen.getByRole('button', { name: /Create task or note/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Add Note/i }));

    const titleInput = await screen.findByPlaceholderText('Note title');
    fireEvent.change(titleInput, { target: { value: 'Daily Reflection' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Note/i }));

    await waitFor(() => {
      const notes = readLocalNotes(null);
      expect(notes.some((n) => n.title === 'Daily Reflection')).toBe(true);
    });
  });

  it('serializes notesJson with pinned notes first and parses pending widget action/add queues cleanly', () => {
    const snap = createEmptyWorkspace();
    const todayKey = toLocalDateKey();
    snap.tasks = [
      {
        id: 't-1',
        title: 'Submit Lab',
        description: '',
        priority: 1,
        status: 'todo',
        projectId: 'inbox',
        sectionId: null,
        tags: [],
        startDate: null,
        dueDate: todayKey,
        dueTime: '17:00',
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
        reminderMinutesBefore: null,
        completedAt: null,
        createdAt: '2026-12-12T08:00:00Z',
        updatedAt: '2026-12-12T08:00:00Z',
      },
    ];
    snap.notes = [
      makeNote({
        id: 'unpinned-new',
        title: 'New Unpinned',
        isPinned: false,
        updatedAt: '2026-12-12T10:00:00Z',
      }),
      makeNote({
        id: 'pinned-old',
        title: 'Pinned Priority Note',
        isPinned: true,
        updatedAt: '2026-12-10T10:00:00Z',
      }),
    ];

    const serialized = serializeWidgetState(snap);
    const parsedNotes = JSON.parse(serialized.notesJson) as WidgetNotePayload[];
    expect(parsedNotes).toHaveLength(2);
    expect(parsedNotes[0]?.id).toBe('pinned-old');
    expect(parsedNotes[0]?.isPinned).toBe(true);

    const parsedTasks = JSON.parse(serialized.tasksJson) as Array<{
      id: string;
      projectId: string;
      completed: boolean;
    }>;
    expect(parsedTasks[0]?.projectId).toBe('inbox');
    expect(parsedTasks[0]?.completed).toBe(false);

    const queues = parsePendingWidgetQueues(
      JSON.stringify([
        { type: 'toggle_task', taskId: 't-1', completed: true, timestamp: 1700000000000 },
        { bad: true },
      ]),
      JSON.stringify([
        { id: 'widget_1', kind: 'task', text: 'Buy notebook', target: 'today', timestamp: 1700000001000 },
        { id: 'widget_2', kind: 'note', text: 'Key formula E=mc^2', target: 'inbox', timestamp: 1700000002000 },
        { id: 'widget_3', kind: 'note', text: '   ', target: 'inbox', timestamp: 1700000003000 },
      ])
    );

    expect(queues.actions).toHaveLength(1);
    expect(queues.actions[0]?.taskId).toBe('t-1');
    expect(queues.adds).toHaveLength(2);
    expect(queues.adds.map((a) => a.id)).toEqual(['widget_1', 'widget_2']);
  });

  it('extracts widget routes including consilium and notes cleanly', () => {
    expect(extractWidgetRouteFromUrl('com.cadence.app://widget/consilium')).toBe('consilium');
    expect(extractWidgetRouteFromUrl('com.cadence.app://widget/ai')).toBe('ai');
    expect(extractWidgetRouteFromUrl('com.cadence.app://widget/today')).toBe('today');
    expect(extractWidgetRouteFromUrl('com.cadence.app://widget/notes')).toBe('notes');
    expect(extractWidgetRouteFromUrl('com.cadence.app://login-callback?code=abc')).toBeNull();
  });
});
