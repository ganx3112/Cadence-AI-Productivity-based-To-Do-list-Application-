import type {
  AIChatMessage,
  AIProviderType,
  DailyPlanResult,
  ParsedTaskFields,
  ProductivityInsightsReport,
  ProposedTaskAction,
  RescheduleProposal,
  TaskSuggestions,
} from '../../types/ai';
import type {
  FocusSession,
  Goal,
  Habit,
  Project,
  Task,
  TimeBlock,
  UserPreferences,
} from '../../types/domain';

export interface WorkspaceAIContext {
  tasks: Task[];
  projects: Project[];
  timeBlocks: TimeBlock[];
  habits: Habit[];
  goals: Goal[];
  focusSessions: FocusSession[];
  preferences: UserPreferences;
  todayKey: string;
}

export interface ChatResponsePayload {
  reply: string;
  proposedActions: ProposedTaskAction[];
}

export interface IAIProvider {
  readonly id: AIProviderType;
  parseNaturalLanguage(input: string, projects: Project[]): Promise<ParsedTaskFields>;
  parseBrainDump(paragraph: string, projects: Project[]): Promise<ParsedTaskFields[]>;
  suggestTaskMetadata(
    title: string,
    description: string,
    projects: Project[]
  ): Promise<TaskSuggestions>;
  breakDownTask(task: Pick<Task, 'title' | 'description' | 'estimatedMinutes'>): Promise<string[]>;
  generateDailyPlan(
    tasks: Task[],
    existingBlocks: TimeBlock[],
    prefs: UserPreferences,
    dateKey: string
  ): Promise<DailyPlanResult>;
  smartReschedule(
    scenario: string,
    tasks: Task[],
    existingBlocks: TimeBlock[],
    prefs: UserPreferences,
    todayKey: string
  ): Promise<RescheduleProposal>;
  chatWithAssistant(
    message: string,
    history: AIChatMessage[],
    context: WorkspaceAIContext
  ): Promise<ChatResponsePayload>;
  generateInsightsReport(context: WorkspaceAIContext): Promise<ProductivityInsightsReport>;
}
