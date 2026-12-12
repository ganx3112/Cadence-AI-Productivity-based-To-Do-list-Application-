import { openDB, type DBSchema, type IDBPDatabase, type StoreNames } from 'idb';
import { createEmptyWorkspace, mergePreferences } from '../data/seedData';
import type {
  AppNotification,
  AttachmentMeta,
  AttachmentRecord,
  FocusSession,
  Goal,
  Habit,
  Label,
  Note,
  Project,
  SavedFilter,
  Section,
  Task,
  TimeBlock,
  UserPreferences,
} from '../types/domain';
import { deleteLocalNote, readLocalNotes, upsertLocalNote, writeLocalNotes } from '../services/notesStorage';
import type { ExportBundle, IDataRepository, WorkspaceSnapshot } from '../types/storage';

interface CadenceDBSchema extends DBSchema {
  tasks: { key: string; value: Task };
  projects: { key: string; value: Project };
  sections: { key: string; value: Section };
  labels: { key: string; value: Label };
  savedFilters: { key: string; value: SavedFilter };
  timeBlocks: { key: string; value: TimeBlock };
  habits: { key: string; value: Habit };
  goals: { key: string; value: Goal };
  focusSessions: { key: string; value: FocusSession };
  notifications: { key: string; value: AppNotification };
  notes: { key: string; value: Note };
  attachments: { key: string; value: AttachmentRecord };
  meta: { key: string; value: { id: string; value: unknown } };
}

const DB_NAME = 'cadence-workspace-db';
const DB_VERSION = 2;
const PREFS_KEY = 'user_preferences';

export class IndexedDBRepository implements IDataRepository {
  readonly backend = 'indexeddb' as const;
  private db: IDBPDatabase<CadenceDBSchema> | null = null;

