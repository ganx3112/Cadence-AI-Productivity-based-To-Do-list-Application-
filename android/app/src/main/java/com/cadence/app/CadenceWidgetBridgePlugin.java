package com.cadence.app;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "CadenceWidgetBridge")
public class CadenceWidgetBridgePlugin extends Plugin {

    private static final Class<?>[] WIDGET_PROVIDERS = new Class<?>[] {
        QuickActionsWidgetProvider.class,
        ProductivityWidgetProvider.class,
        TaskListWidgetProvider.class,
        ConsiliumWidgetProvider.class,
        AddTaskWidgetProvider.class,
    };

    @PluginMethod
    public void updateWidgetState(PluginCall call) {
        Context context = getContext().getApplicationContext();

        String tasksJson = call.getString(WidgetDeepLinkHelper.KEY_TASKS_JSON, "[]");
        Integer completedTodayObj = call.getInt(WidgetDeepLinkHelper.KEY_COMPLETED_TODAY, 0);
        Integer totalTodayObj = call.getInt(WidgetDeepLinkHelper.KEY_TOTAL_TODAY, 0);
        Integer dailyGoalObj = call.getInt(WidgetDeepLinkHelper.KEY_DAILY_GOAL, 5);
        Integer weeklyDoneObj = call.getInt(WidgetDeepLinkHelper.KEY_WEEKLY_DONE, 0);
        Integer weeklyGoalObj = call.getInt(WidgetDeepLinkHelper.KEY_WEEKLY_GOAL, 25);
        Integer streakScoreObj = call.getInt(WidgetDeepLinkHelper.KEY_STREAK_SCORE, 0);
        String accentColor = call.getString(WidgetDeepLinkHelper.KEY_ACCENT_COLOR, "#6366f1");

        int completedToday = completedTodayObj != null ? completedTodayObj : 0;
        int totalToday = totalTodayObj != null ? totalTodayObj : 0;
        int dailyGoal = dailyGoalObj != null ? Math.max(1, dailyGoalObj) : 5;
        int weeklyDone = weeklyDoneObj != null ? weeklyDoneObj : 0;
        int weeklyGoal = weeklyGoalObj != null ? Math.max(1, weeklyGoalObj) : 25;
        int streakScore = streakScoreObj != null ? Math.max(0, streakScoreObj) : 0;

        SharedPreferences prefs = context.getSharedPreferences(
            WidgetDeepLinkHelper.PREFS_NAME,
            Context.MODE_PRIVATE
        );
        prefs
            .edit()
            .putString(WidgetDeepLinkHelper.KEY_TASKS_JSON, tasksJson != null ? tasksJson : "[]")
            .putInt(WidgetDeepLinkHelper.KEY_COMPLETED_TODAY, completedToday)
            .putInt(WidgetDeepLinkHelper.KEY_TOTAL_TODAY, totalToday)
            .putInt(WidgetDeepLinkHelper.KEY_DAILY_GOAL, dailyGoal)
            .putInt(WidgetDeepLinkHelper.KEY_WEEKLY_DONE, weeklyDone)
            .putInt(WidgetDeepLinkHelper.KEY_WEEKLY_GOAL, weeklyGoal)
            .putInt(WidgetDeepLinkHelper.KEY_STREAK_SCORE, streakScore)
            .putString(WidgetDeepLinkHelper.KEY_ACCENT_COLOR, accentColor != null ? accentColor : "#6366f1")
            .commit();

        AppWidgetManager appWidgetManager = AppWidgetManager.getInstance(context);
        int[] taskListIds = appWidgetManager.getAppWidgetIds(
            new ComponentName(context, TaskListWidgetProvider.class)
        );
        if (taskListIds != null && taskListIds.length > 0) {
            appWidgetManager.notifyAppWidgetViewDataChanged(taskListIds, R.id.widget_task_list);
        }

        for (Class<?> providerClass : WIDGET_PROVIDERS) {
            ComponentName provider = new ComponentName(context, providerClass);
            int[] ids = appWidgetManager.getAppWidgetIds(provider);
            if (ids != null && ids.length > 0) {
                Intent updateIntent = new Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
                updateIntent.setComponent(provider);
                updateIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
                context.sendBroadcast(updateIntent);
            }
        }

        JSObject ret = new JSObject();
        ret.put("updated", true);
        call.resolve(ret);
    }
}
