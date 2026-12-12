import type {
  AIChatMessage,
  AIResult,
  AISettings,
  DailyPlanResult,
  ParsedTaskFields,
  ProductivityInsightsReport,
  RescheduleProposal,
  TaskSuggestions,
} from '../../types/ai';
import type { Project, Task, TimeBlock, UserPreferences } from '../../types/domain';
import { isSupabaseConfigured, supabase } from '../supabase';
import { GeminiAIProvider } from './GeminiAIProvider';
import { HeuristicAIProvider } from './HeuristicAIProvider';
import type { ChatResponsePayload, IAIProvider, WorkspaceAIContext } from './IAIProvider';
import { OllamaAIProvider } from './OllamaAIProvider';

const AI_SETTINGS_KEY = 'cadence_ai_settings';

export function isGeminiConfigured(): boolean {
  return Boolean(isSupabaseConfigured && supabase);
}

export function getDefaultAISettings(): AISettings {
  return {
    preferredProvider: 'heuristic',
    ollamaUrl: import.meta.env.VITE_OLLAMA_URL || 'http://localhost:11434',
    ollamaModel: 'llama3.2',
    geminiModel: 'gemini-3.8-flash',
    autoSuggestOnNewTask: true,
  };
}

export function loadAISettings(): AISettings {
  const defaults = getDefaultAISettings();
  try {
    const raw = localStorage.getItem(AI_SETTINGS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AISettings>;
    return {
      preferredProvider: parsed.preferredProvider ?? defaults.preferredProvider,
      ollamaUrl: parsed.ollamaUrl ?? defaults.ollamaUrl,
      ollamaModel: parsed.ollamaModel ?? defaults.ollamaModel,
      geminiModel: parsed.geminiModel ?? defaults.geminiModel,
      autoSuggestOnNewTask: parsed.autoSuggestOnNewTask ?? defaults.autoSuggestOnNewTask,
    };
  } catch {
    return defaults;
  }
}

export function saveAISettings(settings: AISettings): void {
  const safeSettings: AISettings = {
    preferredProvider: settings.preferredProvider,
    ollamaUrl: settings.ollamaUrl,
    ollamaModel: settings.ollamaModel,
    geminiModel: settings.geminiModel,
    autoSuggestOnNewTask: settings.autoSuggestOnNewTask,
  };
  localStorage.setItem(AI_SETTINGS_KEY, JSON.stringify(safeSettings));
}

export class AIService {
  private heuristic = new HeuristicAIProvider();

  private createPrimaryProvider(settings: AISettings): IAIProvider {
    if (settings.preferredProvider === 'ollama') {
      return new OllamaAIProvider(settings.ollamaUrl, settings.ollamaModel);
    }
    if (settings.preferredProvider === 'gemini' && isGeminiConfigured()) {
      return new GeminiAIProvider(settings.geminiModel);
    }
    return this.heuristic;
  }

  private async runWithFallback<T>(
    settings: AISettings,
    fn: (provider: IAIProvider) => Promise<T>
  ): Promise<AIResult<T>> {
    const start = performance.now();
    const primary = this.createPrimaryProvider(settings);

    if (primary.id === 'heuristic') {
      const data = await fn(this.heuristic);
      return {
        data,
        providerUsed: 'heuristic',
        fallbackReason:
          settings.preferredProvider === 'gemini' && !isGeminiConfigured()
            ? 'Supabase cloud backend is not configured — using Offline Heuristic Engine'
            : undefined,
        latencyMs: Math.round(performance.now() - start),
      };
    }

    try {
      const data = await fn(primary);
      return {
        data,
        providerUsed: primary.id,
        latencyMs: Math.round(performance.now() - start),
      };
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      const data = await fn(this.heuristic);
      return {
        data,
        providerUsed: 'heuristic',
        fallbackReason: `${primary.id} unavailable (${reason}). Fell back to Offline Heuristic Engine.`,
        latencyMs: Math.round(performance.now() - start),
      };
    }
  }

  parseNaturalLanguage(input: string, projects: Project[], settings = loadAISettings()): Promise<AIResult<ParsedTaskFields>> {
    return this.runWithFallback(settings, (p) => p.parseNaturalLanguage(input, projects));
  }

  parseBrainDump(paragraph: string, projects: Project[], settings = loadAISettings()): Promise<AIResult<ParsedTaskFields[]>> {
    return this.runWithFallback(settings, (p) => p.parseBrainDump(paragraph, projects));
  }

  suggestTaskMetadata(
    title: string,
    description: string,
    projects: Project[],
    settings = loadAISettings()
  ): Promise<AIResult<TaskSuggestions>> {
    return this.runWithFallback(settings, (p) => p.suggestTaskMetadata(title, description, projects));
  }

  breakDownTask(
    task: Pick<Task, 'title' | 'description' | 'estimatedMinutes'>,
    settings = loadAISettings()
  ): Promise<AIResult<string[]>> {
    return this.runWithFallback(settings, (p) => p.breakDownTask(task));
  }

  generateDailyPlan(
    tasks: Task[],
    existingBlocks: TimeBlock[],
    prefs: UserPreferences,
    dateKey: string,
    settings = loadAISettings()
  ): Promise<AIResult<DailyPlanResult>> {
    return this.runWithFallback(settings, (p) => p.generateDailyPlan(tasks, existingBlocks, prefs, dateKey));
  }

  smartReschedule(
    scenario: string,
    tasks: Task[],
    existingBlocks: TimeBlock[],
    prefs: UserPreferences,
    todayKey: string,
    settings = loadAISettings()
  ): Promise<AIResult<RescheduleProposal>> {
    return this.runWithFallback(settings, (p) => p.smartReschedule(scenario, tasks, existingBlocks, prefs, todayKey));
  }

  chatWithAssistant(
    message: string,
    history: AIChatMessage[],
    context: WorkspaceAIContext,
    settings = loadAISettings()
  ): Promise<AIResult<ChatResponsePayload>> {
    return this.runWithFallback(settings, (p) => p.chatWithAssistant(message, history, context));
  }

  generateInsightsReport(
    context: WorkspaceAIContext,
    settings = loadAISettings()
  ): Promise<AIResult<ProductivityInsightsReport>> {
    return this.runWithFallback(settings, (p) => p.generateInsightsReport(context));
  }
}

export const aiService = new AIService();
