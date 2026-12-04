import type {
  AIChatMessage,
  DailyPlanResult,
  ParsedTaskFields,
  ProductivityInsightsReport,
  RescheduleProposal,
  TaskSuggestions,
} from '../../types/ai';
import type { Project, Task, TimeBlock, UserPreferences } from '../../types/domain';
import { createId } from '../../utils/cn';
import type { ChatResponsePayload, IAIProvider, WorkspaceAIContext } from './IAIProvider';
import { buildContextSummary, JSON_INSTRUCTION } from './prompts';

function extractJson<T>(text: string): T {
  const cleaned = text
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}

export class OllamaAIProvider implements IAIProvider {
  readonly id = 'ollama' as const;

  constructor(private baseUrl: string, private model: string) {}

  private async chatJson<T>(systemPrompt: string, userPrompt: string, timeoutMs = 25000): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const url = `${this.baseUrl.replace(/\/+$/, '')}/api/chat`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model: this.model,
          stream: false,
          format: 'json',
          messages: [
            { role: 'system', content: `${systemPrompt}\n${JSON_INSTRUCTION}` },
            { role: 'user', content: userPrompt },
          ],
        }),
      });
      if (!res.ok) {
        throw new Error(`Ollama HTTP ${res.status}: ${await res.text()}`);
      }
      const json = (await res.json()) as { message?: { content?: string } };
      const content = json.message?.content;
      if (!content) throw new Error('Empty response from Ollama');
      return extractJson<T>(content);
    } finally {
      clearTimeout(timer);
    }
  }

  static async listModels(baseUrl: string): Promise<string[]> {
    const res = await fetch(`${baseUrl.replace(/\/+$/, '')}/api/tags`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { models?: Array<{ name: string }> };
    return (data.models ?? []).map((m) => m.name);
  }

  async parseNaturalLanguage(input: string, projects: Project[]): Promise<ParsedTaskFields> {
    const projNames = projects.map((p) => p.name).join(', ');
    return this.chatJson<ParsedTaskFields>(
      'Parse a natural-language to-do item into structured JSON: {title, priority (1-4), dueDate (YYYY-MM-DD|null), dueTime (HH:mm|null), deadline (YYYY-MM-DD|null), tags (string[]), projectHint (string|null), estimatedMinutes (number), energyLevel ("low"|"medium"|"high"), recurrence (null|{frequency,interval}), confidence (0-1)}.',
      `Today is ${new Date().toISOString().slice(0, 10)}. Projects: [${projNames}]. Input: "${input}"`
    );
  }

  async parseBrainDump(paragraph: string, projects: Project[]): Promise<ParsedTaskFields[]> {
    const projNames = projects.map((p) => p.name).join(', ');
    const res = await this.chatJson<{ tasks: ParsedTaskFields[] }>(
      'Extract multiple structured tasks from a messy paragraph. Return JSON: {"tasks": [{title, priority, dueDate, dueTime, deadline, tags, projectHint, estimatedMinutes, energyLevel, recurrence, confidence}]}.',
      `Today is ${new Date().toISOString().slice(0, 10)}. Projects: [${projNames}]. Text:\n${paragraph}`
    );
    return res.tasks ?? [];
  }

  async suggestTaskMetadata(
    title: string,
    description: string,
    projects: Project[]
  ): Promise<TaskSuggestions> {
    const projList = projects.map((p) => `${p.id}:${p.name}`).join(', ');
    return this.chatJson<TaskSuggestions>(
      'Suggest task metadata as JSON: {priority (1-4), estimatedMinutes (number), energyLevel ("low"|"medium"|"high"), tags (string[]), suggestedProjectId (string|null), bestTimeWindow (string), rationale (string)}.',
      `Projects: [${projList}]. Title: "${title}". Description: "${description}"`
    );
  }

  async breakDownTask(
    task: Pick<Task, 'title' | 'description' | 'estimatedMinutes'>
  ): Promise<string[]> {
    const res = await this.chatJson<{ subtasks: string[] }>(
      'Break the task into 3 to 6 concrete, actionable subtasks. Return JSON: {"subtasks": ["step 1", ...]}.',
      `Task: "${task.title}". Details: "${task.description}". Est: ${task.estimatedMinutes}m`
    );
    return res.subtasks ?? [];
  }

  async generateDailyPlan(
    tasks: Task[],
    existingBlocks: TimeBlock[],
    prefs: UserPreferences,
    dateKey: string
  ): Promise<DailyPlanResult> {
    return this.chatJson<DailyPlanResult>(
      'Schedule tasks into open daytime slots without overlapping existingBlocks. Return JSON: {summary, slots: [{taskId, taskTitle, date, startMinutes, durationMinutes, reason}], unscheduledTaskIds: string[], tips: string[]}.',
      JSON.stringify({
        dateKey,
        workHours: [prefs.workStartHour, prefs.workEndHour],
        peakEnergy: prefs.peakEnergyWindow,
        existingBlocks: existingBlocks.filter((b) => b.date === dateKey),
        tasks: tasks
          .filter((t) => t.status !== 'done')
          .slice(0, 20)
          .map((t) => ({
            id: t.id,
            title: t.title,
            priority: t.priority,
            dueDate: t.dueDate,
            estimatedMinutes: t.estimatedMinutes,
            energyLevel: t.energyLevel,
          })),
      })
    );
  }

  async smartReschedule(
    scenario: string,
    tasks: Task[],
    existingBlocks: TimeBlock[],
    prefs: UserPreferences,
    todayKey: string
  ): Promise<RescheduleProposal> {
    return this.chatJson<RescheduleProposal>(
      'Re-plan the user tasks based on the disruption scenario. Return JSON: {scenarioSummary, changes: [{taskId, taskTitle, beforeDate, beforeTime, afterDate, afterTime, estimatedMinutes, reason}], droppedOrDeferredIds: string[], advice: string}.',
      JSON.stringify({
        todayKey,
        scenario,
        workHours: [prefs.workStartHour, prefs.workEndHour],
        existingBlocks: existingBlocks.filter((b) => b.date >= todayKey).slice(0, 15),
        openTasks: tasks
          .filter((t) => t.status !== 'done')
          .slice(0, 20)
          .map((t) => ({
            id: t.id,
            title: t.title,
            priority: t.priority,
            dueDate: t.dueDate,
            dueTime: t.dueTime,
            estimatedMinutes: t.estimatedMinutes,
          })),
      })
    );
  }

  async chatWithAssistant(
    message: string,
    history: AIChatMessage[],
    context: WorkspaceAIContext
  ): Promise<ChatResponsePayload> {
    const res = await this.chatJson<{
      reply: string;
      proposedActions?: Array<{
        type: 'create_task' | 'complete_task' | 'reschedule_task' | 'update_priority' | 'add_subtasks';
        summary: string;
        payload: Record<string, unknown>;
      }>;
    }>(
      'You are Cadence AI Productivity Assistant. Use the workspace context. If the user asks to create, complete, reschedule, or modify tasks, propose structured actions in proposedActions. Return JSON: {reply: string, proposedActions: [{type, summary, payload}]}.',
      `Workspace:\n${buildContextSummary(context)}\n\nRecent conversation:\n${history
        .slice(-4)
        .map((m) => `${m.role}: ${m.content}`)
        .join('\n')}\n\nUser: ${message}`
    );

    return {
      reply: res.reply || 'Done.',
      proposedActions: (res.proposedActions ?? []).map((a) => ({
        id: createId(),
        ...a,
      })),
    };
  }

  async generateInsightsReport(context: WorkspaceAIContext): Promise<ProductivityInsightsReport> {
    return this.chatJson<ProductivityInsightsReport>(
      'Analyze user productivity trends, procrastination (postponeCount), workload, and habits. Return JSON: {headline, summary, patterns: string[], warnings: string[], recommendations: string[]}.',
      buildContextSummary(context)
    );
  }
}
