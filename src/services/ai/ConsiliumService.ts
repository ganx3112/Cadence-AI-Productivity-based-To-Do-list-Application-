import type {
  GoogleCalendarEvent,
  Project,
  Task,
  UserPreferences,
} from '../../types/domain';
import { createId } from '../../utils/cn';
import { resilientFetch } from '../resilientFetch';

export type ConsiliumActionType =
  | 'create_task'
  | 'update_task'
  | 'complete_task'
  | 'reschedule_task'
  | 'delete_task'
  | 'add_subtasks';

export interface ConsiliumAction {
  id: string;
  type: ConsiliumActionType;
  summary: string;
  payload: Record<string, unknown>;
  status?: 'applied' | 'failed';
  error?: string;
}

export interface GrammarCorrection {
  original: string;
  corrected: string;
  note?: string;
  reason?: string;
}

export interface ConsiliumResponse {
  reply: string;
  actions: ConsiliumAction[];
  grammarCorrections: GrammarCorrection[];
  modelUsed: string;
  latencyMs: number;
}

export interface ConsiliumMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  actions?: ConsiliumAction[];
  grammarCorrections?: GrammarCorrection[];
  modelUsed?: string;
}

export interface ConsiliumContext {
  tasks: Task[];
  projects: Project[];
  preferences: UserPreferences;
  googleEvents: GoogleCalendarEvent[];
  todayKey: string;
}

export const GEMINI_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
] as const;
const MAX_HISTORY_MESSAGES = 16;

function getGeminiApiKey(): string {
  return (import.meta.env.VITE_GEMINI_API_KEY ?? '').trim();
}

export function isConsiliumConfigured(): boolean {
  return Boolean(getGeminiApiKey());
}

function buildLiveWorkspaceContext(ctx: ConsiliumContext): string {
  const projectMap = new Map(ctx.projects.map((p) => [p.id, p.name]));

  const inboxAndOpenTasks = ctx.tasks
    .filter((t) => t.status !== 'done')
    .slice(0, 40)
    .map((t) => ({
      id: t.id,
      title: t.title,
      priority: t.priority,
      status: t.status,
      dueDate: t.dueDate,
      dueTime: t.dueTime,
      estimatedMinutes: t.estimatedMinutes,
      project: t.projectId === 'inbox' ? 'Inbox' : projectMap.get(t.projectId) ?? 'Inbox',
      subtasksCount: t.subtasks.length,
      tags: t.tags,
    }));

  const calendarEvents = ctx.googleEvents.slice(0, 20).map((ev) => ({
    summary: ev.summary,
    start: ev.start.dateTime ?? ev.start.date ?? '',
    end: ev.end.dateTime ?? ev.end.date ?? '',
  }));

  const profile = ctx.preferences.profile;

  return JSON.stringify({
    today: ctx.todayKey,
    currentTimeLocal: new Date().toTimeString().slice(0, 5),
    userProfile: {
      name: profile.name || 'User',
      role: profile.role ?? 'general',
      routine: profile.routine,
      dailyTaskGoal: ctx.preferences.dailyTaskGoal,
      peakEnergyWindow: ctx.preferences.peakEnergyWindow,
    },
    projects: ctx.projects.map((p) => ({ id: p.id, name: p.name })),
    openTasks: inboxAndOpenTasks,
    googleCalendarEvents: calendarEvents,
  });
}

