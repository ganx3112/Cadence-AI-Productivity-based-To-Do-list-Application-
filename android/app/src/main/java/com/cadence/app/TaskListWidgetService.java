package com.cadence.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Paint;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

public class TaskListWidgetService extends RemoteViewsService {

    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        return new TaskListRemoteViewsFactory(getApplicationContext());
    }

    private static final class TaskListRemoteViewsFactory implements RemoteViewsFactory {

        private final Context context;
        private final List<JSONObject> items = new ArrayList<>();
        private boolean isNotesMode = false;

        TaskListRemoteViewsFactory(Context context) {
            this.context = context;
        }

        @Override
        public void onCreate() {
            loadItems();
        }

        @Override
        public void onDataSetChanged() {
            loadItems();
        }

        private void loadItems() {
            items.clear();
            SharedPreferences prefs = context.getSharedPreferences(
                WidgetDeepLinkHelper.PREFS_NAME,
                Context.MODE_PRIVATE
            );
            String viewMode = WidgetDeepLinkHelper.getWidgetViewMode(context);
            isNotesMode = WidgetDeepLinkHelper.VIEW_NOTES.equals(viewMode);

            if (isNotesMode) {
                String notesJson = prefs.getString(WidgetDeepLinkHelper.KEY_NOTES_JSON, "[]");
                try {
                    JSONArray array = new JSONArray(notesJson);
                    for (int i = 0; i < array.length(); i++) {
                        JSONObject obj = array.optJSONObject(i);
                        if (obj != null) {
                            items.add(obj);
                        }
                    }
                } catch (Exception ignored) {
                    // Ignore malformed note JSON
                }
                return;
            }

            String tasksJson = prefs.getString(WidgetDeepLinkHelper.KEY_TASKS_JSON, "[]");
            String todayKey = WidgetDeepLinkHelper.getTodayDateKey();
            try {
                JSONArray array = new JSONArray(tasksJson);
                for (int i = 0; i < array.length(); i++) {
                    JSONObject obj = array.optJSONObject(i);
                    if (obj == null) continue;
                    String dueDate = obj.optString("dueDate", "");
                    String projectId = obj.optString("projectId", "inbox");

                    if (WidgetDeepLinkHelper.VIEW_TODAY.equals(viewMode)) {
                        if (!dueDate.isEmpty() && dueDate.compareTo(todayKey) <= 0) {
                            items.add(obj);
                        }
                    } else if (WidgetDeepLinkHelper.VIEW_INBOX.equals(viewMode)) {
                        if (projectId.isEmpty() || "inbox".equals(projectId)) {
                            items.add(obj);
                        }
                    } else if (WidgetDeepLinkHelper.VIEW_UPCOMING.equals(viewMode)) {
                        if (!dueDate.isEmpty()) {
                            items.add(obj);
                        }
                    } else {
                        items.add(obj);
                    }
                }
            } catch (Exception ignored) {
                // Ignore malformed JSON
            }
        }

        @Override
        public void onDestroy() {
            items.clear();
        }

        @Override
        public int getCount() {
            return items.size();
        }

        @Override
        public RemoteViews getViewAt(int position) {
            RemoteViews views = new RemoteViews(
                context.getPackageName(),
                R.layout.widget_task_list_item
            );
            if (position < 0 || position >= items.size()) {
                return views;
            }

            JSONObject item = items.get(position);
            String id = item.optString("id", "");

            if (isNotesMode) {
                String title = item.optString("title", "Untitled Note");
                String body = item.optString("body", "").replaceAll("\\s+", " ").trim();
                boolean pinned = item.optBoolean("isPinned", false);

                views.setTextViewText(R.id.widget_item_title, title);
                views.setInt(
                    R.id.widget_item_title,
                    "setPaintFlags",
                    Paint.ANTI_ALIAS_FLAG
                );
                views.setTextColor(R.id.widget_item_title, 0xFFF8FAFC);

                if (body.isEmpty()) {
                    views.setViewVisibility(R.id.widget_item_meta, View.GONE);
                } else {
                    views.setViewVisibility(R.id.widget_item_meta, View.VISIBLE);
                    views.setTextViewText(R.id.widget_item_meta, body);
                }

                views.setImageViewResource(R.id.widget_item_icon, R.drawable.ic_widget_note);
                views.setTextViewText(R.id.widget_item_priority, pinned ? "PIN" : "");

                Intent openIntent = new Intent();
                openIntent.putExtra(WidgetDeepLinkHelper.EXTRA_ITEM_ACTION, "open");
                openIntent.putExtra(WidgetDeepLinkHelper.EXTRA_TASK_ID, id);
                openIntent.putExtra(
                    WidgetDeepLinkHelper.EXTRA_DEEP_LINK_URL,
                    "com.cadence.app://widget/note/" + Uri.encode(id)
                );
                views.setOnClickFillInIntent(R.id.widget_item_checkbox_wrap, openIntent);
                views.setOnClickFillInIntent(R.id.widget_item_body, openIntent);
                return views;
            }

            String title = item.optString("title", "Untitled Task");
            String dueDate = item.optString("dueDate", "");
            String dueTime = item.optString("dueTime", "");
            String projectName = item.optString("projectName", "Inbox");
            int priority = item.optInt("priority", 4);
            boolean completed = item.optBoolean("completed", false);

            views.setTextViewText(R.id.widget_item_title, title);
            if (completed) {
                views.setInt(
                    R.id.widget_item_title,
                    "setPaintFlags",
                    Paint.ANTI_ALIAS_FLAG | Paint.STRIKE_THRU_TEXT_FLAG
                );
                views.setTextColor(R.id.widget_item_title, 0xFF64748B);
                views.setImageViewResource(
                    R.id.widget_item_icon,
                    R.drawable.ic_widget_circle_checked
                );
            } else {
                views.setInt(
                    R.id.widget_item_title,
                    "setPaintFlags",
                    Paint.ANTI_ALIAS_FLAG
                );
                views.setTextColor(R.id.widget_item_title, 0xFFF8FAFC);
                views.setImageViewResource(
                    R.id.widget_item_icon,
                    R.drawable.ic_widget_circle_unchecked
                );
            }

            StringBuilder meta = new StringBuilder(projectName);
            if (!dueDate.isEmpty()) {
                meta.append(" · ").append(dueDate);
                if (!dueTime.isEmpty()) {
                    meta.append(" ").append(dueTime);
                }
            }
            views.setViewVisibility(R.id.widget_item_meta, View.VISIBLE);
            views.setTextViewText(R.id.widget_item_meta, meta.toString());
            views.setTextViewText(
                R.id.widget_item_priority,
                priority < 4 ? "P" + priority : ""
            );

            Intent toggleIntent = new Intent();
            toggleIntent.putExtra(WidgetDeepLinkHelper.EXTRA_ITEM_ACTION, "toggle");
            toggleIntent.putExtra(WidgetDeepLinkHelper.EXTRA_TASK_ID, id);
            views.setOnClickFillInIntent(R.id.widget_item_checkbox_wrap, toggleIntent);

            Intent openIntent = new Intent();
            openIntent.putExtra(WidgetDeepLinkHelper.EXTRA_ITEM_ACTION, "open");
            openIntent.putExtra(WidgetDeepLinkHelper.EXTRA_TASK_ID, id);
            openIntent.putExtra(
                WidgetDeepLinkHelper.EXTRA_DEEP_LINK_URL,
                "com.cadence.app://widget/task/" + Uri.encode(id)
            );
            views.setOnClickFillInIntent(R.id.widget_item_body, openIntent);

            return views;
        }

        @Override
        public RemoteViews getLoadingView() {
            return null;
        }

        @Override
        public int getViewTypeCount() {
            return 1;
        }

        @Override
        public long getItemId(int position) {
            return position;
        }

        @Override
        public boolean hasStableIds() {
            return false;
        }
    }
}
