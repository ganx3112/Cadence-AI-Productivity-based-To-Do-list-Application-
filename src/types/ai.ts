import type { EnergyLevel, Priority, RecurrenceRule, Task } from './domain';

export type AIProviderType = 'heuristic' | 'ollama' | 'gemini';

export interface AISettings {
  preferredProvider: AIProviderType;
  ollamaUrl: string;
  ollamaModel: string;
  geminiApiKey: string;
  geminiModel: string;
  autoSuggestOnNewTask: boolean;
}

export interface AIResult<T> {
  data: T;
  providerUsed: AIProviderType;
  fallbackReason?: string;
  latencyMs: number;
}

export interface ParsedTaskFields {
  title: string;
  priority: Priority;
  dueDate: string | null;
  dueTime: string | null;
  deadline: string | null;
  tags: string[];
  projectHint: string | null;
  estimatedMinutes: number;
  energyLevel: EnergyLevel;
  recurrence: RecurrenceRule | null;
  confidence: number;
}

export interface TaskSuggestions {
  priority: Priority;
  estimatedMinutes: number;
  energyLevel: EnergyLevel;
  tags: string[];
  suggestedProjectId: string | null;
  bestTimeWindow: string;
  rationale: string;
}

export interface ScheduledSlot {
  taskId: string;
  taskTitle: string;
  date: string; // YYYY-MM-DD
  startMinutes: number;
  durationMinutes: number;
  reason: string;
}

export interface DailyPlanResult {
  summary: string;
  slots: ScheduledSlot[];
  unscheduledTaskIds: string[];
  tips: string[];
}

export interface ScheduleDiffItem {
  taskId: string;
  taskTitle: string;
  beforeDate: string | null;
  beforeTime: string | null;
  afterDate: string;
  afterTime: string;
  estimatedMinutes: number;
  reason: string;
}

export interface RescheduleProposal {
  scenarioSummary: string;
  changes: ScheduleDiffItem[];
  droppedOrDeferredIds: string[];
  advice: string;
}

export interface AINudge {
  id: string;
  severity: 'info' | 'warning' | 'urgent';
  title: string;
  message: string;
  taskId?: string;
  suggestedAction: 'reschedule_today' | 'break_down' | 'archive_or_drop' | 'schedule_block';
}

export interface ProposedTaskAction {
  id: string;
  type: 'create_task' | 'complete_task' | 'reschedule_task' | 'update_priority' | 'add_subtasks';
  summary: string;
  payload: Record<string, unknown>;
  applied?: boolean;
  rejected?: boolean;
}

export interface AIChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  providerUsed?: AIProviderType;
  fallbackReason?: string;
  proposedActions?: ProposedTaskAction[];
}

export interface ProductivityInsightsReport {
  headline: string;
  summary: string;
  patterns: string[];
  warnings: string[];
  recommendations: string[];
}
