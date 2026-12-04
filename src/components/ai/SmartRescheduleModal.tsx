import React, { useState } from 'react';
import { AlertCircle, ArrowRight, CalendarClock, Check, Loader2, X } from 'lucide-react';
import { aiService } from '../../services/ai/AIService';
import { useAppStore } from '../../store/useAppStore';
import type { RescheduleProposal } from '../../types/ai';
import { toLocalDateKey } from '../../utils/dates';
import { Modal } from '../common/Modal';

interface SmartRescheduleModalProps {
  open: boolean;
  onClose: () => void;
}

const PRESET_SCENARIOS = [
  'I lost 3 hours today',
  "I'm sick tomorrow",
  'I only have 2 hours free today',
  'I feel burned out today — defer low priority tasks',
];

export const SmartRescheduleModal: React.FC<SmartRescheduleModalProps> = ({ open, onClose }) => {
  const { snapshot, aiSettings, updateTask, pushToast } = useAppStore();
  const [scenario, setScenario] = useState('I lost 3 hours today');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proposal, setProposal] = useState<RescheduleProposal | null>(null);
  const [providerMeta, setProviderMeta] = useState<{ used: string; fallback?: string } | null>(null);

  const handleGenerate = async (customText?: string) => {
    const query = (customText ?? scenario).trim();
    if (!query || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await aiService.smartReschedule(
        query,
        snapshot.tasks,
        snapshot.timeBlocks,
        snapshot.preferences,
        toLocalDateKey(),
        aiSettings
      );
      setProposal(res.data);
      setProviderMeta({ used: res.providerUsed, fallback: res.fallbackReason });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Smart reschedule failed');
    } finally {
      setLoading(false);
    }
  };

  const handleAccept = async () => {
    if (!proposal) return;
    for (const ch of proposal.changes) {
      await updateTask(ch.taskId, {
        dueDate: ch.afterDate,
        dueTime: ch.afterTime,
      });
    }
    pushToast(`Applied schedule diff (${proposal.changes.length} task(s) updated)`, true);
    setProposal(null);
    onClose();
  };

  const handleReject = () => {
    setProposal(null);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="AI Smart Reschedule"
      subtitle="Plans changed? Tell Cadence what happened and review the exact Before/After diff before applying."
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {PRESET_SCENARIOS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => {
                setScenario(preset);
                void handleGenerate(preset);
              }}
              className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              {preset}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={scenario}
            onChange={(e) => setScenario(e.target.value)}
            placeholder='Describe what changed (e.g., "I lost 3 hours today")'
            aria-label="Reschedule disruption scenario"
            className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void handleGenerate()}
            disabled={!scenario.trim() || loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CalendarClock className="h-4 w-4" />
            )}
            Compute Diff
          </button>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-500">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        {proposal && (
          <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {proposal.scenarioSummary}
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">{proposal.advice}</p>
              </div>
              {providerMeta && (
                <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold uppercase text-[var(--accent)]">
                  {providerMeta.used}
                </span>
              )}
            </div>

            {providerMeta?.fallback && (
              <p className="text-[11px] text-[var(--text-muted)]">{providerMeta.fallback}</p>
            )}

            {proposal.changes.length === 0 ? (
              <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                No tasks need rescheduling for this scenario.
              </p>
            ) : (
              <div className="max-h-64 space-y-2 overflow-y-auto">
                {proposal.changes.map((ch) => (
                  <div
                    key={ch.taskId}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-xs"
                  >
                    <div className="font-semibold text-[var(--text-primary)]">{ch.taskTitle}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="rounded bg-red-500/10 px-1.5 py-0.5 text-red-600 dark:text-red-400 line-through">
                        {ch.beforeDate ?? 'Unscheduled'} {ch.beforeTime ?? ''}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      <span className="rounded bg-emerald-500/12 px-1.5 py-0.5 font-medium text-emerald-700 dark:text-emerald-300">
                        {ch.afterDate} {ch.afterTime}
                      </span>
                      <span className="text-[var(--text-muted)]">· {ch.reason}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleReject}
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              >
                <X className="h-3.5 w-3.5" />
                Reject
              </button>
              <button
                type="button"
                onClick={handleAccept}
                disabled={proposal.changes.length === 0}
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                Accept & Apply Diff
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