  async init(): Promise<void> {
    if (this.db) return;
    this.db = await openDB<CadenceDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        const stores: Array<StoreNames<CadenceDBSchema>> = [
          'tasks',
          'projects',
          'sections',
          'labels',
          'savedFilters',
          'timeBlocks',
          'habits',
          'goals',
          'focusSessions',
          'notifications',
          'notes',
          'attachments',
          'meta',
        ];
        for (const name of stores) {
          if (!db.objectStoreNames.contains(name)) {
            db.createObjectStore(name, { keyPath: 'id' });
          }
        }
      },
    });
  }

  private async ensureDb(): Promise<IDBPDatabase<CadenceDBSchema>> {
    if (!this.db) await this.init();
    return this.db!;
  }

  async loadSnapshot(): Promise<WorkspaceSnapshot> {
    const db = await this.ensureDb();
    const [
      tasks,
      projects,
      sections,
      labels,
      savedFilters,
      timeBlocks,
      habits,
      goals,
      focusSessions,
      notifications,
      notes,
      prefsRecord,
    ] = await Promise.all([
      db.getAll('tasks'),
      db.getAll('projects'),
      db.getAll('sections'),
      db.getAll('labels'),
      db.getAll('savedFilters'),
      db.getAll('timeBlocks'),
      db.getAll('habits'),
      db.getAll('goals'),
      db.getAll('focusSessions'),
      db.getAll('notifications'),
      db.getAll('notes'),
      db.get('meta', PREFS_KEY),
    ]);

    const storedPrefs = prefsRecord?.value as Partial<UserPreferences> | undefined;
    const preferences: UserPreferences = mergePreferences(storedPrefs);
    const mergedNotes = notes.length > 0 ? notes : readLocalNotes(null);
    if (notes.length > 0) {
      writeLocalNotes(notes, null);
    }

    const empty = createEmptyWorkspace();
    return {
      tasks: tasks.sort((a, b) => a.order - b.order),
      projects: projects.sort((a, b) => a.order - b.order),
      sections: sections.sort((a, b) => a.order - b.order),
      labels,
      savedFilters: savedFilters.length > 0 ? savedFilters : empty.savedFilters,
      timeBlocks,
      habits,
      goals,
      focusSessions,
      notifications: notifications.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      notes: mergedNotes.sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      }),
      preferences,
    };
  }

  async saveTask(task: Task): Promise<void> {
    const db = await this.ensureDb();
    await db.put('tasks', task);
  }

  async saveTasksBatch(tasks: Task[]): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction('tasks', 'readwrite');
    await Promise.all([...tasks.map((t) => tx.store.put(t)), tx.done]);
  }

  async deleteTask(id: string): Promise<void> {
    const db = await this.ensureDb();
    const task = await db.get('tasks', id);
    if (task?.attachments?.length) {
      const tx = db.transaction('attachments', 'readwrite');
      for (const att of task.attachments) {
        await tx.store.delete(att.id);
      }
      await tx.done;
    }
    await db.delete('tasks', id);
  }

  async saveProject(project: Project): Promise<void> {
    const db = await this.ensureDb();
    await db.put('projects', project);
  }

  async deleteProject(id: string): Promise<void> {
    const db = await this.ensureDb();
    await db.delete('projects', id);
  }

  async saveSection(section: Section): Promise<void> {
    const db = await this.ensureDb();
    await db.put('sections', section);
  }

  async deleteSection(id: string): Promise<void> {
    const db = await this.ensureDb();
    await db.delete('sections', id);
  }

  async saveLabel(label: Label): Promise<void> {
    const db = await this.ensureDb();
    await db.put('labels', label);
  }

  async deleteLabel(id: string): Promise<void> {
    const db = await this.ensureDb();
    await db.delete('labels', id);
  }

  async saveFilter(filter: SavedFilter): Promise<void> {
    const db = await this.ensureDb();
    await db.put('savedFilters', filter);
  }

  async deleteFilter(id: string): Promise<void> {
    const db = await this.ensureDb();
    await db.delete('savedFilters', id);
  }

  async saveTimeBlock(block: TimeBlock): Promise<void> {
    const db = await this.ensureDb();
    await db.put('timeBlocks', block);
  }

  async saveTimeBlocksBatch(blocks: TimeBlock[]): Promise<void> {
    const db = await this.ensureDb();
    const tx = db.transaction('timeBlocks', 'readwrite');
    await Promise.all([...blocks.map((b) => tx.store.put(b)), tx.done]);
  }

  async deleteTimeBlock(id: string): Promise<void> {
    const db = await this.ensureDb();
    await db.delete('timeBlocks', id);
  }

  async saveHabit(habit: Habit): Promise<void> {
    const db = await this.ensureDb();
    await db.put('habits', habit);
  }

  async deleteHabit(id: string): Promise<void> {
    const db = await this.ensureDb();
    await db.delete('habits', id);
  }

  async saveGoal(goal: Goal): Promise<void> {
    const db = await this.ensureDb();
    await db.put('goals', goal);
  }

  async deleteGoal(id: string): Promise<void> {
    const db = await this.ensureDb();
    await db.delete('goals', id);
  }

  async saveFocusSession(session: FocusSession): Promise<void> {
    const db = await this.ensureDb();
    await db.put('focusSessions', session);
  }

  async saveNotification(notification: AppNotification): Promise<void> {
    const db = await this.ensureDb();
    await db.put('notifications', notification);
  }

  async markAllNotificationsRead(): Promise<void> {
    const db = await this.ensureDb();
    const all = await db.getAll('notifications');
    const tx = db.transaction('notifications', 'readwrite');
    await Promise.all([...all.map((n) => tx.store.put({ ...n, read: true })), tx.done]);
  }

  async deleteNotification(id: string): Promise<void> {
    const db = await this.ensureDb();
    await db.delete('notifications', id);
  }

  async saveNote(note: Note): Promise<void> {
    upsertLocalNote(note, null);
    const db = await this.ensureDb();
    await db.put('notes', note);
  }

  async deleteNote(id: string): Promise<void> {
    deleteLocalNote(id, null);
    const db = await this.ensureDb();
    await db.delete('notes', id);
  }

  async savePreferences(prefs: UserPreferences): Promise<void> {
    const db = await this.ensureDb();
    await db.put('meta', { id: PREFS_KEY, value: prefs });
  }

  async saveAttachment(record: AttachmentRecord): Promise<AttachmentMeta> {
    const db = await this.ensureDb();
    await db.put('attachments', record);
    return {
      id: record.id,
      name: record.name,
      mimeType: record.mimeType,
      size: record.size,
      createdAt: record.createdAt,
    };
  }

  async getAttachment(id: string): Promise<AttachmentRecord | undefined> {
    const db = await this.ensureDb();
    return db.get('attachments', id);
  }

  async deleteAttachment(id: string): Promise<void> {
    const db = await this.ensureDb();
    await db.delete('attachments', id);
  }

  async getTotalAttachmentBytes(): Promise<number> {
    const db = await this.ensureDb();
    const all = await db.getAll('attachments');
    return all.reduce((sum, item) => sum + item.size, 0);
  }

  async exportWorkspace(): Promise<ExportBundle> {
    const snapshot = await this.loadSnapshot();
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      app: 'cadence',
      data: snapshot,
    };
  }

  async importWorkspace(
    bundle: ExportBundle,
    mode: 'replace' | 'merge'
  ): Promise<WorkspaceSnapshot> {
    const db = await this.ensureDb();
    if (mode === 'replace') {
      await this.clearWorkspace();
    }

    const d = bundle.data;
    const putAll = async <K extends StoreNames<CadenceDBSchema>>(
      store: K,
      items: Array<CadenceDBSchema[K]['value']> | undefined
    ) => {
      if (!items?.length) return;
      const tx = db.transaction(store, 'readwrite');
      for (const item of items) {
        await tx.store.put(item);
      }
      await tx.done;
    };

    await putAll('projects', d.projects);
    await putAll('sections', d.sections);
    await putAll('labels', d.labels);
    await putAll('savedFilters', d.savedFilters);
    await putAll('tasks', d.tasks);
    await putAll('timeBlocks', d.timeBlocks);
    await putAll('habits', d.habits);
    await putAll('goals', d.goals);
    await putAll('focusSessions', d.focusSessions);
    await putAll('notifications', d.notifications);
    await putAll('notes', d.notes);

    if (d.preferences && mode === 'replace') {
      await this.savePreferences(d.preferences);
    }

    return this.loadSnapshot();
  }

  async clearWorkspace(): Promise<void> {
    const db = await this.ensureDb();
    const stores: Array<StoreNames<CadenceDBSchema>> = [
      'tasks',
      'projects',
      'sections',
      'labels',
      'savedFilters',
      'timeBlocks',
      'habits',
      'goals',
      'focusSessions',
      'notifications',
      'notes',
      'attachments',
    ];
    for (const s of stores) {
      await db.clear(s);
    }
  }
}
