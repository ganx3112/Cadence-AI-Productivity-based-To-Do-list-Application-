import type { SupabaseClient } from '@supabase/supabase-js';
import { createEmptyWorkspace, mergePreferences } from '../data/seedData';
import { supabase } from '../services/supabase';
import type {
  AppNotification,
  AttachmentMeta,
  AttachmentRecord,
  FocusSession,
  Goal,
  Habit,
  Label,
  Project,
  SavedFilter,
  Section,
  Task,
  TimeBlock,
  UserPreferences,
} from '../types/domain';
import type { AuthUser, ExportBundle, IDataRepository, WorkspaceSnapshot } from '../types/storage';
import { IndexedDBRepository } from './IndexedDBRepository';

export class SupabaseRepository implements IDataRepository {
  readonly backend = 'supabase' as const;
  private client: SupabaseClient;
  private localFallback = new IndexedDBRepository();
  private userId: string | null = null;
  hasRemotePreferences = false;

  constructor() {
    if (!supabase) {
      throw new Error('Supabase environment variables are not configured.');
    }
    this.client = supabase;
  }

  private async requireSessionUserId(hintUserId?: string): Promise<string> {
    const { data, error } = await this.client.auth.getSession();
    const sessionUserId = data.session?.user?.id ?? null;
    if (error || !sessionUserId) {
      this.userId = null;
      throw new Error(error?.message || 'Active Supabase session required.');
    }
    if (hintUserId && sessionUserId !== hintUserId) {
      this.userId = sessionUserId;
      return sessionUserId;
    }
    this.userId = sessionUserId;
    return sessionUserId;
  }

  async init(knownUserId?: string): Promise<void> {
    const [, sessionUid] = await Promise.all([
      this.localFallback.init(),
      this.requireSessionUserId(knownUserId).catch(() => null),
    ]);
    this.userId = sessionUid;
  }

  async getCurrentUser(): Promise<AuthUser | null> {
    const { data } = await this.client.auth.getSession();
    if (!data.session?.user) {
      this.userId = null;
      return null;
    }
    this.userId = data.session.user.id;
    return { id: data.session.user.id, email: data.session.user.email ?? '' };
  }

  private requireUser(): string {
    if (!this.userId) throw new Error('Not signed in to Supabase');
    return this.userId;
  }

