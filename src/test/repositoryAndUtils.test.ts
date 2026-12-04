import { describe, expect, it } from 'vitest';
import { createSeedWorkspace } from '../data/seedData';
import { IndexedDBRepository } from '../repositories/IndexedDBRepository';
import { computeGoalProgress, computeHabitStreak, computeProductivityStreak } from '../utils/analytics';
import { csvToTasks, tasksToCsv, validateExportBundle } from '../utils/csvExport';
import { addDays, toLocalDateKey } from '../utils/dates';
import { exportToIcs, importFromIcs } from '../utils/ics';

describe('IndexedDB repository, export/import, ICS & analytics', () => {
  it('persists, exports, and re-imports workspace cleanly in IndexedDB', async () => {
    const repo = new IndexedDBRepository();
    await repo.init();
    await repo.clearWorkspace();

    const seed = createSeedWorkspace(true);
    const bundle = {
      version: 1,
      exportedAt: new Date().toISOString(),
      app: 'cadence' as const,
      data: seed,
    };
    expect(validateExportBundle(bundle)).toBe(true);

    const loaded = await repo.importWorkspace(bundle, 'replace');
    expect(loaded.tasks.length).toBe(seed.tasks.length);
    expect(loaded.projects.length).toBe(seed.projects.length);

    const exported = await repo.exportWorkspace();
    expect(exported.data.tasks.length).toBe(seed.tasks.length);

    await repo.deleteTask(seed.tasks[0].id);
    const afterDelete = await repo.loadSnapshot();
    expect(afterDelete.tasks.length).toBe(seed.tasks.length - 1);
  });

  it('roundtrips tasks and time blocks through .ics and CSV', () => {
    const seed = createSeedWorkspace(true);
    const ics = exportToIcs(seed.tasks, seed.timeBlocks);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('SUMMARY:Finalize Q4 architecture proposal');

    const importedIcs = importFromIcs(ics);
    expect(importedIcs.tasks.length).toBeGreaterThan(0);
    expect(importedIcs.timeBlocks.length).toBe(seed.timeBlocks.length);

    const csv = tasksToCsv(seed.tasks, {});
    const importedCsv = csvToTasks(csv);
    expect(importedCsv.length).toBe(seed.tasks.length);
    expect(importedCsv[0].title).toBe(seed.tasks[0].title);
  });

  it('computes habit streaks, productivity streaks, and auto goal progress', () => {
    const today = toLocalDateKey();
    const seed = createSeedWorkspace(true);
    const habit = {
      ...seed.habits[0],
      completions: {
        [today]: true,
        [addDays(today, -1)]: true,
        [addDays(today, -2)]: true,
      },
    };
    expect(computeHabitStreak(habit, today)).toBe(3);
    expect(computeProductivityStreak(seed.tasks, today)).toBeGreaterThanOrEqual(1);
    expect(computeGoalProgress(seed.goals[0], seed.tasks)).toBeGreaterThanOrEqual(0);
  });
});
