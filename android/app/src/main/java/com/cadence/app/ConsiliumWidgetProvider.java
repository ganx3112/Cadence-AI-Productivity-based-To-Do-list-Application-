package com.cadence.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;

public class ConsiliumWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_consilium);
            views.setOnClickPendingIntent(
                R.id.widget_consilium_root,
                WidgetDeepLinkHelper.createDeepLinkPendingIntent(
                    context,
                    "com.cadence.app://widget/consilium",
                    4001
                )
            );
            appWidgetManager.updateAppWidget(appWidgetId, views);
        }
    }
}
