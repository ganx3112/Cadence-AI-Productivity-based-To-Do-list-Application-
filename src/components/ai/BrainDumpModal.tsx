import React, { useState } from 'react';
import { AlertCircle, Check, Loader2, Sparkles, Wand2 } from 'lucide-react';
import { aiService } from '../../services/ai/AIService';
import { useAppStore } from '../../store/useAppStore';
import type { ParsedTaskFields } from '../../types/ai';
import { formatFriendlyDate } from '../../utils/dates';
import { Modal } from '../common/Modal';
import { PriorityBadge } from '../common/PriorityBadge';

interface BrainDumpModalProps {
  open: boolean;
  onClose: () => void;
}

export const BrainDumpModal: React.FC<BrainDumpModalProps> = ({ open, onClose }) => {
  const { snapshot, aiSettings, createTask, pushToast } = useAppStore();
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [parsed, setParsed] = useState<Array<ParsedTaskFields & { selected: boolean }>>([]);
  const [providerInfo, setProviderInfo] = useState<{ used: string; fallback?: string } | null>(null);

  const handleAnalyze = async () => {
    if (!input.trim() || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await aiService.parseBrainDump(input, snapshot.projects, aiSettings);
      setParsed(res.data.map((t) => ({ ...t, selected: true })));
      setProviderInfo({ used: res.providerUsed, fallback: res.fallbackReason });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse paragraph');
    } finally {
      setLoading(false);
    }
  };

  const handleImport = async () => {
    const chosen = parsed.filter((t) => t.selected);
    for (const item of chosen) {
      const proj = item.projectHint
        ? snapshot.projects.find(
            (p) => !p.isFolder && p.name.toLowerCase().includes(item.projectHint!.toLowerCase())
          )
        : undefined;
      await createTask({
        title: item.title,
        priority: item.priority,
        dueDate: item.dueDate,
        dueTime: item.dueTime,
        deadline: item.deadline,
        tags: item.tags,
        projectId: proj?.id ?? 'inbox',
        estimatedMinutes: item.estimatedMinutes,
        energyLevel: item.energyLevel,
        recurrence: item.recurrence,
      });
    }
    pushToast(`Created ${chosen.length} structured task(s)`, true);
    setInput('');
    setParsed([]);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="AI Brain Dump to Structured Tasks"
      subtitle="Paste messy notes, a paragraph, or vague goals — Cadence extracts actionable tasks with priorities, dates & tags."
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        <textarea
          rows={5}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Example: Tomorrow I need to submit my OS lab report by 5pm high priority #college. Also buy coffee beans, schedule dentist appointment next Tuesday, and spend 1 hour preparing demo slides."
          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
        />

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[var(--text-muted)]">
            Active AI: <strong className="uppercase">{aiSettings.preferredProvider}</strong>
          </span>
          <button
            type="button"
            onClick={handleAnalyze}
            disabled={!input.trim() || loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
            Extract Tasks
          </button>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-500">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        {providerInfo && (
          <div className="rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-secondary)]">
            Parsed via <strong className="uppercase text-[var(--accent)]">{providerInfo.used}</strong>
            {providerInfo.fallback ? ` · ${providerInfo.fallback}` : ''}
          </div>
        )}

        {parsed.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Preview ({parsed.filter((t) => t.selected).length} selected)
            </h3>
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {parsed.map((item, idx) => (
                <label
                  key={idx}
                  className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-2.5 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={item.selected}
                    onChange={() =>
                      setParsed((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, selected: !x.selected } : x))
                      )
                    }
                    className="mt-1 h-4 w-4 accent-[var(--accent)]"
                  />
                  <div className="flex-1">
                    <div className="font-medium text-[var(--text-primary)]">{item.title}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
                      <PriorityBadge priority={item.priority} compact />
                      {item.dueDate && (
                        <span>
                          Due: {formatFriendlyDate(item.dueDate)}
                          {item.dueTime ? ` ${item.dueTime}` : ''}
                        </span>
                      )}
                      <span>~{item.estimatedMinutes}m</span>
                      {item.tags.map((tag) => (
                        <span key={tag} className="text-[var(--accent)]">
                          #{tag}
                        </span>
                      ))}
                    </div>
                  </div>
                </label>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl px-4 py-2 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleImport}
                disabled={parsed.every((t) => !t.selected)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                Add {parsed.filter((t) => t.selected).length} Tasks
              </button>
            </div>
          </div>
        )}

        {parsed.length === 0 && !loading && (
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
            Works completely offline with our Heuristic Engine or with Ollama / Gemini.
          </div>
        )}
      </div>
    </Modal>
  );
};
