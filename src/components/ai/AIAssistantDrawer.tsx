import React, { useRef, useState } from 'react';
import {
  Bot,
  Check,
  Loader2,
  Send,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import { aiService } from '../../services/ai/AIService';
import { useBackButtonDismiss, useOutsideDismiss } from '../../hooks/useOutsideDismiss';
import { useAppStore } from '../../store/useAppStore';
import type { AIChatMessage, ProposedTaskAction } from '../../types/ai';
import { createId } from '../../utils/cn';
import { toLocalDateKey } from '../../utils/dates';
import { MarkdownPreview } from '../common/MarkdownPreview';

interface AIAssistantDrawerProps {
  open: boolean;
  onClose: () => void;
}

const STARTER_PROMPTS = [
  'What should I focus on today?',
  'Add task Review DBMS notes tomorrow 5pm P2 #college',
  'Move overdue tasks to today',
];

export const AIAssistantDrawer: React.FC<AIAssistantDrawerProps> = ({ open, onClose }) => {
  const {
    snapshot,
    aiSettings,
    applyProposedAction,
    undo,
    canUndo,
  } = useAppStore();

  const [messages, setMessages] = useState<AIChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        "Hi! I'm **Cadence AI**, aware of your tasks, projects, calendar blocks, habits, and goals. Ask me to prioritize your day, create or reschedule tasks, or inspect patterns.",
      createdAt: new Date().toISOString(),
      providerUsed: aiSettings.preferredProvider,
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLElement>(null);

  useBackButtonDismiss(open, onClose);
  useOutsideDismiss(drawerRef, open, onClose);

  if (!open) return null;

  const sendMessage = async (text?: string) => {
    const query = (text ?? input).trim();
    if (!query || loading) return;

    const userMsg: AIChatMessage = {
      id: createId(),
      role: 'user',
      content: query,
      createdAt: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const res = await aiService.chatWithAssistant(
        query,
        nextHistory,
        {
          tasks: snapshot.tasks,
          projects: snapshot.projects,
          timeBlocks: snapshot.timeBlocks,
          habits: snapshot.habits,
          goals: snapshot.goals,
          focusSessions: snapshot.focusSessions,
          preferences: snapshot.preferences,
          todayKey: toLocalDateKey(),
        },
        aiSettings
      );

      const botMsg: AIChatMessage = {
        id: createId(),
        role: 'assistant',
        content: res.data.reply,
        createdAt: new Date().toISOString(),
        providerUsed: res.providerUsed,
        fallbackReason: res.fallbackReason,
        proposedActions: res.data.proposedActions,
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: createId(),
          role: 'assistant',
          content: `Error: ${err instanceof Error ? err.message : 'Unable to respond'}`,
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    }
  };

  const handleActionDecision = async (
    msgId: string,
    action: ProposedTaskAction,
    accept: boolean
  ) => {
    if (accept) {
      await applyProposedAction(action);
    }
    setMessages((prev) =>
      prev.map((m) =>
        m.id !== msgId
          ? m
          : {
              ...m,
              proposedActions: m.proposedActions?.map((a) =>
                a.id === action.id ? { ...a, applied: accept, rejected: !accept } : a
              ),
            }
      )
    );
  };

  return (
    <>
      <div
        aria-hidden="true"
        data-testid="ai-drawer-backdrop"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        className="fixed inset-0 z-[35] bg-slate-950/25 backdrop-blur-[1px]"
      />
      <aside
        ref={drawerRef}
        aria-label="AI Productivity Assistant"
        className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-float)]"
      >
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Bot className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Cadence AI Assistant</h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              Provider: <span className="uppercase font-medium">{aiSettings.preferredProvider}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {canUndo && (
            <button
              type="button"
              onClick={() => void undo()}
              title="Undo last AI action"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Undo
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Assistant"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-sm ${
                msg.role === 'user'
                  ? 'bg-[var(--accent)] text-white'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 text-[var(--text-primary)]'
              }`}
            >
              {msg.role === 'user' ? (
                <p>{msg.content}</p>
              ) : (
                <MarkdownPreview content={msg.content} />
              )}

              {msg.providerUsed && msg.role === 'assistant' && (
                <div className="mt-1.5 flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
                  <Sparkles className="h-2.5 w-2.5 text-[var(--accent)]" />
                  <span>{msg.providerUsed}</span>
                  {msg.fallbackReason && <span>· Fallback active</span>}
                </div>
              )}
            </div>

            {msg.proposedActions && msg.proposedActions.length > 0 && (
              <div className="mt-2 w-[90%] space-y-1.5">
                {msg.proposedActions.map((act) => (
                  <div
                    key={act.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-[var(--text-primary)]">{act.summary}</span>
                    {act.applied ? (
                      <span className="font-semibold text-emerald-600">Applied</span>
                    ) : act.rejected ? (
                      <span className="text-[var(--text-muted)]">Dismissed</span>
                    ) : (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleActionDecision(msg.id, act, true)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 font-semibold text-white hover:bg-emerald-700"
                        >
                          <Check className="h-3 w-3" />
                          Apply
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleActionDecision(msg.id, act, false)}
                          className="rounded-lg px-2 py-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
                        >
                          Skip
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div className="inline-flex items-center gap-2 rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-muted)]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" />
            Thinking with workspace context...
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Starter Prompts */}
      <div className="flex gap-1.5 overflow-x-auto border-t border-[var(--border-subtle)] px-3 py-2">
        {STARTER_PROMPTS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => void sendMessage(p)}
            className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
          >
            {p}
          </button>
        ))}
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage();
        }}
        className="flex items-center gap-2 border-t border-[var(--border-subtle)] p-3"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask AI or command task actions..."
          aria-label="Message Cadence AI Assistant"
          className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
        />
        <button
          type="submit"
          disabled={!input.trim() || loading}
          aria-label="Send message"
          className="rounded-xl bg-[var(--accent)] p-2.5 text-white hover:bg-[var(--accent-hover)] disabled:opacity-45"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </aside>
    </>
  );
};
