import type { UserPreferences, UserProfile, UserRoutine } from '../types/domain';
import type { WorkspaceSnapshot } from '../types/storage';
import { addDays, toLocalDateKey } from '../utils/dates';

export function getDefaultRoutineForRole(
  role: UserProfile['role']
): UserRoutine {
  if (role === 'school_student') {
    return {
      primaryStart: '08:00',
      primaryEnd: '14:30',
      freeStart: '15:30',
      freeEnd: '17:30',
      studyStart: '18:00',
      studyEnd: '20:00',
    };
  }
  if (role === 'college_student') {
    return {
      primaryStart: '09:00',
      primaryEnd: '16:00',
      freeStart: '17:00',
      freeEnd: '19:00',
      studyStart: '20:00',
      studyEnd: '22:00',
    };
  }
  return {
    primaryStart: '09:00',
    primaryEnd: '18:00',
    freeStart: '19:00',
    freeEnd: '21:30',
  };
}

export function getDefaultUserProfile(): UserProfile {
  return {
    name: '',
    avatarUrl: null,
    avatarColor: '#4f46e5',
    gender: null,
    role: null,
    routine: getDefaultRoutineForRole('ceo_employee'),
    onboardingCompleted: false,
  };
}

export function getDefaultPreferences(): UserPreferences {
  return {
    themeMode: 'system',
    colorTheme: 'indigo',
    customAccent: '#4f46e5',
    density: 'comfortable',
    fontSize: 'md',
    backgroundStyle: 'mesh',
    reducedMotion: false,
    workStartHour: 9,
    workEndHour: 18,
    peakEnergyWindow: 'morning',
    notificationsEnabled: false,
    aiCoachNotificationsEnabled: true,
    defaultReminderMinutes: 15,
    onboardingCompleted: false,
    appIcon: 'midnight_purple',
    startOfWeek: 1,
    timeFormat: '12h',
    defaultHomeView: 'inbox',
    showNavLabels: true,
    dailyTaskGoal: 5,
    googleCalendarSyncEnabled: false,
    quickAdd: {
      defaultDueDate: 'none',
      defaultPriority: 4,
      autoDetectDates: true,
    },
    profile: getDefaultUserProfile(),
    dashboardWidgets: [
      { id: 'nudges', label: 'AI Smart Nudges', visible: true, order: 0 },
      { id: 'today_focus', label: "Today's Tasks", visible: true, order: 1 },
      { id: 'ai_plan', label: 'AI Daily Schedule', visible: true, order: 2 },
      { id: 'habits', label: 'Daily Habits', visible: true, order: 3 },
      { id: 'stats', label: 'Quick Momentum', visible: true, order: 4 },
      { id: 'upcoming', label: 'Upcoming Deadlines', visible: true, order: 5 },
    ],
    pomodoro: {
      workMinutes: 25,
      shortBreakMinutes: 5,
      longBreakMinutes: 15,
      cyclesBeforeLongBreak: 4,
      autoStartNext: false,
      soundEnabled: true,
    },
  };
}

export function mergePreferences(stored?: Partial<UserPreferences> | null): UserPreferences {
  const defaults = getDefaultPreferences();
  if (!stored) return defaults;
  return {
    ...defaults,
    ...stored,
    quickAdd: { ...defaults.quickAdd, ...(stored.quickAdd ?? {}) },
    profile: {
      ...defaults.profile,
      ...(stored.profile ?? {}),
      routine: {
        ...defaults.profile.routine,
        ...(stored.profile?.routine ?? {}),
      },
    },
    pomodoro: { ...defaults.pomodoro, ...(stored.pomodoro ?? {}) },
    dashboardWidgets:
      stored.dashboardWidgets && stored.dashboardWidgets.length > 0
        ? stored.dashboardWidgets
        : defaults.dashboardWidgets,
  };
}

