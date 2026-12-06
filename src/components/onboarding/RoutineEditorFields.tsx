import React from 'react';
import type { UserRole, UserRoutine } from '../../types/domain';

interface RoutineFieldConfig {
  keyStart: keyof UserRoutine;
  keyEnd: keyof UserRoutine;
  label: string;
  hint: string;
}

export const ROLE_OPTIONS: Array<{
  id: UserRole;
  label: string;
  description: string;
}> = [
  {
    id: 'school_student',
    label: 'School Student',
    description: 'Balance classes, free time, and daily homework.',
  },
  {
    id: 'college_student',
    label: 'College Student',
    description: 'Plan lectures, free gaps, and assignments or projects.',
  },
  {
    id: 'ceo_employee',
    label: 'CEO / Employee',
    description: 'Protect deep work hours and unwind during free time.',
  },
];

export function getRoutineFieldsForRole(role: UserRole): RoutineFieldConfig[] {
  if (role === 'school_student') {
    return [
      { keyStart: 'primaryStart', keyEnd: 'primaryEnd', label: 'School Time', hint: 'Classes & school hours' },
      { keyStart: 'freeStart', keyEnd: 'freeEnd', label: 'Free Time', hint: 'Open afternoon or evening window' },
      { keyStart: 'studyStart', keyEnd: 'studyEnd', label: 'Homework Time', hint: 'Dedicated daily study & homework' },
    ];
  }
  if (role === 'college_student') {
    return [
      { keyStart: 'primaryStart', keyEnd: 'primaryEnd', label: 'College Time', hint: 'Lectures, labs & campus schedule' },
      { keyStart: 'freeStart', keyEnd: 'freeEnd', label: 'Free Time', hint: 'Breaks & open personal hours' },
      {
        keyStart: 'studyStart',
        keyEnd: 'studyEnd',
        label: 'Assignment / Other Work Time',
        hint: 'Assignments, coding & exam prep',
      },
    ];
  }
  return [
    { keyStart: 'primaryStart', keyEnd: 'primaryEnd', label: 'Work Time', hint: 'Core office or deep-work hours' },
    { keyStart: 'freeStart', keyEnd: 'freeEnd', label: 'Free Time', hint: 'Personal focus or wind-down window' },
  ];
}

interface RoutineEditorFieldsProps {
  role: UserRole;
  routine: UserRoutine;
  onChange: (next: UserRoutine) => void;
}

export const RoutineEditorFields: React.FC<RoutineEditorFieldsProps> = ({
  role,
  routine,
  onChange,
}) => {
  const fields = getRoutineFieldsForRole(role);

  return (
    <div className="space-y-3">
      {fields.map((field) => {
        const startVal = routine[field.keyStart] ?? '09:00';
        const endVal = routine[field.keyEnd] ?? '17:00';
        return (
          <div
            key={field.label}
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45 p-4 space-y-2.5"
          >
            <div>
              <div className="text-[15px] font-semibold text-[var(--text-primary)]">{field.label}</div>
              <div className="text-[13px] text-[var(--text-muted)]">{field.hint}</div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-xs font-medium text-[var(--text-secondary)]">Start</span>
                <input
                  type="time"
                  value={startVal}
                  onChange={(e) => onChange({ ...routine, [field.keyStart]: e.target.value })}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-medium text-[var(--text-secondary)]">End</span>
                <input
                  type="time"
                  value={endVal}
                  onChange={(e) => onChange({ ...routine, [field.keyEnd]: e.target.value })}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                />
              </label>
            </div>
          </div>
        );
      })}
    </div>
  );
};
