import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('Cadence AI Productivity App E2E', () => {
  test('complete user journey: onboarding, NL quick add, AI breakdown, smart reschedule, calendar, pomodoro, themes, and accessibility', async ({
    page,
  }) => {
    await page.goto('/');

    // 1. Onboarding modal appears and loads sample data
    await expect(page.getByRole('dialog', { name: 'Welcome to Cadence' })).toBeVisible();
    await page.getByRole('button', { name: /Load Sample Tasks/i }).click();
    await expect(page.getByText('Finalize Q4 architecture proposal')).toBeVisible();

    // 2. Accessibility scan on Today Dashboard (WCAG 2.1 AA)
    const axeResults = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();
    const seriousOrCritical = axeResults.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical'
    );
    expect(seriousOrCritical).toEqual([]);

    // 3. Natural-language quick add with live preview
    const quickInput = page.getByLabel('Natural language task quick add');
    await quickInput.fill('Submit DBMS assignment tomorrow 6pm, high priority, #college');
    await expect(page.getByText('"Submit DBMS assignment"')).toBeVisible();
    await expect(page.getByText('Preview:').locator('..').getByText('P1')).toBeVisible();
    await page.getByRole('button', { name: 'Add Task' }).click();
    await expect(page.getByText('Added "Submit DBMS assignment"')).toBeVisible();

    // 4. Complete today's task & Undo
    await page.getByRole('button', { name: 'Complete "Submit DBMS normalization lab report"' }).click();
    await expect(page.getByRole('button', { name: 'Undo' }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Undo' }).first().click();

    // Verify tomorrow's NL task appears in Upcoming
    await page.getByRole('button', { name: /Upcoming/i }).first().click();
    await expect(page.getByText('Submit DBMS assignment', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /Today/i }).first().click();

    // 5. AI Smart Reschedule Diff flow
    await page.getByRole('button', { name: /Smart Reschedule/i }).first().click();
    await expect(page.getByRole('dialog', { name: 'AI Smart Reschedule' })).toBeVisible();
    await page.getByRole('button', { name: /Compute Diff/i }).click();
    await expect(page.getByText(/Adjusted schedule for/i)).toBeVisible();
    await page.getByRole('button', { name: /Reject/i }).click();

    // 6. Switch to Inbox & Kanban Board
    await page.getByRole('button', { name: /Inbox/i }).first().click();
    await page.getByRole('button', { name: 'Board', exact: true }).click();
    await expect(page.getByText('To Do')).toBeVisible();
    await expect(page.getByText('In Progress')).toBeVisible();

    // 7. Calendar view
    await page.getByRole('button', { name: /Calendar/i }).first().click();
    await expect(page.getByText('Drag to Time-Block')).toBeVisible();

    // 8. Habits & Analytics views
    await page.getByRole('button', { name: /Habits & Streaks/i }).first().click();
    await expect(page.getByText('12-Week Consistency Heatmap').first()).toBeVisible();
    await page.getByRole('button', { name: /Analytics/i }).first().click();
    await expect(page.getByText('Productivity Analytics & Reports')).toBeVisible();

    // 9. Focus / Pomodoro view
    await page.getByRole('button', { name: /Focus & Pomodoro/i }).first().click();
    await expect(page.getByText('25:00')).toBeVisible();
    await page.getByRole('button', { name: 'Complete and skip to next phase' }).click();
    await expect(page.getByText(/Logged 25m focus session/i)).toBeVisible();

    // 10. Settings & Theme Switch
    await page.getByRole('button', { name: /Settings & Themes/i }).first().click();
    await page.getByRole('button', { name: 'Forest Sage' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-color-theme', 'sage');

    // 11. Mobile responsiveness check
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByLabel('Mobile quick navigation')).toBeVisible();
  });
});
