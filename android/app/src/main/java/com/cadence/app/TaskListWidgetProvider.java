package com.cadence.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.widget.RemoteViews;

public class TaskListWidgetProvider extends AppWidgetProvider {

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent != null ? intent.getAction() : null;
        if (
            WidgetDeepLinkHelper.ACTION_TOGGLE_WIDGET_TASK.equals(action)
                || WidgetDeepLinkHelper.ACTION_WIDGET_ITEM_CLICK.equals(action)
        ) {
            String itemAction = intent.getStringExtra(WidgetDeepLinkHelper.EXTRA_ITEM_ACTION);
            String taskId = intent.getStringExtra(WidgetDeepLinkHelper.EXTRA_TASK_ID);
            if ("toggle".equals(itemAction) && taskId != null && !taskId.isEmpty()) {
                WidgetDeepLinkHelper.toggleTaskCompletionInPrefs(context, taskId);
                return;
            }

            String url = intent.getStringExtra(WidgetDeepLinkHelper.EXTRA_DEEP_LINK_URL);
            if (url != null && !url.isEmpty()) {
                Intent openIntent = new Intent(
                    Intent.ACTION_VIEW,
                    Uri.parse(url),
                    context,
                    MainActivity.class
                );
                openIntent.addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK
                        | Intent.FLAG_ACTIVITY_SINGLE_TOP
                        | Intent.FLAG_ACTIVITY_CLEAR_TOP
                );
                context.startActivity(openIntent);
            }
            return;
        }
        super.onReceive(context, intent);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        String viewMode = WidgetDeepLinkHelper.getWidgetViewMode(context);
        int titleRes = R.string.widget_view_today;
        int emptyRes = R.string.widget_empty_tasks;
        if (WidgetDeepLinkHelper.VIEW_INBOX.equals(viewMode)) {
            titleRes = R.string.widget_view_inbox;
        } else if (WidgetDeepLinkHelper.VIEW_UPCOMING.equals(viewMode)) {
            titleRes = R.string.widget_view_upcoming;
        } else if (WidgetDeepLinkHelper.VIEW_NOTES.equals(viewMode)) {
            titleRes = R.string.widget_view_notes;
            emptyRes = R.string.widget_empty_notes;
        }

        for (int appWidgetId : appWidgetIds) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_task_list);

            Intent serviceIntent = new Intent(context, TaskListWidgetService.class);
            serviceIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
            serviceIntent.setData(Uri.parse(serviceIntent.toUri(Intent.URI_INTENT_SCHEME)));

            views.setRemoteAdapter(R.id.widget_task_list, serviceIntent);
            views.setEmptyView(R.id.widget_task_list, R.id.widget_task_empty);

            views.setTextViewText(R.id.widget_task_header_title, context.getString(titleRes));
            views.setTextViewText(R.id.widget_task_empty, context.getString(emptyRes));

            views.setPendingIntentTemplate(
                R.id.widget_task_list,
                WidgetDeepLinkHelper.createTaskTemplatePendingIntent(context, 3100 + appWidgetId)
            );

            views.setOnClickPendingIntent(
                R.id.widget_task_header_today,
                WidgetDeepLinkHelper.createViewPickerPendingIntent(context, 3001)
            );
            views.setOnClickPendingIntent(
                R.id.widget_task_ai_btn,
                WidgetDeepLinkHelper.createDeepLinkPendingIntent(
                    context,
                    "com.cadence.app://widget/consilium",
                    3002
                )
            );
            views.setOnClickPendingIntent(
                R.id.widget_task_add_btn,
                WidgetDeepLinkHelper.createQuickAddPendingIntent(context, 3003)
            );

            appWidgetManager.updateAppWidget(appWidgetId, views);
        }
    }
}
