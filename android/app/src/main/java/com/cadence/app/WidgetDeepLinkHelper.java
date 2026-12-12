package com.cadence.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONObject;

public final class WidgetDeepLinkHelper {

    public static final String PREFS_NAME = "cadence_widget_prefs";
    public static final String KEY_TASKS_JSON = "tasksJson";
    public static final String KEY_NOTES_JSON = "notesJson";
    public static final String KEY_COMPLETED_TODAY = "completedToday";
    public static final String KEY_TOTAL_TODAY = "totalToday";
    public static final String KEY_DAILY_GOAL = "dailyGoal";
    public static final String KEY_WEEKLY_DONE = "weeklyDone";
    public static final String KEY_WEEKLY_GOAL = "weeklyGoal";
    public static final String KEY_STREAK_SCORE = "streakScore";
    public static final String KEY_ACCENT_COLOR = "accentColor";

    public static final String KEY_WIDGET_VIEW_MODE = "widgetViewMode";
    public static final String KEY_PENDING_ACTIONS = "pending_widget_actions";
    public static final String KEY_PENDING_ADDS = "pending_widget_adds";
    public static final String KEY_PENDING_WIDGET_ROUTE = "pending_widget_route";

    public static final String VIEW_TODAY = "today";
    public static final String VIEW_INBOX = "inbox";
    public static final String VIEW_UPCOMING = "upcoming";
    public static final String VIEW_NOTES = "notes";

    public static final String ACTION_TOGGLE_WIDGET_TASK = "com.cadence.app.ACTION_TOGGLE_WIDGET_TASK";
    public static final String ACTION_WIDGET_ITEM_CLICK = "com.cadence.app.ACTION_WIDGET_ITEM_CLICK";
    public static final String EXTRA_ITEM_ACTION = "widget_item_action";
    public static final String EXTRA_TASK_ID = "task_id";
    public static final String EXTRA_DEEP_LINK_URL = "deep_link_url";
    public static final String EXTRA_WIDGET_ROUTE = "widget_route";

    private WidgetDeepLinkHelper() {}

    public static PendingIntent createDeepLinkPendingIntent(
        Context context,
        String url,
        int requestCode
    ) {
        Uri uri = Uri.parse(url);
        String route = extractWidgetRouteFromUri(uri);
        Intent intent = new Intent(Intent.ACTION_VIEW, uri, context, MainActivity.class);
        if (route != null && !route.isEmpty()) {
            intent.putExtra(EXTRA_WIDGET_ROUTE, route);
        }
        intent.putExtra(EXTRA_DEEP_LINK_URL, url);
        intent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_SINGLE_TOP
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getActivity(context, requestCode, intent, flags);
    }

    public static String extractWidgetRouteFromUri(Uri uri) {
        if (uri == null) return null;
        if (!"com.cadence.app".equals(uri.getScheme())) return null;
        if (!"widget".equals(uri.getHost())) return null;
        String path = uri.getPath();
        if (path == null) return "";
        return path.replaceFirst("^/+", "");
    }

    public static String extractWidgetRouteFromIntent(Intent intent) {
        if (intent == null) return null;
        String explicit = intent.getStringExtra(EXTRA_WIDGET_ROUTE);
        if (explicit != null && !explicit.trim().isEmpty()) {
            return explicit.trim();
        }
        Uri data = intent.getData();
        String uriRoute = extractWidgetRouteFromUri(data);
        if (uriRoute != null && !uriRoute.isEmpty()) {
            return uriRoute;
        }
        String extraUrl = intent.getStringExtra(EXTRA_DEEP_LINK_URL);
        if (extraUrl != null && !extraUrl.trim().isEmpty()) {
            return extractWidgetRouteFromUri(Uri.parse(extraUrl.trim()));
        }
        return null;
    }

