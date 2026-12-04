import { describe, expect, it } from 'vitest';
import { parseNaturalLanguageTask } from '../utils/nlParser';

describe('natural language task parser', () => {
  const refDate = new Date(2026, 11, 4, 10, 0, 0); // 2026-12-04 (Friday)

  it('parses the prompt example with date, time, priority, and tag', () => {
    const parsed = parseNaturalLanguageTask(
      'Submit DBMS assignment tomorrow 6pm, high priority, #college',
      refDate
    );
    expect(parsed.title).toBe('Submit DBMS assignment');
    expect(parsed.dueDate).toBe('2026-12-05');
    expect(parsed.dueTime).toBe('18:00');
    expect(parsed.priority).toBe(1);
    expect(parsed.tags).toContain('college');
    expect(parsed.energyLevel).toBe('high');
  });

  it('parses duration, project hint, and nth weekday recurrence', () => {
    const parsed = parseNaturalLanguageTask(
      'Pay internet bill every 2nd Tuesday 9:30am ~20m p2 @Personal #errand',
      refDate
    );
    expect(parsed.title).toBe('Pay internet bill');
    expect(parsed.priority).toBe(2);
    expect(parsed.dueTime).toBe('09:30');
    expect(parsed.estimatedMinutes).toBe(20);
    expect(parsed.projectHint).toBe('Personal');
    expect(parsed.tags).toContain('errand');
    expect(parsed.recurrence).toEqual({
      frequency: 'nthWeekday',
      interval: 1,
      nthWeek: 2,
      nthWeekday: 2,
    });
  });

  it('parses ISO dates and weekdays', () => {
    const parsed = parseNaturalLanguageTask('Prepare demo on 2026-12-20 14:15 1.5h', refDate);
    expect(parsed.dueDate).toBe('2026-12-20');
    expect(parsed.dueTime).toBe('14:15');
    expect(parsed.estimatedMinutes).toBe(90);
  });
});
