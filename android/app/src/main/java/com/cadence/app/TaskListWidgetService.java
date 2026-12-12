package com.cadence.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

public class TaskListWidgetService extends RemoteViewsService {

    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        return new TaskRemoteViewsFactory(this.getApplicationContext());
    }

    private static final class WidgetTaskItem {
        final String id;
        final String title;
        final String meta;

        WidgetTaskItem(String id, String title, String meta) {
            this.id = id;
            this.title = title;
            this.meta = meta;
        }
    }

    private static final class TaskRemoteViewsFactory implements RemoteViewsFactory {

        private final Context context;
        private final List<WidgetTaskItem> items = new ArrayList<>();

        TaskRemoteViewsFactory(Context context) {
            this.context = context;
        }

        @Override
        public void onCreate() {
            loadTasks();
        }

        @Override
        public void onDataSetChanged() {
            loadTasks();
        }

        private void loadTasks() {
            items.clear();
            SharedPreferences prefs = context.getSharedPreferences(
                WidgetDeepLinkHelper.PREFS_NAME,
                Context.MODE_PRIVATE
            );
            String raw = prefs.getString(WidgetDeepLinkHelper.KEY_TASKS_JSON, "[]");
            try {
                JSONArray arr = new JSONArray(raw);
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject obj = arr.optJSONObject(i);
                    if (obj == null) continue;
                    String id = obj.optString("id", "");
                    String title = obj.optString("title", "Untitled task");
                    String dueDate = obj.optString("dueDate", "");
                    String dueTime = obj.optString("dueTime", "");
                    int priority = obj.optInt("priority", 4);
                    String projectName = obj.optString("projectName", "Inbox");

                    StringBuilder metaBuilder = new StringBuilder();
                    metaBuilder.append("P").append(priority);
                    if (!projectName.isEmpty()) {
                        metaBuilder.append(" · ").append(projectName);
                    }
                    if (!dueDate.isEmpty()) {
                        metaBuilder.append(" · ").append(dueDate);
                    }
                    if (!dueTime.isEmpty()) {
                        metaBuilder.append(" ").append(dueTime);
                    }

                    items.add(new WidgetTaskItem(id, title, metaBuilder.toString()));
                }
            } catch (Exception ignored) {
                // ignore malformed JSON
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
            if (position < 0 || position >= items.size()) {
                return null;
            }
            WidgetTaskItem item = items.get(position);
            RemoteViews rv = new RemoteViews(context.getPackageName(), R.layout.widget_task_list_item);
            rv.setTextViewText(R.id.widget_item_title, item.title);
            rv.setTextViewText(R.id.widget_item_meta, item.meta);

            if (!item.id.isEmpty()) {
                Intent fillInIntent = new Intent();
                fillInIntent.setData(Uri.parse("com.cadence.app://widget/task/" + Uri.encode(item.id)));
                rv.setOnClickFillInIntent(R.id.widget_task_item_root, fillInIntent);
            }
            return rv;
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