function buildConsiliumSystemPrompt(ctx: ConsiliumContext): string {
  return [
    'You are Consilium, the intelligent personal AI assistant & task agent inside Cadence.',
    'You have two seamless capabilities:',
    '1. General-purpose AI assistant (like ChatGPT/Gemini): help with coding (use markdown fenced code blocks ```lang ... ```), college subjects, study notes, writing, brainstorming, explanations, and daily advice.',
    '2. Autonomous Task Agent: when the user asks to create, edit, polish, complete, reschedule, delete, or break down tasks, emit concrete actions in the `actions` array so the app executes them immediately.',
    '',
    'Language, Grammar & Tanglish Rules (STRICT):',
    '1. English Input Rule:',
    '   - Whenever the user writes in English with spelling mistakes, typos, or grammatical errors (e.g., "tommorow mrng", "asignmnt", "i has a meeting"), detect them and populate `grammarCorrections` with `{ "original": string, "corrected": string, "note"?: string }` pairs.',
    '   - Briefly and warmly acknowledge/explain the correction in `reply`.',
    '   - Ensure any created or updated task in `actions` (title, description, subtasks, summary) uses the polished, grammatically proper English.',
    '   - If the English input has no spelling or grammar errors, return `"grammarCorrections": []`.',
    '2. Tanglish Preservation Rule (CRITICAL):',
    '   - Whenever the user writes in Tanglish (Tamil written in English/Latin script or Tamil-English code-mixing, e.g., "nalaki morning 7 mani ku padikanum", "assignment mudikanum", "innaiku evening gym poganum", "notes ready pannanum"):',
    '   - DO NOT flag Tanglish words or phrases as spelling or grammar errors. Return `"grammarCorrections": []` for all Tanglish tokens.',
    '   - DO NOT rewrite or translate Tanglish into textbook English unless the user explicitly asks to translate or convert it into English.',
    '   - Understand the Tanglish intent naturally (dates like "nalaki"/"innaiku", times like "7 mani ku", actions like "padikanum"/"mudikanum") to set accurate `dueDate`, `dueTime`, priority, and subtasks.',
    '   - Reply warmly in natural English or gentle, friendly Tanglish matching the user.',
    '   - Preserve the natural Tanglish wording in `actions` task titles and descriptions unless English translation was explicitly requested.',
    '',
    'Available action types for `actions`:',
    '- `create_task`: payload `{ title, description?, priority? (1-4), dueDate? ("YYYY-MM-DD"|null), dueTime? ("HH:mm"|null), estimatedMinutes?, tags?, subtasks?: string[], projectId? }`',
    '- `update_task`: payload `{ taskId, title?, description?, priority?, dueDate?, dueTime?, estimatedMinutes?, tags? }`',
    '- `complete_task`: payload `{ taskId }`',
    '- `reschedule_task`: payload `{ taskId, dueDate ("YYYY-MM-DD"), dueTime? ("HH:mm"|null) }`',
    '- `delete_task`: payload `{ taskId }`',
    '- `add_subtasks`: payload `{ taskId, subtasks: string[] }`',
    '',
    'Always match `taskId` against `openTasks` in the live workspace context below when modifying existing tasks.',
    'For pure general-knowledge, coding, or study questions with no task operations, return `"actions": []` and `"grammarCorrections": []`.',
    'Respond ONLY with valid JSON matching:',
    '{ "reply": string (Markdown supported), "actions": Array<{ "type": string, "summary": string, "payload": object }>, "grammarCorrections": Array<{ "original": string, "corrected": string, "note"?: string }> }',
    '',
    `Live Workspace Context:\n${buildLiveWorkspaceContext(ctx)}`,
  ].join('\n');
}

interface RawGeminiJson {
  reply?: string;
  actions?: Array<{
    type?: string;
    summary?: string;
    payload?: Record<string, unknown>;
  }>;
  grammarCorrections?: Array<{
    original?: string;
    corrected?: string;
    note?: string;
    reason?: string;
  }>;
}

const VALID_ACTION_TYPES = new Set<ConsiliumActionType>([
  'create_task',
  'update_task',
  'complete_task',
  'reschedule_task',
  'delete_task',
  'add_subtasks',
]);

const STRONG_TANGLISH_PATTERN =
  /\b(?:nalaki|nalaiku|nalaikku|naalaiku|naalaikku|innaiku|innaikku|iniki|inikki|inniku|nethu|neththu|kaalaila|kalaila|madhiyam|saayangaalam|sayangalam|raathiri|rathiri|ippo|appo|eppo|apram|appram|apparam|seekiram|sekiram|seekirama|marakkama|marakama|maniku|manikku|kandippa|kandipa|nichayama|konjam|romba|neraya|naraya|neenga|namma|namakku|enakku|enaku|unakku|unaku|avanga|veetuku|veetukku|veetla|kadaiku|kadaikku|saapadu|sapadu|nandri|vanakkam|vendam|vendaam|venum|venuma|pothum|podhum|aamaa|illai|thaan|dhaan|mattum|kooda|kitta|kitte|munnadi|pinnadi|pakathula|pakkathula|pakkathila|madhiri|mathiri|ellam|ellaam|ellame|padikanum|padikkanum|padichitu|padichen|padikiren|padikuren|padikalam|mudikanum|mudikkanum|mudichitu|mudichen|mudichiten|mudikiren|mudikuren|mudiyum|mudiyala|mudiyathu|mudiyadhu|poganum|pogalam|poren|porom|poitu|poiten|varanum|varalam|varuven|vandhen|vandhuten|vandhachu|varuvenga|pannanum|pannanuma|pannunga|pannen|panniten|pannitu|panren|pandren|pannalam|pannikalam|panrathu|vaanganum|vanganum|vaanginen|vaangiten|vanguren|kudukanum|kudukkanum|kudunga|kuduthen|kuduthuten|edukanum|edukkanum|edunga|eduthen|eduthuten|sollanum|sollunga|sonnen|solliten|solren|kekanum|kekkanum|kelunga|ketten|paakanum|pakanum|parunga|paathen|pathen|paarkalam|parkalam|sapdanum|saapdanum|saptiya|saaptiya|sapten|saapten|saptu|saaptu|ezhudhanum|eludhanum|eluthanum|ezhudhunen|thoonganum|thunganum|thoonginen|kulikanum|kulikkanum|kulichu|podanum|podunga|potten|vekanum|vekkanum|vainga|vechen|pidikanum|pidikkanum|pidichu|anuppanum|anupanum|anuppu|anupinen|anupichen|theriyum|theriyala|theriyathu|theriyadhu|puriyum|puriyala|puriyathu|puriyadhu|iruku|irukku|irukum|irukkum|iruken|irukken|irukom|iruka|irukka|irukanga|irundhuchu|irunthuchu|aagala|aayiduchu|aiduchu|kedaikum|kedaikuma|kedachuthu|seiyanum|seiyyanum|seiyalam|senjen|seiren|vilaiyadanum|vilayadanum|velayadanum|nadakanum|nadakkanum|utkaranum|okkaranum|pesanum|pesunga|pesinen|pesalam|kaatanum|kaatunga|maathanum|maathunga|suthanum|thudachanum|kazhuvanum|kaluvanum)\b/i;

