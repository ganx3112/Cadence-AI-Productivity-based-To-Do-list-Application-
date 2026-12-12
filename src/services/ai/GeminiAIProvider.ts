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

export class GeminiAIProvider implements IAIProvider {
  readonly id = 'gemini' as const;

  constructor(private model = 'gemini-3.8-flash') {}

  private getApiKey(): string {
    return (import.meta.env.VITE_GEMINI_API_KEY ?? '').trim();
  }

  private async generateJson<T>(systemPrompt: string, userPrompt: string, timeoutMs = 20000): Promise<T> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error('Gemini API key is not configured.');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const cleanModel = this.model.trim().replace(/^models\//i, '');
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        cleanModel
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: `${systemPrompt}\n${JSON_INSTRUCTION}` }],
          },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
          },
        }),
      });

      if (res.status === 429) {
        throw new Error('Gemini free-tier rate limit reached (HTTP 429).');
      }
      if (!res.ok) {
        const errBody = await res.text();
        throw new Error(`Gemini HTTP ${res.status}: ${errBody.slice(0, 180)}`);
      }

      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) throw new Error('Empty response from Gemini');
      return extractJson<T>(text);
    } finally {
      clearTimeout(timer);
    }
  }

  async parseNaturalLanguage(input: string, projects: Project[]): Promise<ParsedTaskFields> {
    const projNames = projects.map((p) => p.name).join(', ');
    return this.generateJson<ParsedTaskFields>(
      'Parse a natural-language to-do item into structured JSON: {title, priority (1-4), dueDate (YYYY-MM-DD|null), dueTime (HH:mm|null), deadline (YYYY-MM-DD|null), tags (string[]), projectHint (string|null), estimatedMinutes (number), energyLevel ("low"|"medium"|"high"), recurrence (null|{frequency,interval}), confidence (0-1)}.',
      `Today is ${new Date().toISOString().slice(0, 10)}. Projects: [${projNames}]. Input: "${input}"`
    );
  }

  async parseBrainDump(paragraph: string, projects: Project[]): Promise<ParsedTaskFields[]> {
    const projNames = projects.map((p) => p.name).join(', ');
    const res = await this.generateJson<{ tasks: ParsedTaskFields[] }>(
      'Convert the paragraph or vague instructions into concrete structured tasks. Return JSON: {"tasks": [{title, priority, dueDate, dueTime, deadline, tags, projectHint, estimatedMinutes, energyLevel, recurrence, confidence}]}.',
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
    return this.generateJson<TaskSuggestions>(
      'Suggest task metadata as JSON: {priority (1-4), estimatedMinutes (number), energyLevel ("low"|"medium"|"high"), tags (string[]), suggestedProjectId (string|null), bestTimeWindow (string), rationale (string)}.',
      `Projects: [${projList}]. Title: "${title}". Description: "${description}"`
    );
  }

  async breakDownTask(
    task: Pick<Task, 'title' | 'description' | 'estimatedMinutes'>
  ): Promise<string[]> {
    const res = await this.generateJson<{ subtasks: string[] }>(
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
    return this.generateJson<DailyPlanResult>(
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
    return this.generateJson<RescheduleProposal>(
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
    const res = await this.generateJson<{
      reply: string;
      proposedActions?: Array<{
        type: 'create_task' | 'complete_task' | 'reschedule_task' | 'update_priority' | 'add_subtasks';
        summary: string;
        payload: Record<string, unknown>;
      }>;
    }>(
      'You are Cadence AI Productivity Assistant. Use workspace context. Propose concrete task changes in proposedActions when appropriate (create_task, complete_task, reschedule_task, update_priority, add_subtasks). Return JSON: {reply: string, proposedActions: [{type, summary, payload}]}.',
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
    return this.generateJson<ProductivityInsightsReport>(
      'Analyze productivity trends, procrastination (postponeCount), workload, and habits. Return JSON: {headline, summary, patterns: string[], warnings: string[], recommendations: string[]}.',
      buildContextSummary(context)
    );
  }
}
