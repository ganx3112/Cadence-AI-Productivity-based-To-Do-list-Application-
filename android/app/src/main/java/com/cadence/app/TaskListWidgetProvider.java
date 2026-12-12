package com.cadence.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.widget.RemoteViews;
import org.json.JSONArray;

public class TaskListWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        SharedPreferences prefs = context.getSharedPreferences(
            WidgetDeepLinkHelper.PREFS_NAME,
            Context.MODE_PRIVATE
        );
        int taskCount = 0;
        try {
            String raw = prefs.getString(WidgetDeepLinkHelper.KEY_TASKS_JSON, "[]");
            JSONArray arr = new JSONArray(raw);
            taskCount = arr.length();
        } catch (Exception ignored) {
            taskCount = 0;
        }

        for (int appWidgetId : appWidgetIds) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_task_list);
            views.setTextViewText(R.id.widget_task_count, String.valueOf(taskCount));

            Intent serviceIntent = new Intent(context, TaskListWidgetService.class);
            serviceIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
            serviceIntent.setData(Uri.parse(serviceIntent.toUri(Intent.URI_INTENT_SCHEME)));
            views.setRemoteAdapter(R.id.widget_task_list, serviceIntent);
            views.setEmptyView(R.id.widget_task_list, R.id.widget_task_empty);

            views.setPendingIntentTemplate(
                R.id.widget_task_list,
                WidgetDeepLinkHelper.createTaskTemplatePendingIntent(context, 30000 + appWidgetId)
            );

            views.setOnClickPendingIntent(
                R.id.widget_task_header_today,
                WidgetDeepLinkHelper.createDeepLinkPendingIntent(
                    context,
                    "com.cadence.app://widget/today",
                    3001
                )
            );
            views.setOnClickPendingIntent(
                R.id.widget_task_ai_btn,
                WidgetDeepLinkHelper.createDeepLinkPendingIntent(
                    context,
                    "com.cadence.app://widget/ai",
                    3002
                )
            );
            views.setOnClickPendingIntent(
                R.id.widget_task_add_btn,
                WidgetDeepLinkHelper.createDeepLinkPendingIntent(
                    context,
                    "com.cadence.app://widget/add",
                    3003
                )
            );

            appWidgetManager.updateAppWidget(appWidgetId, views);
            appWidgetManager.notifyAppWidgetViewDataChanged(appWidgetId, R.id.widget_task_list);
        }
    }
}
