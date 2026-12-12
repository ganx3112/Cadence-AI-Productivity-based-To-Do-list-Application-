package com.cadence.app;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.lang.ref.WeakReference;

@CapacitorPlugin(name = "CadenceWidgetBridge")
public class CadenceWidgetBridgePlugin extends Plugin {

    private static WeakReference<CadenceWidgetBridgePlugin> activeInstance = new WeakReference<>(null);

    @Override
    public void load() {
        super.load();
        activeInstance = new WeakReference<>(this);
    }

    public static void emitWidgetLaunch(String route) {
        CadenceWidgetBridgePlugin plugin = activeInstance.get();
        if (plugin != null && route != null && !route.trim().isEmpty()) {
            JSObject payload = new JSObject();
            payload.put("route", route.trim());
            plugin.notifyListeners("widgetLaunch", payload);
        }
    }

    @PluginMethod
    public void updateWidgetState(PluginCall call) {
        String tasksJson = call.getString("tasksJson", "[]");
        String notesJson = call.getString("notesJson", "[]");
        int completedToday = call.getInt("completedToday", 0);
        int totalToday = call.getInt("totalToday", 0);
        int dailyGoal = call.getInt("dailyGoal", 5);
        int weeklyDone = call.getInt("weeklyDone", 0);
        int weeklyGoal = call.getInt("weeklyGoal", 25);
        int streakScore = call.getInt("streakScore", 0);
        String accentColor = call.getString("accentColor", "#6366F1");

        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(
            WidgetDeepLinkHelper.PREFS_NAME,
            Context.MODE_PRIVATE
        );
        prefs
            .edit()
            .putString(WidgetDeepLinkHelper.KEY_TASKS_JSON, tasksJson)
            .putString(WidgetDeepLinkHelper.KEY_NOTES_JSON, notesJson)
            .putInt(WidgetDeepLinkHelper.KEY_COMPLETED_TODAY, completedToday)
            .putInt(WidgetDeepLinkHelper.KEY_TOTAL_TODAY, totalToday)
            .putInt(WidgetDeepLinkHelper.KEY_DAILY_GOAL, dailyGoal)
            .putInt(WidgetDeepLinkHelper.KEY_WEEKLY_DONE, weeklyDone)
            .putInt(WidgetDeepLinkHelper.KEY_WEEKLY_GOAL, weeklyGoal)
            .putInt(WidgetDeepLinkHelper.KEY_STREAK_SCORE, streakScore)
            .putString(WidgetDeepLinkHelper.KEY_ACCENT_COLOR, accentColor)
            .apply();

        WidgetDeepLinkHelper.refreshAllWidgets(context);

        JSObject ret = new JSObject();
        ret.put("updated", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void consumePendingWidgetQueues(PluginCall call) {
        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(
            WidgetDeepLinkHelper.PREFS_NAME,
            Context.MODE_PRIVATE
        );
        String actionsJson = prefs.getString(WidgetDeepLinkHelper.KEY_PENDING_ACTIONS, "[]");
        String addsJson = prefs.getString(WidgetDeepLinkHelper.KEY_PENDING_ADDS, "[]");

        prefs
            .edit()
            .putString(WidgetDeepLinkHelper.KEY_PENDING_ACTIONS, "[]")
            .putString(WidgetDeepLinkHelper.KEY_PENDING_ADDS, "[]")
            .apply();

        JSObject ret = new JSObject();
        ret.put("actionsJson", actionsJson);
        ret.put("addsJson", addsJson);
        call.resolve(ret);
    }

    @PluginMethod
    public void consumePendingWidgetLaunch(PluginCall call) {
        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(
            WidgetDeepLinkHelper.PREFS_NAME,
            Context.MODE_PRIVATE
        );
        String route = prefs.getString(WidgetDeepLinkHelper.KEY_PENDING_WIDGET_ROUTE, "");
        prefs.edit().remove(WidgetDeepLinkHelper.KEY_PENDING_WIDGET_ROUTE).apply();

        JSObject ret = new JSObject();
        ret.put("route", route != null ? route : "");
        call.resolve(ret);
    }
}