    public static void savePendingWidgetRoute(Context context, String route) {
        if (context == null || route == null || route.trim().isEmpty()) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_PENDING_WIDGET_ROUTE, route.trim()).apply();
    }

    public static PendingIntent createQuickAddPendingIntent(Context context, int requestCode) {
        Intent intent = new Intent(context, QuickAddWidgetActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getActivity(context, requestCode, intent, flags);
    }

    public static PendingIntent createViewPickerPendingIntent(Context context, int requestCode) {
        Intent intent = new Intent(context, WidgetViewPickerActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getActivity(context, requestCode, intent, flags);
    }

    public static PendingIntent createTaskTemplatePendingIntent(Context context, int requestCode) {
        Intent intent = new Intent(context, TaskListWidgetProvider.class);
        intent.setAction(ACTION_TOGGLE_WIDGET_TASK);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            flags |= PendingIntent.FLAG_MUTABLE;
        }
        return PendingIntent.getBroadcast(context, requestCode, intent, flags);
    }

    public static String getTodayDateKey() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    public static String getWidgetViewMode(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String mode = prefs.getString(KEY_WIDGET_VIEW_MODE, VIEW_TODAY);
        if (VIEW_INBOX.equals(mode) || VIEW_UPCOMING.equals(mode) || VIEW_NOTES.equals(mode)) {
            return mode;
        }
        return VIEW_TODAY;
    }

    public static void setWidgetViewMode(Context context, String mode) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_WIDGET_VIEW_MODE, mode).apply();
        refreshAllWidgets(context);
    }

    public static void toggleTaskCompletionInPrefs(Context context, String taskId) {
        if (taskId == null || taskId.trim().isEmpty()) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String tasksRaw = prefs.getString(KEY_TASKS_JSON, "[]");
        String actionsRaw = prefs.getString(KEY_PENDING_ACTIONS, "[]");
        int completedToday = prefs.getInt(KEY_COMPLETED_TODAY, 0);
        int weeklyDone = prefs.getInt(KEY_WEEKLY_DONE, 0);

        boolean matched = false;
        boolean nextCompleted = true;

        try {
            JSONArray tasksArray = new JSONArray(tasksRaw);
            for (int i = 0; i < tasksArray.length(); i++) {
                JSONObject obj = tasksArray.optJSONObject(i);
                if (obj == null) continue;
                if (taskId.equals(obj.optString("id"))) {
                    boolean prevDone = obj.optBoolean("completed", false);
                    nextCompleted = !prevDone;
                    obj.put("completed", nextCompleted);
                    matched = true;
                    break;
                }
            }

            if (matched) {
                if (nextCompleted) {
                    completedToday += 1;
                    weeklyDone += 1;
                } else {
                    completedToday = Math.max(0, completedToday - 1);
                    weeklyDone = Math.max(0, weeklyDone - 1);
                }

                JSONArray actionsArray = new JSONArray(actionsRaw);
                JSONObject actionObj = new JSONObject();
                actionObj.put("type", "toggle_task");
                actionObj.put("taskId", taskId);
                actionObj.put("completed", nextCompleted);
                actionObj.put("timestamp", System.currentTimeMillis());
                actionsArray.put(actionObj);

                prefs
                    .edit()
                    .putString(KEY_TASKS_JSON, tasksArray.toString())
                    .putInt(KEY_COMPLETED_TODAY, completedToday)
                    .putInt(KEY_WEEKLY_DONE, weeklyDone)
                    .putString(KEY_PENDING_ACTIONS, actionsArray.toString())
                    .apply();

                refreshAllWidgets(context);
            }
        } catch (Exception ignored) {
            // Keep preferences resilient against malformed JSON
        }
    }

    public static void enqueueWidgetAddInPrefs(
        Context context,
        String kind,
        String text,
        String target
    ) {
        if (text == null || text.trim().isEmpty()) return;
        String cleanText = text.trim();
        String safeKind = "note".equals(kind) ? "note" : "task";
        String safeTarget = "inbox".equals(target) ? "inbox" : "today";
        String itemId = "widget_" + UUID.randomUUID().toString();
        long now = System.currentTimeMillis();

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        try {
            JSONArray addsArray = new JSONArray(prefs.getString(KEY_PENDING_ADDS, "[]"));
            JSONObject addObj = new JSONObject();
            addObj.put("id", itemId);
            addObj.put("kind", safeKind);
            addObj.put("text", cleanText);
            addObj.put("target", safeTarget);
            addObj.put("timestamp", now);
            addsArray.put(addObj);

            SharedPreferences.Editor editor = prefs.edit();
            editor.putString(KEY_PENDING_ADDS, addsArray.toString());

            if ("note".equals(safeKind)) {
                JSONArray notesArray = new JSONArray(prefs.getString(KEY_NOTES_JSON, "[]"));
                JSONArray nextNotes = new JSONArray();
                String[] lines = cleanText.split("\\r?\\n");
                String firstLine = lines.length > 0 ? lines[0].trim() : cleanText;
                if (firstLine.length() > 80) {
                    firstLine = firstLine.substring(0, 80);
                }

                JSONObject noteObj = new JSONObject();
                noteObj.put("id", itemId);
                noteObj.put("title", firstLine.isEmpty() ? "Quick Note" : firstLine);
                noteObj.put("body", cleanText);
                noteObj.put("color", "slate");
                noteObj.put("isPinned", false);
                noteObj.put("updatedAt", getTodayDateKey());
                nextNotes.put(noteObj);

                for (int i = 0; i < notesArray.length() && i < 20; i++) {
                    nextNotes.put(notesArray.get(i));
                }
                editor.putString(KEY_NOTES_JSON, nextNotes.toString());
            } else {
                JSONArray tasksArray = new JSONArray(prefs.getString(KEY_TASKS_JSON, "[]"));
                JSONArray nextTasks = new JSONArray();

                JSONObject taskObj = new JSONObject();
                taskObj.put("id", itemId);
                taskObj.put("title", cleanText);
                taskObj.put("dueDate", "today".equals(safeTarget) ? getTodayDateKey() : "");
                taskObj.put("dueTime", "");
                taskObj.put("priority", 4);
                taskObj.put("projectId", "inbox");
                taskObj.put("projectName", "Inbox");
                taskObj.put("completed", false);
                nextTasks.put(taskObj);

                for (int i = 0; i < tasksArray.length() && i < 25; i++) {
                    nextTasks.put(tasksArray.get(i));
                }
                editor.putString(KEY_TASKS_JSON, nextTasks.toString());
            }

            editor.apply();
            refreshAllWidgets(context);
        } catch (Exception ignored) {
            // Keep preferences resilient
        }
    }

    public static void refreshAllWidgets(Context context) {
        if (context == null) return;
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        Class<?>[] providers = new Class<?>[] {
            QuickActionsWidgetProvider.class,
            ProductivityWidgetProvider.class,
            TaskListWidgetProvider.class,
            ConsiliumWidgetProvider.class,
            AddTaskWidgetProvider.class,
        };

        for (Class<?> cls : providers) {
            int[] ids = manager.getAppWidgetIds(new ComponentName(context, cls));
            if (ids != null && ids.length > 0) {
                if (cls == TaskListWidgetProvider.class) {
                    manager.notifyAppWidgetViewDataChanged(ids, R.id.widget_task_list);
                }
                Intent intent = new Intent(context, cls);
                intent.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
                intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
                context.sendBroadcast(intent);
            }
        }
    }
}
