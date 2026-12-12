import { afterEach, describe, expect, it, vi } from 'vitest';

const mockSupabaseState = vi.hoisted(() => ({
  configured: true,
  invoke: vi.fn(),
}));

vi.mock('../services/supabase', () => ({
  get isSupabaseConfigured() {
    return mockSupabaseState.configured;
  },
  get supabase() {
    return mockSupabaseState.configured
      ? {
          functions: {
            invoke: mockSupabaseState.invoke,
          },
        }
      : null;
  },
}));

import { createSeedWorkspace } from '../data/seedData';
import { AIService, loadAISettings } from '../services/ai/AIService';
import type { AISettings } from '../types/ai';
import { toLocalDateKey } from '../utils/dates';

describe('AIService across all 3 providers + fallback', () => {
  const ai = new AIService();
  const seed = createSeedWorkspace(true);
  const todayKey = toLocalDateKey();

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('generates daily plan, breakdown, smart reschedule diff, and insights with Heuristic provider', async () => {
    const settings: AISettings = {
      preferredProvider: 'heuristic',
      ollamaUrl: 'http://localhost:11434',
      ollamaModel: 'llama3.2',
      geminiModel: 'gemini-3.8-flash',
      autoSuggestOnNewTask: true,
    };

    const plan = await ai.generateDailyPlan(
      seed.tasks,
      seed.timeBlocks,
      seed.preferences,
      todayKey,
      settings
    );
    expect(plan.providerUsed).toBe('heuristic');
    expect(plan.data.slots.length).toBeGreaterThan(0);

    const resched = await ai.smartReschedule(
      'I lost 3 hours today',
      seed.tasks,
      seed.timeBlocks,
      seed.preferences,
      todayKey,
      settings
    );
    expect(resched.providerUsed).toBe('heuristic');
    expect(resched.data.changes.length).toBeGreaterThan(0);

    const breakdown = await ai.breakDownTask(seed.tasks[0], settings);
    expect(breakdown.data.length).toBeGreaterThanOrEqual(3);

    const chat = await ai.chatWithAssistant(
      'Add task Buy notebook tomorrow 4pm p2',
      [],
      {
        tasks: seed.tasks,
        projects: seed.projects,
        timeBlocks: seed.timeBlocks,
        habits: seed.habits,
        goals: seed.goals,
        focusSessions: seed.focusSessions,
        preferences: seed.preferences,
        todayKey,
      },
      settings
    );
    expect(chat.data.proposedActions.length).toBe(1);
    expect(chat.data.proposedActions[0].type).toBe('create_task');

    const insights = await ai.generateInsightsReport(
      {
        tasks: seed.tasks,
        projects: seed.projects,
        timeBlocks: seed.timeBlocks,
        habits: seed.habits,
        goals: seed.goals,
        focusSessions: seed.focusSessions,
        preferences: seed.preferences,
        todayKey,
      },
      settings
    );
    expect(insights.data.headline.length).toBeGreaterThan(5);
  });

  it('uses Ollama when reachable and falls back to Heuristic on network failure', async () => {
    const settings: AISettings = {
      preferredProvider: 'ollama',
      ollamaUrl: 'http://localhost:11434',
      ollamaModel: 'llama3.2',
      geminiModel: 'gemini-3.8-flash',
      autoSuggestOnNewTask: true,
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          message: {
            content: JSON.stringify({ subtasks: ['Step A', 'Step B', 'Step C'] }),
          },
        }),
        { status: 200 }
      )
    );

    const okRes = await ai.breakDownTask(seed.tasks[0], settings);
    expect(okRes.providerUsed).toBe('ollama');
    expect(okRes.data).toEqual(['Step A', 'Step B', 'Step C']);

    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('Connection refused'));
    const fallbackRes = await ai.breakDownTask(seed.tasks[0], settings);
    expect(fallbackRes.providerUsed).toBe('heuristic');
    expect(fallbackRes.fallbackReason).toContain('ollama unavailable');
    expect(fallbackRes.data.length).toBeGreaterThanOrEqual(3);
  });

  it('uses Gemini via consilium-chat Edge Function and falls back to Heuristic on HTTP 429 rate limit', async () => {
    const settings: AISettings = {
      preferredProvider: 'gemini',
      ollamaUrl: 'http://localhost:11434',
      ollamaModel: 'llama3.2',
      geminiModel: 'gemini-3.8-flash',
      autoSuggestOnNewTask: true,
    };

    mockSupabaseState.configured = true;
    mockSupabaseState.invoke.mockReset();
    mockSupabaseState.invoke
      .mockResolvedValueOnce({
        data: {
          candidates: [
            {
              content: {
                parts: [{ text: JSON.stringify({ subtasks: ['G1', 'G2', 'G3'] }) }],
              },
            },
          ],
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { error: 'Gemini rate limit reached (HTTP 429).' },
        error: new Error('Edge HTTP 429'),
      });

    const okRes = await ai.breakDownTask(seed.tasks[0], settings);
    expect(okRes.providerUsed).toBe('gemini');
    expect(okRes.data).toEqual(['G1', 'G2', 'G3']);
    expect(mockSupabaseState.invoke).toHaveBeenCalledWith(
      'consilium-chat',
      expect.objectContaining({
        body: expect.objectContaining({ model: 'gemini-3.8-flash' }),
      })
    );

    const rateLimitRes = await ai.breakDownTask(seed.tasks[0], settings);
    expect(rateLimitRes.providerUsed).toBe('heuristic');
    expect(rateLimitRes.fallbackReason).toContain('rate limit');
  });

  it('falls back to Heuristic when Supabase backend is unavailable and ignores legacy localStorage keys', async () => {
    mockSupabaseState.configured = false;
    localStorage.setItem(
      'cadence_ai_settings',
      JSON.stringify({ preferredProvider: 'gemini', geminiApiKey: 'leaked-legacy-key' })
    );

    const loaded = loadAISettings();
    expect(loaded.preferredProvider).toBe('gemini');
    expect('geminiApiKey' in loaded).toBe(false);

    const res = await ai.breakDownTask(seed.tasks[0], loaded);
    expect(res.providerUsed).toBe('heuristic');
    expect(res.fallbackReason).toContain('not configured');
  });
});
