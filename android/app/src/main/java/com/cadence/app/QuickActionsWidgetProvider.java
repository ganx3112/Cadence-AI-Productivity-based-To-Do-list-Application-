package com.cadence.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;

public class QuickActionsWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_quick_actions);
            views.setOnClickPendingIntent(
                R.id.btn_widget_today,
                WidgetDeepLinkHelper.createDeepLinkPendingIntent(
                    context,
                    "com.cadence.app://widget/today",
                    1001
                )
            );
            views.setOnClickPendingIntent(
                R.id.btn_widget_inbox,
                WidgetDeepLinkHelper.createDeepLinkPendingIntent(
                    context,
                    "com.cadence.app://widget/inbox",
                    1002
                )
            );
            views.setOnClickPendingIntent(
                R.id.btn_widget_ai,
                WidgetDeepLinkHelper.createDeepLinkPendingIntent(
                    context,
                    "com.cadence.app://widget/ai",
                    1003
                )
            );
            views.setOnClickPendingIntent(
                R.id.btn_widget_add,
                WidgetDeepLinkHelper.createDeepLinkPendingIntent(
                    context,
                    "com.cadence.app://widget/add",
                    1004
                )
            );
            appWidgetManager.updateAppWidget(appWidgetId, views);
        }
    }
}