const TANGLISH_TIME_KU_PATTERN = /\b\d{1,2}(?::\d{2})?\s*(?:am|pm|mani)?\s*ku\b/i;
const TANGLISH_MANI_KU_PATTERN = /\bmani\s*(?:ku|kku)\b/i;
const TANGLISH_OBLIGATION_SUFFIX_PATTERN =
  /\b[a-z]{3,}(?:kanum|ganum|danum|tanum|panum|nanum|yanum|ranum|lanum|vanum|sanum|zhanum)\b/i;
const ENGLISH_ANUM_EXCEPTIONS = new Set([
  'tympanum',
  'laudanum',
  'solanum',
  'galbanum',
  'arcanum',
  'origanum',
]);

const SUPPORTING_TANGLISH_PATTERN =
  /\b(?:ku|kku|ukku|uku|oda|yoda|dhan|nnu|nu|la|ah|naan|naa|seri|illa|da|di|anna|akka|amma|appa|thambi|machan|machi|pannu|panni|poga|vara|sollu|paaru|kelu|podu|eduthu|varen)\b/g;

const EXPLICIT_ENGLISH_CORRECTION_PATTERN =
  /\b(?:translate\b.*\benglish|in(?:to)?\s+(?:proper\s+|good\s+|correct\s+)?english|english\s+(?:translation|version)|fix\s+(?:my\s+)?(?:grammar|spelling|english)|correct\s+(?:my\s+)?(?:grammar|spelling|english)|check\s+(?:my\s+)?grammar|rewrite\s+in\s+english|convert\s+to\s+english)\b/i;

/**
 * Deterministically detects whether text contains Tanglish (Tamil written in Latin script).
 */
export function isTanglishText(text: string): boolean {
  const normalized = text.trim();
  if (!normalized) return false;

  if (
    STRONG_TANGLISH_PATTERN.test(normalized) ||
    TANGLISH_TIME_KU_PATTERN.test(normalized) ||
    TANGLISH_MANI_KU_PATTERN.test(normalized)
  ) {
    return true;
  }

  const obligationMatches = normalized.match(
    new RegExp(TANGLISH_OBLIGATION_SUFFIX_PATTERN.source, 'gi')
  );
  if (
    obligationMatches?.some((word) => !ENGLISH_ANUM_EXCEPTIONS.has(word.toLowerCase()))
  ) {
    return true;
  }

  const supportingMatches = normalized.toLowerCase().match(SUPPORTING_TANGLISH_PATTERN);
  if (supportingMatches && new Set(supportingMatches).size >= 2) {
    return true;
  }

  return false;
}

function hasExplicitEnglishCorrectionRequest(text?: string): boolean {
  if (!text) return false;
  return EXPLICIT_ENGLISH_CORRECTION_PATTERN.test(text);
}

function extractJsonCandidate(rawText: string): RawGeminiJson | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  const tryParseObject = (candidate: string): RawGeminiJson | null => {
    try {
      const parsed = JSON.parse(candidate) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as RawGeminiJson;
      }
      return null;
    } catch {
      return null;
    }
  };

  // 1. Direct raw JSON
  const direct = tryParseObject(trimmed);
  if (direct) return direct;

  // 2. Markdown-fenced JSON block (```json ... ``` or ``` ... ```)
  const fenceRegex = /```(?:json)?\s*([\s\S]*?)```/gi;
  let fenceMatch: RegExpExecArray | null;
  while ((fenceMatch = fenceRegex.exec(trimmed)) !== null) {
    const inside = fenceMatch[1]?.trim();
    if (!inside) continue;
    const parsedFence = tryParseObject(inside);
    if (parsedFence) return parsedFence;
  }

  // 3. Embedded JSON object within prose
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const embedded = tryParseObject(trimmed.slice(firstBrace, lastBrace + 1));
    if (embedded) return embedded;
  }

  return null;
}

