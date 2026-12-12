package com.cadence.app;

import android.os.Bundle;
import android.view.View;
import android.widget.RadioGroup;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;

public class WidgetViewPickerActivity extends AppCompatActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_widget_view_picker);

        View backdrop = findViewById(R.id.view_picker_backdrop);
        View card = findViewById(R.id.view_picker_card);
        RadioGroup group = findViewById(R.id.rg_widget_view_mode);
        TextView btnCancel = findViewById(R.id.btn_cancel_view_picker);

        String currentMode = WidgetDeepLinkHelper.getWidgetViewMode(this);
        if (WidgetDeepLinkHelper.VIEW_INBOX.equals(currentMode)) {
            group.check(R.id.rb_view_inbox);
        } else if (WidgetDeepLinkHelper.VIEW_UPCOMING.equals(currentMode)) {
            group.check(R.id.rb_view_upcoming);
        } else if (WidgetDeepLinkHelper.VIEW_NOTES.equals(currentMode)) {
            group.check(R.id.rb_view_notes);
        } else {
            group.check(R.id.rb_view_today);
        }

        backdrop.setOnClickListener(v -> finish());
        card.setOnClickListener(v -> {
            // Prevent outside dismissal when tapping inside card
        });
        btnCancel.setOnClickListener(v -> finish());

        group.setOnCheckedChangeListener((radioGroup, checkedId) -> {
            String nextMode = WidgetDeepLinkHelper.VIEW_TODAY;
            if (checkedId == R.id.rb_view_inbox) {
                nextMode = WidgetDeepLinkHelper.VIEW_INBOX;
            } else if (checkedId == R.id.rb_view_upcoming) {
                nextMode = WidgetDeepLinkHelper.VIEW_UPCOMING;
            } else if (checkedId == R.id.rb_view_notes) {
                nextMode = WidgetDeepLinkHelper.VIEW_NOTES;
            }
            WidgetDeepLinkHelper.setWidgetViewMode(this, nextMode);
            finish();
        });
    }
}