export function createEmptyWorkspace(): WorkspaceSnapshot {
  return {
    tasks: [],
    projects: [],
    sections: [],
    labels: [],
    savedFilters: [
      {
        id: 'filter-high-priority',
        name: 'High Priority (P1–P2)',
        color: '#dc2626',
        icon: 'flame',
        rule: { priorities: [1, 2] },
      },
      {
        id: 'filter-pinned',
        name: 'Pinned Focus',
        color: '#f59e0b',
        icon: 'pin',
        rule: { onlyPinned: true },
      },
    ],
    timeBlocks: [],
    habits: [],
    goals: [],
    focusSessions: [],
    notifications: [],
    notes: [],
    preferences: getDefaultPreferences(),
  };
}

export function createSeedWorkspace(onboardingCompleted = true): WorkspaceSnapshot {
  const today = toLocalDateKey();
  const yesterday = addDays(today, -1);
  const twoDaysAgo = addDays(today, -2);
  const tomorrow = addDays(today, 1);
  const in3Days = addDays(today, 3);
  const nowIso = new Date().toISOString();

  const projWork = '11111111-1111-4111-8111-111111111101';
  const projStudy = '11111111-1111-4111-8111-111111111102';
  const projPersonal = '11111111-1111-4111-8111-111111111103';
  const folderLife = '11111111-1111-4111-8111-111111111100';

  const secBacklog = '22222222-2222-4222-8222-222222222201';
  const secActive = '22222222-2222-4222-8222-222222222202';

  const t1 = '33333333-3333-4333-8333-333333333301';
  const t2 = '33333333-3333-4333-8333-333333333302';
  const t3 = '33333333-3333-4333-8333-333333333303';
  const t4 = '33333333-3333-4333-8333-333333333304';
  const t5 = '33333333-3333-4333-8333-333333333305';
  const t6 = '33333333-3333-4333-8333-333333333306';
  const t7 = '33333333-3333-4333-8333-333333333307';

  return {
    projects: [
      {
        id: folderLife,
        name: 'Areas of Focus',
        color: '#6366f1',
        icon: 'layers',
        parentId: null,
        isFolder: true,
        isFavorite: false,
        viewMode: 'list',
        order: 0,
        createdAt: nowIso,
      },
      {
        id: projWork,
        name: 'Product Launch',
        color: '#4f46e5',
        icon: 'rocket',
        parentId: folderLife,
        isFolder: false,
        isFavorite: true,
        viewMode: 'board',
        order: 1,
        createdAt: nowIso,
      },
      {
        id: projStudy,
        name: 'Deep Learning & Study',
        color: '#0ea5e9',
        icon: 'book',
        parentId: folderLife,
        isFolder: false,
        isFavorite: true,
        viewMode: 'list',
        order: 2,
        createdAt: nowIso,
      },
      {
        id: projPersonal,
        name: 'Personal & Health',
        color: '#10b981',
        icon: 'heart',
        parentId: null,
        isFolder: false,
        isFavorite: false,
        viewMode: 'list',
        order: 3,
        createdAt: nowIso,
      },
    ],
    sections: [
      { id: secActive, projectId: projWork, name: 'In Flight', order: 0 },
      { id: secBacklog, projectId: projWork, name: 'Next Up', order: 1 },
    ],
    labels: [
      { id: 'lbl-deep', name: 'deep-work', color: '#4f46e5' },
      { id: 'lbl-college', name: 'college', color: '#0ea5e9' },
      { id: 'lbl-health', name: 'health', color: '#10b981' },
      { id: 'lbl-errand', name: 'errand', color: '#f59e0b' },
    ],
    savedFilters: [
      {
        id: 'filter-high-priority',
        name: 'High Priority (P1–P2)',
        color: '#dc2626',
        icon: 'flame',
        rule: { priorities: [1, 2] },
      },
      {
        id: 'filter-pinned',
        name: 'Pinned Focus',
        color: '#f59e0b',
        icon: 'pin',
        rule: { onlyPinned: true },
      },
    ],
    tasks: [
      {
        id: t1,
        title: 'Finalize Q4 architecture proposal & API spec',
        description: 'Review auth boundaries, storage abstractions, and latency targets.\n- Check offline sync edge cases\n- Share doc with team',
        priority: 1,
        status: 'in_progress',
        projectId: projWork,
        sectionId: secActive,
        tags: ['deep-work'],
        startDate: today,
        dueDate: today,
        dueTime: '11:00',
        deadline: tomorrow,
        estimatedMinutes: 90,
        energyLevel: 'high',
        recurrence: null,
        subtasks: [
          { id: 'sub-1', title: 'Draft data model diagram', completed: true, order: 0 },
          { id: 'sub-2', title: 'Document offline fallback flow', completed: false, order: 1 },
          { id: 'sub-3', title: 'Review checklist & send for signoff', completed: false, order: 2 },
        ],
        attachments: [],
        isPinned: true,
        isFavorite: true,
        order: 0,
        postponeCount: 0,
        reminderMinutesBefore: 15,
        completedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: t2,
        title: 'Submit DBMS normalization lab report',
        description: 'Include BCNF proofs and SQL verification screenshots.',
        priority: 1,
        status: 'todo',
        projectId: projStudy,
        sectionId: null,
        tags: ['college'],
        startDate: today,
        dueDate: today,
        dueTime: '18:00',
        deadline: today,
        estimatedMinutes: 60,
        energyLevel: 'high',
        recurrence: null,
        subtasks: [],
        attachments: [],
        isPinned: false,
        isFavorite: true,
        order: 1,
        postponeCount: 1,
        reminderMinutesBefore: 30,
        completedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: t3,
        title: 'Clear client feedback emails & Slack threads',
        description: '',
        priority: 3,
        status: 'todo',
        projectId: projWork,
        sectionId: secActive,
        tags: ['work'],
        startDate: today,
        dueDate: today,
        dueTime: '15:00',
        deadline: null,
        estimatedMinutes: 30,
        energyLevel: 'low',
        recurrence: { frequency: 'weekly', interval: 1, daysOfWeek: [1, 2, 3, 4, 5] },
        subtasks: [],
        attachments: [],
        isPinned: false,
        isFavorite: false,
        order: 2,
        postponeCount: 0,
        reminderMinutesBefore: null,
        completedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: t4,
        title: 'Schedule dental checkup & pick up groceries',
        description: 'Oats, almonds, coffee beans, fresh greens.',
        priority: 3,
        status: 'todo',
        projectId: projPersonal,
        sectionId: null,
        tags: ['errand', 'health'],
        startDate: null,
        dueDate: twoDaysAgo,
        dueTime: null,
        deadline: null,
        estimatedMinutes: 45,
        energyLevel: 'low',
        recurrence: null,
        subtasks: [],
        attachments: [],
        isPinned: false,
        isFavorite: false,
        order: 3,
        postponeCount: 3,
        reminderMinutesBefore: null,
        completedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: t5,
        title: 'Prepare product demo slides for stakeholders',
        description: 'Focus on AI scheduling diff and local-first privacy.',
        priority: 2,
        status: 'todo',
        projectId: projWork,
        sectionId: secBacklog,
        tags: ['deep-work'],
        startDate: tomorrow,
        dueDate: in3Days,
        dueTime: '14:00',
        deadline: in3Days,
        estimatedMinutes: 75,
        energyLevel: 'high',
        recurrence: null,
        subtasks: [],
        attachments: [],
        isPinned: false,
        isFavorite: false,
        order: 4,
        postponeCount: 0,
        reminderMinutesBefore: null,
        completedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: t6,
        title: 'Review monthly budget & utility subscriptions',
        description: '',
        priority: 4,
        status: 'todo',
        projectId: 'inbox',
        sectionId: null,
        tags: ['errand'],
        startDate: null,
        dueDate: tomorrow,
        dueTime: null,
        deadline: null,
        estimatedMinutes: 25,
        energyLevel: 'low',
        recurrence: { frequency: 'nthWeekday', interval: 1, nthWeek: 2, nthWeekday: 2 },
        subtasks: [],
        attachments: [],
        isPinned: false,
        isFavorite: false,
        order: 5,
        postponeCount: 0,
        reminderMinutesBefore: null,
        completedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: t7,
        title: 'Complete morning mobility & 5km run',
        description: '',
        priority: 2,
        status: 'done',
        projectId: projPersonal,
        sectionId: null,
        tags: ['health'],
        startDate: yesterday,
        dueDate: yesterday,
        dueTime: '07:00',
        deadline: null,
        estimatedMinutes: 40,
        energyLevel: 'medium',
        recurrence: null,
        subtasks: [],
        attachments: [],
        isPinned: false,
        isFavorite: false,
        order: 6,
        postponeCount: 0,
        reminderMinutesBefore: null,
        completedAt: new Date(Date.now() - 86400000).toISOString(),
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    timeBlocks: [
      {
        id: '44444444-4444-4444-8444-444444444401',
        taskId: t1,
        title: 'Finalize Q4 architecture proposal & API spec',
        date: today,
        startMinutes: 9 * 60 + 30,
        durationMinutes: 90,
        color: '#4f46e5',
        completed: false,
        createdAt: nowIso,
      },
      {
        id: '44444444-4444-4444-8444-444444444402',
        taskId: t3,
        title: 'Clear client feedback emails & Slack threads',
        date: today,
        startMinutes: 15 * 60,
        durationMinutes: 30,
        color: '#0ea5e9',
        completed: false,
        createdAt: nowIso,
      },
    ],
    habits: [
      {
        id: '55555555-5555-4555-8555-555555555501',
        name: 'Deep Work (60m)',
        description: 'Zero-notification focused block before noon',
        frequency: 'daily',
        targetPerWeek: 5,
        color: '#4f46e5',
        icon: 'brain',
        completions: {
          [addDays(today, -6)]: true,
          [addDays(today, -5)]: true,
          [addDays(today, -3)]: true,
          [addDays(today, -2)]: true,
          [yesterday]: true,
        },
        createdAt: nowIso,
      },
      {
        id: '55555555-5555-4555-8555-555555555502',
        name: 'Hydrate & Move',
        description: '20 min walk or stretch break',
        frequency: 'daily',
        targetPerWeek: 7,
        color: '#10b981',
        icon: 'footprints',
        completions: {
          [addDays(today, -4)]: true,
          [addDays(today, -3)]: true,
          [addDays(today, -2)]: true,
          [yesterday]: true,
          [today]: true,
        },
        createdAt: nowIso,
      },
    ],
    goals: [
      {
        id: '66666666-6666-4666-8666-666666666601',
        title: 'Ship Cadence v1.0 Launch',
        description: 'Complete architecture, demo deck, and launch QA.',
        targetDate: addDays(today, 14),
        linkedProjectId: projWork,
        linkedTaskIds: [t1, t5],
        manualProgress: 40,
        useAutoProgress: true,
        status: 'active',
        color: '#4f46e5',
        createdAt: nowIso,
      },
    ],
    focusSessions: [
      {
        id: '77777777-7777-4777-8777-777777777701',
        taskId: t1,
        mode: 'work',
        durationMinutes: 25,
        startedAt: new Date(Date.now() - 86400000).toISOString(),
        completedAt: new Date(Date.now() - 86400000 + 25 * 60000).toISOString(),
      },
      {
        id: '77777777-7777-4777-8777-777777777702',
        taskId: t7,
        mode: 'work',
        durationMinutes: 25,
        startedAt: new Date(Date.now() - 2 * 86400000).toISOString(),
        completedAt: new Date(Date.now() - 2 * 86400000 + 25 * 60000).toISOString(),
      },
    ],
    notifications: [
      {
        id: '88888888-8888-4888-8888-888888888801',
        title: 'AI Neglect Alert',
        message: '"Schedule dental checkup & pick up groceries" has been postponed 3 times.',
        type: 'nudge',
        taskId: t4,
        read: false,
        createdAt: nowIso,
      },
    ],
    notes: [],
    preferences: {
      ...getDefaultPreferences(),
      onboardingCompleted,
    },
  };
}
