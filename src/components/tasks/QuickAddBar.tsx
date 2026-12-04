import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Clock,
  Folder,
  Hash,
  Loader2,
  Plus,
  Repeat,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { aiService } from '../../services/ai/AIService';
import { useAppStore } from '../../store/useAppStore';
import type { TaskSuggestions } from '../../types/ai';
import { formatFriendlyDate } from '../../utils/dates';
import { parseNaturalLanguageTask } from '../../utils/nlParser';
import { describeRecurrence } from '../../utils/recurrence';
import { PriorityBadge } from '../common/PriorityBadge';

interface QuickAddBarProps {
  defaultProjectId?: string;
  defaultDueDate?: string | null;
  onOpenBrainDump?: () => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

export const QuickAddBar: React.FC<QuickAddBarProps> = ({
  defaultProjectId = 'inbox',
  defaultDueDate = null,
  onOpenBrainDump,
  inputRef,
}) => {
  const { snapshot, aiSettings, createTask, pushToast } = useAppStore();
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiMeta, setAiMeta] = useState<{
    suggestions: TaskSuggestions;
    provider: string;
    fallbackReason?: string;
  } | null>(null);

  const liveParsed = useMemo(() => {
    if (!text.trim()) return null;
    return parseNaturalLanguageTask(text);
  }, [text]);

  const matchedProject = useMemo(() => {
    if (!liveParsed?.projectHint) return null;
    return snapshot.projects.find(
      (p) => !p.isFolder && p.name.toLowerCase().includes(liveParsed.projectHint!.toLowerCase())
    );
  }, [liveParsed, snapshot.projects]);

  const handleAISuggest = async () => {
    if (!text.trim() || aiLoading) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await aiService.suggestTaskMetadata(text, '', snapshot.projects, aiSettings);
      setAiMeta({
        suggestions: res.data,
        provider: res.providerUsed,
        fallbackReason: res.fallbackReason,
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI suggestion failed');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || submitting) return;
    setSubmitting(true);
    try {
      const parsed = parseNaturalLanguageTask(text);
      const sug = aiMeta?.suggestions;
      const targetProjectId =
        matchedProject?.id ||
        sug?.suggestedProjectId ||
        defaultProjectId;

      const mergedTags = Array.from(new Set([...parsed.tags, ...(sug?.tags ?? [])]));
      const finalPriority = parsed.priority !== 4 ? parsed.priority : sug?.priority ?? 4;

      await createTask({
        title: parsed.title,
        priority: finalPriority,
        dueDate: parsed.dueDate ?? defaultDueDate,
        dueTime: parsed.dueTime,
        deadline: parsed.deadline,
        tags: mergedTags,
        projectId: targetProjectId,
        estimatedMinutes: sug?.estimatedMinutes ?? parsed.estimatedMinutes,
        energyLevel: sug?.energyLevel ?? parsed.energyLevel,
        recurrence: parsed.recurrence,
      });

      setText('');
      setAiMeta(null);
      setAiError(null);
      pushToast(`Added "${parsed.title}"`, true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-[var(--shadow-card)]">
      <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1 flex items-center gap-2">
          <Plus className="h-4 w-4 shrink-0 text-[var(--accent)]" />
          <input
            ref={inputRef}
            type="text"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (aiMeta) setAiMeta(null);
            }}
            placeholder='Quick add: "Submit DBMS assignment tomorrow 6pm, high priority, #college"'
            aria-label="Natural language task quick add"
            className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {text.trim() && (
            <button
              type="button"
              onClick={handleAISuggest}
              disabled={aiLoading}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition disabled:opacity-50"
              title="AI auto-suggest priority, project, duration & best time"
            >
              {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />}
              Auto-suggest
            </button>
          )}
          {onOpenBrainDump && (
            <button
              type="button"
              onClick={onOpenBrainDump}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition"
              title="Convert multi-task paragraph into structured tasks"
            >
              <Wand2 className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span className="hidden sm:inline">Brain Dump</span>
            </button>
          )}
          <button
            type="submit"
            disabled={!text.trim() || submitting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] transition disabled:opacity-45"
          >
            Add Task
          </button>
        </div>
      </form>

      {/* Live NL Parse Preview */}
      {liveParsed && (
        <div
          className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-2 text-xs"
          aria-live="polite"
        >
          <span className="font-medium text-[var(--text-muted)]">Preview:</span>
          <span className="font-semibold text-[var(--text-primary)]">"{liveParsed.title}"</span>
          <PriorityBadge
            priority={
              liveParsed.priority !== 4
                ? liveParsed.priority
                : aiMeta?.suggestions.priority ?? 4
            }
            compact
          />
          {(liveParsed.dueDate || defaultDueDate) && (
            <span className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-[var(--text-secondary)]">
              <Calendar className="h-3 w-3 text-[var(--accent)]" />
              {formatFriendlyDate(liveParsed.dueDate ?? defaultDueDate)}
              {liveParsed.dueTime ? ` at ${liveParsed.dueTime}` : ''}
            </span>
          )}
          <span className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-[var(--text-secondary)]">
            <Clock className="h-3 w-3" />
            ~{aiMeta?.suggestions.estimatedMinutes ?? liveParsed.estimatedMinutes}m
          </span>
          {liveParsed.recurrence && (
            <span className="inline-flex items-center gap-1 rounded-md bg-purple-500/12 px-2 py-0.5 text-purple-600 dark:text-purple-300">
              <Repeat className="h-3 w-3" />
              {describeRecurrence(liveParsed.recurrence)}
            </span>
          )}
          {(matchedProject || aiMeta?.suggestions.suggestedProjectId) && (
            <span className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[var(--accent)]">
              <Folder className="h-3 w-3" />
              {matchedProject?.name ??
                snapshot.projects.find((p) => p.id === aiMeta?.suggestions.suggestedProjectId)?.name}
            </span>
          )}
          {Array.from(new Set([...liveParsed.tags, ...(aiMeta?.suggestions.tags ?? [])])).map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-0.5 rounded-md bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[var(--text-secondary)]"
            >
              <Hash className="h-2.5 w-2.5" />
              {tag}
            </span>
          ))}
          {aiMeta?.suggestions.bestTimeWindow && (
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/12 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">
              <Sparkles className="h-3 w-3" />
              Best: {aiMeta.suggestions.bestTimeWindow}
            </span>
          )}
        </div>
      )}

      {aiError && (
        <p className="mt-2 text-xs text-red-500">{aiError}</p>
      )}
    </div>
  );
};