/**
 * Parses Gemini's raw Consilium output (raw JSON, fenced JSON, embedded JSON, or plain prose fallback)
 * and strips any false-positive grammar corrections on Tanglish inputs unless explicitly requested.
 */
export function parseConsiliumResponse(
  rawText: string,
  originalUserInput?: string
): {
  reply: string;
  actions: ConsiliumAction[];
  grammarCorrections: GrammarCorrection[];
} {
  const parsed = extractJsonCandidate(rawText);
  if (!parsed) {
    return {
      reply: rawText.trim() || 'I could not format a structured reply, please try again.',
      actions: [],
      grammarCorrections: [],
    };
  }

  const actions: ConsiliumAction[] = (Array.isArray(parsed.actions) ? parsed.actions : [])
    .filter(
      (a): a is { type: ConsiliumActionType; summary?: string; payload?: Record<string, unknown> } =>
        Boolean(
          a &&
            typeof a.type === 'string' &&
            VALID_ACTION_TYPES.has(a.type as ConsiliumActionType)
        )
    )
    .map((a) => ({
      id: createId(),
      type: a.type,
      summary: typeof a.summary === 'string' && a.summary.trim() ? a.summary.trim() : a.type,
      payload: a.payload && typeof a.payload === 'object' && !Array.isArray(a.payload) ? a.payload : {},
    }));

  const reply =
    typeof parsed.reply === 'string' && parsed.reply.trim()
      ? parsed.reply.trim()
      : actions.length > 0
        ? 'Done.'
        : rawText.trim() || 'Done.';

  const allowTanglishCorrection = hasExplicitEnglishCorrectionRequest(originalUserInput);
  const inputIsTanglish =
    Boolean(originalUserInput && isTanglishText(originalUserInput)) && !allowTanglishCorrection;

  const grammarCorrections: GrammarCorrection[] = (
    Array.isArray(parsed.grammarCorrections) ? parsed.grammarCorrections : []
  )
    .filter(
      (g): g is { original: string; corrected: string; note?: string; reason?: string } =>
        Boolean(
          g &&
            typeof g.original === 'string' &&
            typeof g.corrected === 'string' &&
            g.original.trim().length > 0 &&
            g.corrected.trim().length > 0 &&
            g.original.trim().toLowerCase() !== g.corrected.trim().toLowerCase()
        )
    )
    .filter((g) => {
      if (allowTanglishCorrection) return true;
      if (inputIsTanglish) return false;
      return !isTanglishText(g.original);
    })
    .map((g) => {
      const noteText =
        typeof g.note === 'string' && g.note.trim()
          ? g.note.trim()
          : typeof g.reason === 'string' && g.reason.trim()
            ? g.reason.trim()
            : undefined;
      return {
        original: g.original.trim(),
        corrected: g.corrected.trim(),
        ...(noteText ? { note: noteText, reason: noteText } : {}),
      };
    });

  return { reply, actions, grammarCorrections };
}

async function callGeminiModel(
  model: string,
  apiKey: string,
  systemPrompt: string,
  contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>
): Promise<string> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 30000);

  try {
    const cleanModel = model.trim().replace(/^models\//i, '');
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      cleanModel
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await resilientFetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        contents,
        generationConfig: {
          temperature: 0.4,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (res.status === 429) {
      throw new Error('Gemini rate limit reached (HTTP 429). Please wait a moment and retry.');
    }
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(`Gemini HTTP ${res.status}: ${errBody.slice(0, 180)}`);
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new Error(`Empty response from ${model}`);
    }
    return text;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Sends a multi-turn conversation message to Gemini with full live Cadence workspace context.
 */
export async function sendConsiliumMessage(
  message: string,
  history: ConsiliumMessage[],
  context: ConsiliumContext
): Promise<ConsiliumResponse> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error(
      'VITE_GEMINI_API_KEY is missing. Add it to your environment to use Consilium.'
    );
  }

  const start = performance.now();
  const systemPrompt = buildConsiliumSystemPrompt(context);

  const recentHistory = history.slice(-MAX_HISTORY_MESSAGES).map((msg) => ({
    role: (msg.role === 'assistant' ? 'model' : 'user') as 'user' | 'model',
    parts: [{ text: msg.content }],
  }));

  const contents = [
    ...recentHistory,
    { role: 'user' as const, parts: [{ text: message }] },
  ];

  let lastError: unknown = null;
  for (const model of GEMINI_MODELS) {
    try {
      const rawText = await callGeminiModel(model, apiKey, systemPrompt, contents);
      const parsed = parseConsiliumResponse(rawText, message);
      return {
        ...parsed,
        modelUsed: model,
        latencyMs: Math.round(performance.now() - start),
      };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Unable to reach Consilium AI right now.');
}
