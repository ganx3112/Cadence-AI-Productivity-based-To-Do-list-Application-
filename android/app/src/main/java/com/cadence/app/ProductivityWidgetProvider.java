package com.cadence.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

public class ProductivityWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        SharedPreferences prefs = context.getSharedPreferences(
            WidgetDeepLinkHelper.PREFS_NAME,
            Context.MODE_PRIVATE
        );
        int completedToday = prefs.getInt(WidgetDeepLinkHelper.KEY_COMPLETED_TODAY, 0);
        int dailyGoal = Math.max(1, prefs.getInt(WidgetDeepLinkHelper.KEY_DAILY_GOAL, 5));
        int weeklyDone = prefs.getInt(WidgetDeepLinkHelper.KEY_WEEKLY_DONE, 0);
        int weeklyGoal = Math.max(1, prefs.getInt(WidgetDeepLinkHelper.KEY_WEEKLY_GOAL, 25));
        int streakScore = Math.max(0, prefs.getInt(WidgetDeepLinkHelper.KEY_STREAK_SCORE, 0));

        int dailyPct = Math.min(100, (completedToday * 100) / dailyGoal);
        int weeklyPct = Math.min(100, (weeklyDone * 100) / weeklyGoal);
        int streakPct = Math.min(100, streakScore * 10);

        for (int appWidgetId : appWidgetIds) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_productivity);
            views.setTextViewText(R.id.widget_daily_value, completedToday + " / " + dailyGoal);
            views.setProgressBar(R.id.widget_daily_progress, 100, dailyPct, false);

            views.setTextViewText(R.id.widget_weekly_value, weeklyDone + " / " + weeklyGoal);
            views.setProgressBar(R.id.widget_weekly_progress, 100, weeklyPct, false);

            views.setTextViewText(R.id.widget_streak_badge, streakScore + "d streak");
            views.setTextViewText(R.id.widget_streak_value, streakScore + " days");
            views.setProgressBar(R.id.widget_streak_progress, 100, streakPct, false);

            views.setOnClickPendingIntent(
                R.id.widget_productivity_root,
                WidgetDeepLinkHelper.createDeepLinkPendingIntent(
                    context,
                    "com.cadence.app://widget/today",
                    2001
                )
            );
            appWidgetManager.updateAppWidget(appWidgetId, views);
        }
    }
}
