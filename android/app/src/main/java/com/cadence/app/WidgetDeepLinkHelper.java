package com.cadence.app;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;

final class WidgetDeepLinkHelper {

    static final String PREFS_NAME = "cadence_widget_prefs";
    static final String KEY_TASKS_JSON = "tasksJson";
    static final String KEY_COMPLETED_TODAY = "completedToday";
    static final String KEY_TOTAL_TODAY = "totalToday";
    static final String KEY_DAILY_GOAL = "dailyGoal";
    static final String KEY_WEEKLY_DONE = "weeklyDone";
    static final String KEY_WEEKLY_GOAL = "weeklyGoal";
    static final String KEY_STREAK_SCORE = "streakScore";
    static final String KEY_ACCENT_COLOR = "accentColor";

    private WidgetDeepLinkHelper() {}

    static PendingIntent createDeepLinkPendingIntent(
        Context context,
        String url,
        int requestCode
    ) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url), context, MainActivity.class);
        intent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK |
            Intent.FLAG_ACTIVITY_CLEAR_TOP |
            Intent.FLAG_ACTIVITY_SINGLE_TOP
        );
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getActivity(context, requestCode, intent, flags);
    }

    static PendingIntent createTaskTemplatePendingIntent(Context context, int requestCode) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction(Intent.ACTION_VIEW);
        intent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK |
            Intent.FLAG_ACTIVITY_CLEAR_TOP |
            Intent.FLAG_ACTIVITY_SINGLE_TOP
        );
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            flags |= PendingIntent.FLAG_MUTABLE;
        }
        return PendingIntent.getActivity(context, requestCode, intent, flags);
    }
}
