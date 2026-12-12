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
} from './domain';

export interface WorkspaceSnapshot {
  tasks: Task[];
  projects: Project[];
  sections: Section[];
  labels: Label[];
  savedFilters: SavedFilter[];
  timeBlocks: TimeBlock[];
  habits: Habit[];
  goals: Goal[];
  focusSessions: FocusSession[];
  notifications: AppNotification[];
  notes?: Note[];
  preferences: UserPreferences;
}

export interface ExportBundle {
  version: number;
  exportedAt: string;
  app: 'cadence';
  data: WorkspaceSnapshot;
}

export type StorageBackendType = 'indexeddb' | 'supabase';

export interface AuthUser {
  id: string;
  email: string;
}

export interface IDataRepository {
  readonly backend: StorageBackendType;
  init(): Promise<void>;
  loadSnapshot(): Promise<WorkspaceSnapshot>;

  saveTask(task: Task): Promise<void>;
  saveTasksBatch(tasks: Task[]): Promise<void>;
  deleteTask(id: string): Promise<void>;

  saveProject(project: Project): Promise<void>;
  deleteProject(id: string): Promise<void>;

  saveSection(section: Section): Promise<void>;
  deleteSection(id: string): Promise<void>;

  saveLabel(label: Label): Promise<void>;
  deleteLabel(id: string): Promise<void>;

  saveFilter(filter: SavedFilter): Promise<void>;
  deleteFilter(id: string): Promise<void>;

  saveTimeBlock(block: TimeBlock): Promise<void>;
  saveTimeBlocksBatch(blocks: TimeBlock[]): Promise<void>;
  deleteTimeBlock(id: string): Promise<void>;

  saveHabit(habit: Habit): Promise<void>;
  deleteHabit(id: string): Promise<void>;

  saveGoal(goal: Goal): Promise<void>;
  deleteGoal(id: string): Promise<void>;

  saveFocusSession(session: FocusSession): Promise<void>;

  saveNotification(notification: AppNotification): Promise<void>;
  markAllNotificationsRead(): Promise<void>;
  deleteNotification(id: string): Promise<void>;

  saveNote?(note: Note): Promise<void>;
  deleteNote?(id: string): Promise<void>;

  savePreferences(prefs: UserPreferences): Promise<void>;

  saveAttachment(record: AttachmentRecord): Promise<AttachmentMeta>;
  getAttachment(id: string): Promise<AttachmentRecord | undefined>;
  deleteAttachment(id: string): Promise<void>;
  getTotalAttachmentBytes(): Promise<number>;

  exportWorkspace(): Promise<ExportBundle>;
  importWorkspace(bundle: ExportBundle, mode: 'replace' | 'merge'): Promise<WorkspaceSnapshot>;
  clearWorkspace(): Promise<void>;
}