  async loadSnapshot(knownUserId?: string): Promise<WorkspaceSnapshot> {
    const resolvedUserId = await this.requireSessionUserId(knownUserId);

    const [
      tasksRes,
      projectsRes,
      sectionsRes,
      labelsRes,
      filtersRes,
      blocksRes,
      habitsRes,
      goalsRes,
      sessionsRes,
      notifRes,
      prefsRes,
    ] = await Promise.all([
      this.client.from('tasks').select('*').order('sort_order', { ascending: true }),
      this.client.from('projects').select('*').order('sort_order', { ascending: true }),
      this.client.from('sections').select('*').order('sort_order', { ascending: true }),
      this.client.from('labels').select('*'),
      this.client.from('saved_filters').select('*'),
      this.client.from('time_blocks').select('*'),
      this.client.from('habits').select('*'),
      this.client.from('goals').select('*'),
      this.client.from('focus_sessions').select('*'),
      this.client.from('notifications').select('*').order('created_at', { ascending: false }),
      this.client
        .from('user_preferences')
        .select('preferences')
        .eq('user_id', resolvedUserId)
        .maybeSingle(),
    ]);

    const firstError =
      tasksRes.error ||
      projectsRes.error ||
      sectionsRes.error ||
      labelsRes.error ||
      filtersRes.error ||
      blocksRes.error ||
      habitsRes.error ||
      goalsRes.error ||
      sessionsRes.error ||
      notifRes.error ||
      prefsRes.error;

    if (firstError) {
      throw new Error(firstError.message || 'Failed to load workspace from Supabase');
    }

    const empty = createEmptyWorkspace();

    const tasks: Task[] = (tasksRes.data ?? []).map((r: Record<string, any>) => ({
      id: r.id,
      title: r.title,
      description: r.description ?? '',
      priority: r.priority,
      status: r.status,
      projectId: r.project_id,
      sectionId: r.section_id,
      tags: r.tags ?? [],
      startDate: r.start_date,
      dueDate: r.due_date,
      dueTime: r.due_time,
      deadline: r.deadline,
      estimatedMinutes: r.estimated_minutes ?? 30,
      energyLevel: r.energy_level ?? 'medium',
      recurrence: r.recurrence ?? null,
      subtasks: r.subtasks ?? [],
      attachments: r.attachments ?? [],
      isPinned: Boolean(r.is_pinned),
      isFavorite: Boolean(r.is_favorite),
      order: r.sort_order ?? 0,
      postponeCount: r.postpone_count ?? 0,
      reminderMinutesBefore: r.reminder_minutes_before ?? null,
      completedAt: r.completed_at,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    const projects: Project[] = (projectsRes.data ?? []).map((r: Record<string, any>) => ({
      id: r.id,
      name: r.name,
      color: r.color,
      icon: r.icon,
      parentId: r.parent_id,
      isFolder: Boolean(r.is_folder),
      isFavorite: Boolean(r.is_favorite),
      viewMode: r.view_mode ?? 'list',
      order: r.sort_order ?? 0,
      createdAt: r.created_at,
    }));

    const sections: Section[] = (sectionsRes.data ?? []).map((r: Record<string, any>) => ({
      id: r.id,
      projectId: r.project_id,
      name: r.name,
      order: r.sort_order ?? 0,
    }));

    const labels: Label[] = (labelsRes.data ?? []).map((r: Record<string, any>) => ({
      id: r.id,
      name: r.name,
      color: r.color,
    }));

    const savedFilters: SavedFilter[] =
      (filtersRes.data ?? []).length > 0
        ? (filtersRes.data ?? []).map((r: Record<string, any>) => ({
            id: r.id,
            name: r.name,
            color: r.color,
            icon: r.icon,
            rule: r.rule ?? {},
          }))
        : empty.savedFilters;

    const timeBlocks: TimeBlock[] = (blocksRes.data ?? []).map((r: Record<string, any>) => ({
      id: r.id,
      taskId: r.task_id,
      title: r.title,
      date: r.date,
      startMinutes: r.start_minutes,
      durationMinutes: r.duration_minutes,
      color: r.color,
      completed: Boolean(r.completed),
      createdAt: r.created_at,
    }));

    const habits: Habit[] = (habitsRes.data ?? []).map((r: Record<string, any>) => ({
      id: r.id,
      name: r.name,
      description: r.description ?? '',
      frequency: r.frequency ?? 'daily',
      targetPerWeek: r.target_per_week ?? 7,
      color: r.color,
      icon: r.icon,
      completions: r.completions ?? {},
      createdAt: r.created_at,
    }));

    const goals: Goal[] = (goalsRes.data ?? []).map((r: Record<string, any>) => ({
      id: r.id,
      title: r.title,
      description: r.description ?? '',
      targetDate: r.target_date,
      linkedProjectId: r.linked_project_id,
      linkedTaskIds: r.linked_task_ids ?? [],
      manualProgress: r.manual_progress ?? 0,
      useAutoProgress: Boolean(r.use_auto_progress),
      status: r.status ?? 'active',
      color: r.color,
      createdAt: r.created_at,
    }));

    const focusSessions: FocusSession[] = (sessionsRes.data ?? []).map((r: Record<string, any>) => ({
      id: r.id,
      taskId: r.task_id,
      mode: r.mode,
      durationMinutes: r.duration_minutes,
      startedAt: r.started_at,
      completedAt: r.completed_at,
    }));

    const notifications: AppNotification[] = (notifRes.data ?? []).map((r: Record<string, any>) => ({
      id: r.id,
      title: r.title,
      message: r.message,
      type: r.type,
      taskId: r.task_id,
      read: Boolean(r.read),
      createdAt: r.created_at,
    }));

    const storedPrefs = prefsRes.data?.preferences as Partial<UserPreferences> | undefined;
    this.hasRemotePreferences = Boolean(storedPrefs && typeof storedPrefs === 'object');
    const preferences: UserPreferences = mergePreferences(storedPrefs);

    return {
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
      preferences,
    };
  }

  private mapTaskRow(t: Task, userId: string) {
    return {
      id: t.id,
      user_id: userId,
      title: t.title,
      description: t.description,
      priority: t.priority,
      status: t.status,
      project_id: t.projectId,
      section_id: t.sectionId,
      tags: t.tags,
      start_date: t.startDate,
      due_date: t.dueDate,
      due_time: t.dueTime,
      deadline: t.deadline,
      estimated_minutes: t.estimatedMinutes,
      energy_level: t.energyLevel,
      recurrence: t.recurrence,
      subtasks: t.subtasks,
      attachments: t.attachments,
      is_pinned: t.isPinned,
      is_favorite: t.isFavorite,
      sort_order: t.order,
      postpone_count: t.postponeCount,
      reminder_minutes_before: t.reminderMinutesBefore,
      completed_at: t.completedAt,
      created_at: t.createdAt,
      updated_at: t.updatedAt,
    };
  }

  async saveTask(task: Task): Promise<void> {
    const uid = await this.requireSessionUserId();
    const { error } = await this.client.from('tasks').upsert(this.mapTaskRow(task, uid));
    if (error) throw new Error(error.message);
  }

  async saveTasksBatch(tasks: Task[]): Promise<void> {
    if (!tasks.length) return;
    const uid = await this.requireSessionUserId();
    const rows = tasks.map((t) => this.mapTaskRow(t, uid));
    const { error } = await this.client.from('tasks').upsert(rows);
    if (error) throw new Error(error.message);
  }

  async deleteTask(id: string): Promise<void> {
    await this.requireSessionUserId();
    const { error } = await this.client.from('tasks').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }

  async saveProject(p: Project): Promise<void> {
    const uid = await this.requireSessionUserId();
    const { error } = await this.client.from('projects').upsert({
      id: p.id,
      user_id: uid,
      name: p.name,
      color: p.color,
      icon: p.icon,
      parent_id: p.parentId,
      is_folder: p.isFolder,
      is_favorite: p.isFavorite,
      view_mode: p.viewMode,
      sort_order: p.order,
      created_at: p.createdAt,
    });
    if (error) throw new Error(error.message);
  }

  async deleteProject(id: string): Promise<void> {
    await this.requireSessionUserId();
    const { error } = await this.client.from('projects').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }

  async saveSection(s: Section): Promise<void> {
    const uid = await this.requireSessionUserId();
    const { error } = await this.client.from('sections').upsert({
      id: s.id,
      user_id: uid,
      project_id: s.projectId,
      name: s.name,
      sort_order: s.order,
    });
    if (error) throw new Error(error.message);
  }

  async deleteSection(id: string): Promise<void> {
    await this.requireSessionUserId();
    const { error } = await this.client.from('sections').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }

  async saveLabel(l: Label): Promise<void> {
    const uid = await this.requireSessionUserId();
    const { error } = await this.client
      .from('labels')
      .upsert({ id: l.id, user_id: uid, name: l.name, color: l.color });
    if (error) throw new Error(error.message);
  }

  async deleteLabel(id: string): Promise<void> {
    await this.requireSessionUserId();
    const { error } = await this.client.from('labels').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }

  async saveFilter(f: SavedFilter): Promise<void> {
    const uid = await this.requireSessionUserId();
    const { error } = await this.client.from('saved_filters').upsert({
      id: f.id,
      user_id: uid,
      name: f.name,
      color: f.color,
      icon: f.icon,
      rule: f.rule,
    });
    if (error) throw new Error(error.message);
  }

  async deleteFilter(id: string): Promise<void> {
    await this.requireSessionUserId();
    const { error } = await this.client.from('saved_filters').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }

  async saveTimeBlock(b: TimeBlock): Promise<void> {
    const uid = await this.requireSessionUserId();
    const { error } = await this.client.from('time_blocks').upsert({
      id: b.id,
      user_id: uid,
      task_id: b.taskId,
      title: b.title,
      date: b.date,
      start_minutes: b.startMinutes,
      duration_minutes: b.durationMinutes,
      color: b.color,
      completed: b.completed,
      created_at: b.createdAt,
    });
    if (error) throw new Error(error.message);
  }

  async saveTimeBlocksBatch(blocks: TimeBlock[]): Promise<void> {
    if (!blocks.length) return;
    const uid = await this.requireSessionUserId();
    const { error } = await this.client.from('time_blocks').upsert(
      blocks.map((b) => ({
        id: b.id,
        user_id: uid,
        task_id: b.taskId,
        title: b.title,
        date: b.date,
        start_minutes: b.startMinutes,
        duration_minutes: b.durationMinutes,
        color: b.color,
        completed: b.completed,
        created_at: b.createdAt,
      }))
    );
    if (error) throw new Error(error.message);
  }

  async deleteTimeBlock(id: string): Promise<void> {
    await this.requireSessionUserId();
    const { error } = await this.client.from('time_blocks').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }

  async saveHabit(h: Habit): Promise<void> {
    const uid = await this.requireSessionUserId();
    const { error } = await this.client.from('habits').upsert({
      id: h.id,
      user_id: uid,
      name: h.name,
      description: h.description,
      frequency: h.frequency,
      target_per_week: h.targetPerWeek,
      color: h.color,
      icon: h.icon,
      completions: h.completions,
      created_at: h.createdAt,
    });
    if (error) throw new Error(error.message);
  }

  async deleteHabit(id: string): Promise<void> {
    await this.requireSessionUserId();
    const { error } = await this.client.from('habits').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }

  async saveGoal(g: Goal): Promise<void> {
    const uid = await this.requireSessionUserId();
    const { error } = await this.client.from('goals').upsert({
      id: g.id,
      user_id: uid,
      title: g.title,
      description: g.description,
      target_date: g.targetDate,
      linked_project_id: g.linkedProjectId,
      linked_task_ids: g.linkedTaskIds,
      manual_progress: g.manualProgress,
      use_auto_progress: g.useAutoProgress,
      status: g.status,
      color: g.color,
      created_at: g.createdAt,
    });
    if (error) throw new Error(error.message);
  }

  async deleteGoal(id: string): Promise<void> {
    await this.requireSessionUserId();
    const { error } = await this.client.from('goals').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }

  async saveFocusSession(s: FocusSession): Promise<void> {
    const uid = await this.requireSessionUserId();
    const { error } = await this.client.from('focus_sessions').upsert({
      id: s.id,
      user_id: uid,
      task_id: s.taskId,
      mode: s.mode,
      duration_minutes: s.durationMinutes,
      started_at: s.startedAt,
      completed_at: s.completedAt,
    });
    if (error) throw new Error(error.message);
  }

  async saveNotification(n: AppNotification): Promise<void> {
    const uid = await this.requireSessionUserId();
    const { error } = await this.client.from('notifications').upsert({
      id: n.id,
      user_id: uid,
      title: n.title,
      message: n.message,
      type: n.type,
      task_id: n.taskId,
      read: n.read,
      created_at: n.createdAt,
    });
    if (error) throw new Error(error.message);
  }

  async markAllNotificationsRead(): Promise<void> {
    const uid = await this.requireSessionUserId();
    const { error } = await this.client
      .from('notifications')
      .update({ read: true })
      .eq('user_id', uid);
    if (error) throw new Error(error.message);
  }

  async deleteNotification(id: string): Promise<void> {
    await this.requireSessionUserId();
    const { error } = await this.client.from('notifications').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }

  async savePreferences(prefs: UserPreferences): Promise<void> {
    const uid = await this.requireSessionUserId();
    const { error } = await this.client.from('user_preferences').upsert({
      user_id: uid,
      preferences: prefs,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
  }

  // Local attachment blobs remain in IndexedDB for privacy & zero storage fees
  async saveAttachment(record: AttachmentRecord): Promise<AttachmentMeta> {
    return this.localFallback.saveAttachment(record);
  }
  async getAttachment(id: string): Promise<AttachmentRecord | undefined> {
    return this.localFallback.getAttachment(id);
  }
  async deleteAttachment(id: string): Promise<void> {
    return this.localFallback.deleteAttachment(id);
  }
  async getTotalAttachmentBytes(): Promise<number> {
    return this.localFallback.getTotalAttachmentBytes();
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

  async importWorkspace(bundle: ExportBundle, mode: 'replace' | 'merge'): Promise<WorkspaceSnapshot> {
    const uid = this.requireUser();
    if (mode === 'replace') {
      await this.clearWorkspace();
    }
    const d = bundle.data;
    for (const p of d.projects ?? []) await this.saveProject(p);
    for (const s of d.sections ?? []) await this.saveSection(s);
    for (const l of d.labels ?? []) await this.saveLabel(l);
    for (const f of d.savedFilters ?? []) await this.saveFilter(f);
    if (d.tasks?.length) await this.saveTasksBatch(d.tasks);
    if (d.timeBlocks?.length) await this.saveTimeBlocksBatch(d.timeBlocks);
    for (const h of d.habits ?? []) await this.saveHabit(h);
    for (const g of d.goals ?? []) await this.saveGoal(g);
    for (const fs of d.focusSessions ?? []) await this.saveFocusSession(fs);
    for (const n of d.notifications ?? []) await this.saveNotification(n);
    if (d.preferences && mode === 'replace') {
      await this.savePreferences(d.preferences);
    }
    void uid;
    return this.loadSnapshot();
  }

  async clearWorkspace(): Promise<void> {
    const uid = this.requireUser();
    const tables = [
      'notifications',
      'focus_sessions',
      'time_blocks',
      'tasks',
      'sections',
      'projects',
      'labels',
      'saved_filters',
      'habits',
      'goals',
    ];
    for (const t of tables) {
      await this.client.from(t).delete().eq('user_id', uid);
    }
  }
}
