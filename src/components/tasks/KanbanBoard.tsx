import React, { useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Plus } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import type { Section, Task, TaskStatus } from '../../types/domain';
import { cn } from '../../utils/cn';
import { TaskItem } from './TaskItem';

interface KanbanBoardProps {
  tasks: Task[];
  projectId?: string;
  sections?: Section[];
  mode?: 'status' | 'sections';
}

interface ColumnDef {
  id: string;
  title: string;
  accent: string;
  status?: TaskStatus;
  sectionId?: string | null;
}

const DroppableColumn: React.FC<{
  column: ColumnDef;
  tasks: Task[];
  onQuickAdd: (title: string, column: ColumnDef) => Promise<void>;
}> = ({ column, tasks, onQuickAdd }) => {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${column.id}` });
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await onQuickAdd(title.trim(), column);
    setTitle('');
    setAdding(false);
  };

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'flex w-80 shrink-0 flex-col rounded-2xl border bg-[var(--bg-elevated)]/65 p-3 transition',
        isOver
          ? 'border-[var(--accent)] ring-2 ring-[var(--accent-soft)]'
          : 'border-[var(--border-subtle)]'
      )}
    >
      <div className="mb-3 flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: column.accent }} />
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">{column.title}</h3>
          <span className="rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
            {tasks.length}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setAdding(true)}
          aria-label={`Add task to ${column.title}`}
          className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div className="flex min-h-[120px] flex-1 flex-col gap-2">
          {tasks.map((task) => (
            <TaskItem key={task.id} task={task} draggable showProject={false} />
          ))}
          {tasks.length === 0 && !adding && (
            <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] p-4 text-xs text-[var(--text-muted)]">
              Drop tasks here
            </div>
          )}
        </div>
      </SortableContext>

      {adding ? (
        <form onSubmit={handleSubmit} className="mt-2 space-y-1.5">
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Task title..."
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm focus:outline-none"
          />
          <div className="flex items-center gap-1.5">
            <button
              type="submit"
              className="rounded-lg bg-[var(--accent)] px-2.5 py-1 text-xs font-semibold text-white"
            >
              Add
            </button>
            <button
              type="button"
              onClick={() => setAdding(false)}
              className="rounded-lg px-2 py-1 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-surface)]"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="mt-2 flex items-center gap-1 rounded-xl px-2 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
        >
          <Plus className="h-3.5 w-3.5" /> Add card
        </button>
      )}
    </div>
  );
};

export const KanbanBoard: React.FC<KanbanBoardProps> = ({
  tasks,
  projectId = 'inbox',
  sections = [],
  mode = 'status',
}) => {
  const { createTask, updateTask, toggleTaskDone } = useAppStore();
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);

  const columns: ColumnDef[] = useMemo(() => {
    if (mode === 'sections' && sections.length > 0) {
      return [
        { id: 'sec-none', title: 'Unsectioned', accent: '#64748b', sectionId: null },
        ...sections.map((s) => ({
          id: `sec-${s.id}`,
          title: s.name,
          accent: '#4f46e5',
          sectionId: s.id,
        })),
      ];
    }
    return [
      { id: 'todo', title: 'To Do', accent: '#64748b', status: 'todo' },
      { id: 'in_progress', title: 'In Progress', accent: '#0ea5e9', status: 'in_progress' },
      { id: 'done', title: 'Done', accent: '#16a34a', status: 'done' },
    ];
  }, [mode, sections]);

  const tasksByColumn = useMemo(() => {
    const map: Record<string, Task[]> = {};
    for (const c of columns) map[c.id] = [];
    for (const t of tasks) {
      if (mode === 'sections' && sections.length > 0) {
        const key = t.sectionId ? `sec-${t.sectionId}` : 'sec-none';
        if (map[key]) map[key].push(t);
        else map['sec-none']?.push(t);
      } else {
        map[t.status]?.push(t);
      }
    }
    return map;
  }, [columns, mode, sections.length, tasks]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const handleDragStart = (event: DragStartEvent) => {
    setActiveTaskId(String(event.active.id));
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveTaskId(null);
    const { active, over } = event;
    if (!over) return;

    const draggedId = String(active.id);
    const overId = String(over.id);

    let targetColumn: ColumnDef | undefined;
    if (overId.startsWith('col:')) {
      const colId = overId.slice(4);
      targetColumn = columns.find((c) => c.id === colId);
    } else {
      const overTask = tasks.find((t) => t.id === overId);
      if (overTask) {
        targetColumn =
          mode === 'sections' && sections.length > 0
            ? columns.find((c) => c.sectionId === overTask.sectionId)
            : columns.find((c) => c.status === overTask.status);
      }
    }

    if (!targetColumn) return;
    const draggedTask = tasks.find((t) => t.id === draggedId);
    if (!draggedTask) return;

    if (mode === 'sections' && sections.length > 0) {
      if (draggedTask.sectionId !== (targetColumn.sectionId ?? null)) {
        await updateTask(draggedId, { sectionId: targetColumn.sectionId ?? null });
      }
    } else if (targetColumn.status && draggedTask.status !== targetColumn.status) {
      if (targetColumn.status === 'done' || draggedTask.status === 'done') {
        await toggleTaskDone(draggedId);
      } else {
        await updateTask(draggedId, { status: targetColumn.status });
      }
    }
  };

  const handleQuickAdd = async (title: string, col: ColumnDef) => {
    await createTask({
      title,
      projectId,
      status: col.status ?? 'todo',
      sectionId: col.sectionId ?? null,
    });
  };

  const activeTask = activeTaskId ? tasks.find((t) => t.id === activeTaskId) : null;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="flex gap-4 overflow-x-auto pb-4">
        {columns.map((col) => (
          <DroppableColumn
            key={col.id}
            column={col}
            tasks={tasksByColumn[col.id] ?? []}
            onQuickAdd={handleQuickAdd}
          />
        ))}
      </div>
      <DragOverlay>
        {activeTask ? (
          <div className="w-76 rotate-1 opacity-95 shadow-2xl">
            <TaskItem task={activeTask} showProject={false} />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
};
