export type Priority = 1 | 2 | 3 | 4;
export type TaskStatus = 'todo' | 'in_progress' | 'done';
export type EnergyLevel = 'low' | 'medium' | 'high';
export type ViewMode = 'list' | 'board' | 'calendar';

export type RecurrenceFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'nthWeekday';

export interface RecurrenceRule {
  frequency: RecurrenceFrequency;
  interval: number; // every N days/weeks/months/years
  daysOfWeek?: number[]; // 0 = Sun .. 6 = Sat
  nthWeek?: number; // 1..4 or -1 for last
  nthWeekday?: number; // 0..6
  dayOfMonth?: number; // 1..31
  endDate?: string | null; // YYYY-MM-DD
}

export interface Subtask {
  id: string;
  title: string;
  completed: boolean;
  order: number;
}

export interface AttachmentMeta {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  createdAt: string;
}

export interface AttachmentRecord extends AttachmentMeta {
  taskId: string;
  blob: Blob;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  priority: Priority;
  status: TaskStatus;
  projectId: string; // 'inbox' or project uuid
  sectionId: string | null;
  tags: string[];
  startDate: string | null; // YYYY-MM-DD
  dueDate: string | null; // YYYY-MM-DD
  dueTime: string | null; // HH:mm
  deadline: string | null; // YYYY-MM-DD hard deadline
  estimatedMinutes: number;
  energyLevel: EnergyLevel;
  recurrence: RecurrenceRule | null;
  subtasks: Subtask[];
  attachments: AttachmentMeta[];
  isPinned: boolean;
  isFavorite: boolean;
  order: number;
  postponeCount: number;
  reminderMinutesBefore: number | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Project {
  id: string;
  name: string;
  color: string;
  icon: string;
  parentId: string | null;
  isFolder: boolean;
  isFavorite: boolean;
  viewMode: 'list' | 'board';
  order: number;
  createdAt: string;
}

export interface Section {
  id: string;
  projectId: string;
  name: string;
  order: number;
}

export interface Label {
  id: string;
  name: string;
  color: string;
}

export interface FilterRule {
  priorities?: Priority[];
  tags?: string[];
  projectIds?: string[];
  dueRange?: 'today' | 'overdue' | 'upcoming7' | 'nodate' | 'all';
  onlyPinned?: boolean;
  searchText?: string;
}

export interface SavedFilter {
  id: string;
  name: string;
  color: string;
  icon: string;
  rule: FilterRule;
}

export interface TimeBlock {
  id: string;
  taskId: string | null;
  title: string;
  date: string; // YYYY-MM-DD
  startMinutes: number; // 0..1439
  durationMinutes: number; // e.g., 30, 60, 90
  color: string;
  completed: boolean;
  createdAt: string;
}

export interface Habit {
  id: string;
  name: string;
  description: string;
  frequency: 'daily' | 'weekly';
  targetPerWeek: number;
  color: string;
  icon: string;
  completions: Record<string, boolean>; // YYYY-MM-DD -> true
  createdAt: string;
}

export interface Goal {
  id: string;
  title: string;
  description: string;
  targetDate: string | null;
  linkedProjectId: string | null;
  linkedTaskIds: string[];
  manualProgress: number; // 0..100
  useAutoProgress: boolean;
  status: 'active' | 'completed';
  color: string;
  createdAt: string;
}

export interface FocusSession {
  id: string;
  taskId: string | null;
  mode: 'work' | 'short_break' | 'long_break';
  durationMinutes: number;
  startedAt: string;
  completedAt: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: 'reminder' | 'nudge' | 'ai' | 'system';
  taskId: string | null;
  read: boolean;
  createdAt: string;
}

export interface Note {
  id: string;
  title: string;
  body: string;
  color: string;
  tags: string[];
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ThemeMode = 'light' | 'dark' | 'system';
export type ColorThemeId = 'indigo' | 'sage' | 'terracotta' | 'ocean' | 'rose' | 'amber' | 'custom';
export type DensityMode = 'compact' | 'comfortable' | 'spacious';
export type FontSizeMode = 'sm' | 'md' | 'lg';
export type BackgroundStyle = 'clean' | 'mesh' | 'dots' | 'grid';
export type AppIconId = 'midnight_purple' | 'crimson_red' | 'ocean_blue' | 'emerald_green';
export type UserRole = 'school_student' | 'college_student' | 'ceo_employee';
export type UserGender = 'male' | 'female';

export interface UserRoutine {
  primaryStart: string; // School / College / Work start (HH:mm)
  primaryEnd: string;   // School / College / Work end (HH:mm)
  freeStart: string;    // Free Time start (HH:mm)
  freeEnd: string;      // Free Time end (HH:mm)
  studyStart?: string;  // Homework / Assignment start (HH:mm)
  studyEnd?: string;    // Homework / Assignment end (HH:mm)
}

export interface UserProfile {
  name: string;
  avatarUrl: string | null;
  avatarColor: string;
  gender: UserGender | null;
  role: UserRole | null;
  routine: UserRoutine;
  onboardingCompleted: boolean;
}

export interface QuickAddPreferences {
  defaultDueDate: 'none' | 'today' | 'tomorrow';
  defaultPriority: Priority;
  autoDetectDates: boolean;
}

export interface GoogleCalendarEvent {
  id: string;
  summary: string;
  description?: string;
  start: { dateTime?: string; date?: string };
  end: { dateTime?: string; date?: string };
  htmlLink?: string;
}

export interface DashboardWidgetConfig {
  id: 'nudges' | 'today_focus' | 'ai_plan' | 'habits' | 'stats' | 'upcoming';
  label: string;
  visible: boolean;
  order: number;
}

export interface PomodoroSettings {
  workMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  cyclesBeforeLongBreak: number;
  autoStartNext: boolean;
  soundEnabled: boolean;
}

export interface UserPreferences {
  themeMode: ThemeMode;
  colorTheme: ColorThemeId;
  customAccent: string;
  density: DensityMode;
  fontSize: FontSizeMode;
  backgroundStyle: BackgroundStyle;
  reducedMotion: boolean;
  workStartHour: number; // 0..23
  workEndHour: number; // 1..24
  peakEnergyWindow: 'morning' | 'afternoon' | 'evening';
  notificationsEnabled: boolean;
  aiCoachNotificationsEnabled: boolean;
  defaultReminderMinutes: number;
  onboardingCompleted: boolean;
  appIcon: AppIconId;
  startOfWeek: 0 | 1; // 0 = Sun, 1 = Mon
  timeFormat: '12h' | '24h';
  defaultHomeView: 'inbox' | 'calendar' | 'ai' | 'habits' | 'focus';
  showNavLabels: boolean;
  dailyTaskGoal: number;
  googleCalendarSyncEnabled: boolean;
  quickAdd: QuickAddPreferences;
  profile: UserProfile;
  dashboardWidgets: DashboardWidgetConfig[];
  pomodoro: PomodoroSettings;
}

export type ActiveNavView =
  | { kind: 'today' }
  | { kind: 'inbox' }
  | { kind: 'upcoming' }
  | { kind: 'planner'; mode: 'daily' | 'weekly' }
  | { kind: 'calendar' }
  | { kind: 'ai' }
  | { kind: 'project'; projectId: string }
  | { kind: 'filter'; filterId: string }
  | { kind: 'tag'; tag: string }
  | { kind: 'habits' }
  | { kind: 'goals' }
  | { kind: 'focus' }
  | { kind: 'analytics' }
  | { kind: 'settings' }
  | { kind: 'login' };
