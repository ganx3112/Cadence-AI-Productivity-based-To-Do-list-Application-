import React from 'react';
import { Modal } from '../common/Modal';

const SHORTCUTS = [
  { keys: 'Ctrl / Cmd + K', desc: 'Open Command Palette' },
  { keys: 'Q', desc: 'Focus Natural-Language Quick Add' },
  { keys: 'Ctrl / Cmd + Z', desc: 'Undo last task/schedule change' },
  { keys: 'Ctrl / Cmd + Shift + Z', desc: 'Redo change' },
  { keys: 'A', desc: 'Toggle AI Assistant Drawer' },
  { keys: '1 – 6', desc: 'Switch Today / Inbox / Upcoming / Calendar / Habits / Analytics' },
  { keys: '?', desc: 'Show this Keyboard Shortcut Cheat-Sheet' },
  { keys: 'Esc', desc: 'Close drawer or modal' },
];

export const ShortcutCheatSheet: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Keyboard Shortcuts"
      subtitle="Navigate and manage tasks at keyboard speed."
      maxWidth="max-w-md"
    >
      <div className="space-y-2">
        {SHORTCUTS.map((s) => (
          <div
            key={s.keys}
            className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 px-3 py-2 text-xs"
          >
            <span className="text-[var(--text-secondary)]">{s.desc}</span>
            <kbd className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-primary)]">
              {s.keys}
            </kbd>
          </div>
        ))}
      </div>
    </Modal>
  );
};
