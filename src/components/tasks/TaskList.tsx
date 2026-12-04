import React, { useMemo, useState } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CheckCircle2, ChevronDown, ChevronRight } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import type { Task } from '../../types/domain';
import { EmptyState } from '../common/EmptyState';
import { TaskItem } from './TaskItem';

interface TaskListProps {
  tasks: Task[];
  emptyTitle?: string;
  emptyDescription?: string;
  showProject?: boolean;
  allowReorder?: boolean;
  showCompletedToggle?: boolean;
}

export const TaskList: React.FC<TaskListProps> = ({
  tasks,
  emptyTitle = 'All clear!',
  emptyDescription = 'Add a task above using natural language or press Q.',
  showProject = true,
  allowReorder = true,
  showCompletedToggle = true,
}) => {
  const { reorderTasks } = useAppStore();
  const [showCompleted, setShowCompleted] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(60);

  const openTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.status !== 'done')
        .sort((a, b) => {
          if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
          return a.order - b.order;
        }),
    [tasks]
  );

  const doneTasks = useMemo(
    () => tasks.filter((t) => t.status === 'done'),
    [tasks]
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = openTasks.findIndex((t) => t.id === active.id);
    const newIndex = openTasks.findIndex((t) => t.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const reordered = arrayMove(openTasks, oldIndex, newIndex).map((t, idx) => ({
      ...t,
      order: idx,
    }));
    void reorderTasks(reordered);
  };

  if (openTasks.length === 0 && doneTasks.length === 0) {
    return (
      <EmptyState
        icon={CheckCircle2}
        title={emptyTitle}
        description={emptyDescription}
      />
    );
  }

  const visibleOpen = openTasks.slice(0, visibleLimit);

  return (
    <div className="space-y-3">
      {openTasks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border-subtle)] px-4 py-6 text-center text-sm text-[var(--text-muted)]">
          All open tasks in this view are completed!
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={visibleOpen.map((t) => t.id)}
            strategy={verticalListSortingStrategy}
          >
            <div className="space-y-2">
              {visibleOpen.map((task) => (
                <TaskItem
                  key={task.id}
                  task={task}
                  draggable={allowReorder}
                  showProject={showProject}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {openTasks.length > visibleLimit && (
        <button
          type="button"
          onClick={() => setVisibleLimit((v) => v + 60)}
          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
        >
          Show more tasks ({openTasks.length - visibleLimit} remaining)
        </button>
      )}

      {showCompletedToggle && doneTasks.length > 0 && (
        <div className="pt-2">
          <button
            type="button"
            onClick={() => setShowCompleted((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            {showCompleted ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
            Completed ({doneTasks.length})
          </button>
          {showCompleted && (
            <div className="mt-2 space-y-2">
              {doneTasks.map((task) => (
                <TaskItem
                  key={task.id}
                  task={task}
                  draggable={false}
                  showProject={showProject}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
