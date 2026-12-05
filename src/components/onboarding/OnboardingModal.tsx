import React from 'react';
import { Calendar, CheckCircle2, ShieldCheck, Sparkles } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { Modal } from '../common/Modal';

export const OnboardingModal: React.FC = () => {
  const { loading, snapshot, completeOnboarding } = useAppStore();

  const open = !loading && !snapshot.preferences.onboardingCompleted && snapshot.tasks.length === 0;

  return (
    <Modal
      open={open}
      onClose={() => void completeOnboarding(false)}
      title="Welcome to Cadence"
      subtitle="Your free-forever, local-first AI productivity assistant."
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-2.5 text-xs">
          <div className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-3">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
            <div>
              <div className="font-semibold text-[var(--text-primary)]">AI Woven Everywhere</div>
              <div className="text-[var(--text-muted)]">
                Natural-language quick add, 1-click task breakdown, daily auto-planning, and diff-based Smart Reschedule. Works offline with our Heuristic Engine, or connect Ollama / Gemini via environment configuration.
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-3">
            <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" />
            <div>
              <div className="font-semibold text-[var(--text-primary)]">Tasks, Calendar, Habits & Pomodoro</div>
              <div className="text-[var(--text-muted)]">
                Drag tasks onto time slots, build habit streaks, link goals, and track analytics in one place.
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-3">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
            <div>
              <div className="font-semibold text-[var(--text-primary)]">100% Free Forever & Private</div>
              <div className="text-[var(--text-muted)]">
                No paywalls, no Pro tiers. Data lives locally in IndexedDB by default, with optional Supabase sync.
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => void completeOnboarding(false)}
            className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
          >
            Start with Empty Workspace
          </button>
          <button
            type="button"
            onClick={() => void completeOnboarding(true)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
          >
            <CheckCircle2 className="h-4 w-4" />
            Load Sample Tasks & Explore
          </button>
        </div>
      </div>
    </Modal>
  );
};
