import { describe, expect, it } from 'vitest';
import {
  describeRecurrence,
  doesRecurrenceOccurOn,
  getNextOccurrence,
  getNthWeekdayInMonth,
} from '../utils/recurrence';

describe('recurrence engine', () => {
  it('advances daily and weekly recurrences accurately', () => {
    expect(getNextOccurrence('2026-12-04', { frequency: 'daily', interval: 1 })).toBe('2026-12-05');
    expect(getNextOccurrence('2026-12-04', { frequency: 'daily', interval: 3 })).toBe('2026-12-07');
    expect(
      getNextOccurrence('2026-12-04', { frequency: 'weekly', interval: 1, daysOfWeek: [1, 3, 5] })
    ).toBe('2026-12-07'); // Fri -> Mon
  });

  it('computes every 2nd Tuesday accurately', () => {
    // Dec 2026: Dec 1 is Tuesday -> 2nd Tuesday is Dec 8.
    // Jan 2027: Jan 1 is Friday -> 1st Tue Jan 5, 2nd Tue Jan 12.
    const dec2ndTue = getNthWeekdayInMonth(2026, 11, 2, 2);
    expect(dec2ndTue.getDate()).toBe(8);

    const next = getNextOccurrence('2026-12-08', {
      frequency: 'nthWeekday',
      interval: 1,
      nthWeek: 2,
      nthWeekday: 2,
    });
    expect(next).toBe('2027-01-12');
  });

  it('respects endDate and projects future occurrences', () => {
    const rule = { frequency: 'daily' as const, interval: 2, endDate: '2026-12-07' };
    expect(getNextOccurrence('2026-12-06', rule)).toBeNull();
    expect(doesRecurrenceOccurOn('2026-12-01', '2026-12-05', rule)).toBe(true);
    expect(doesRecurrenceOccurOn('2026-12-01', '2026-12-04', rule)).toBe(false);
  });

  it('formats human-readable descriptions', () => {
    expect(
      describeRecurrence({ frequency: 'nthWeekday', interval: 1, nthWeek: 2, nthWeekday: 2 })
    ).toBe('Every 2nd Tue of the month');
  });
});
