import React, { useState } from 'react';
import { CheckCircle2, Plus, Target, Trash2 } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { computeGoalProgress } from '../../utils/analytics';
import { EmptyState } from '../common/EmptyState';

export const GoalsView: React.FC = () => {
  const { snapshot, createGoal, updateGoal, deleteGoal } = useAppStore();
  const [title, setTitle] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [linkedProjectId, setLinkedProjectId] = useState('');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await createGoal({
      title: title.trim(),
      description: '',
      targetDate: targetDate || null,
      linkedProjectId: linkedProjectId || null,
      linkedTaskIds: [],
      manualProgress: 0,
      useAutoProgress: Boolean(linkedProjectId),
      status: 'active',
      color: '#4f46e5',
    });
    setTitle('');
    setTargetDate('');
    setLinkedProjectId('');
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-[var(--text-primary)]">Goals & Milestones</h1>
        <p className="text-xs text-[var(--text-muted)]">
          Link goals directly to projects so progress updates automatically as you complete tasks.
        </p>
      </div>

      <form
        onSubmit={handleCreate}
        className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
      >
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="New goal (e.g. Finish DBMS semester with A+)"
          aria-label="New goal title"
          className="min-w-[200px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-1.5 text-sm focus:border-[var(--accent)] focus:outline-none"
        />
        <select
          value={linkedProjectId}
          onChange={(e) => setLinkedProjectId(e.target.value)}
          aria-label="Link project to goal"
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs"
        >
          <option value="">Manual progress</option>
          {snapshot.projects
            .filter((p) => !p.isFolder)
            .map((p) => (
              <option key={p.id} value={p.id}>
                Auto from: {p.name}
              </option>
            ))}
        </select>
        <input
          type="date"
          value={targetDate}
          onChange={(e) => setTargetDate(e.target.value)}
          aria-label="Target date"
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Goal
        </button>
      </form>

      {snapshot.goals.length === 0 ? (
        <EmptyState
          icon={Target}
          title="No goals yet"
          description="Set a measurable goal and connect it to a project or track progress manually."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {snapshot.goals.map((goal) => {
            const pct = computeGoalProgress(goal, snapshot.tasks);
            const proj = snapshot.projects.find((p) => p.id === goal.linkedProjectId);
            return (
              <div
                key={goal.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--text-primary)]">{goal.title}</h2>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                      {proj && <span>Linked: {proj.name}</span>}
                      {goal.targetDate && <span>Target: {goal.targetDate}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        void updateGoal(goal.id, {
                          status: goal.status === 'completed' ? 'active' : 'completed',
                        })
                      }
                      aria-label="Toggle goal completion"
                      className={`rounded-lg p-1 ${
                        goal.status === 'completed'
                          ? 'text-emerald-500'
                          : 'text-[var(--text-muted)] hover:text-emerald-500'
                      }`}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteGoal(goal.id)}
                      aria-label={`Delete goal ${goal.title}`}
                      className="rounded-lg p-1 text-[var(--text-muted)] hover:text-red-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--text-muted)]">
                      {goal.useAutoProgress ? 'Auto-tracked from tasks' : 'Manual progress'}
                    </span>
                    <span className="font-semibold text-[var(--accent)]">{pct}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                    <div
                      className="h-full rounded-full bg-[var(--accent)] transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  {!goal.useAutoProgress && (
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={goal.manualProgress}
                      onChange={(e) =>
                        void updateGoal(goal.id, { manualProgress: Number(e.target.value) })
                      }
                      aria-label={`Progress for ${goal.title}`}
                      className="w-full accent-[var(--accent)]"
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
