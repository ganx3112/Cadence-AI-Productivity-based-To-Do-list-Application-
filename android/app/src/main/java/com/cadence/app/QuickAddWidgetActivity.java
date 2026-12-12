package com.cadence.app;

import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;

public class QuickAddWidgetActivity extends AppCompatActivity {

    private String selectedKind = "task";
    private String selectedTarget = "today";

    private TextView btnKindTask;
    private TextView btnKindNote;
    private TextView btnTargetToday;
    private TextView btnTargetInbox;
    private LinearLayout targetGroup;
    private EditText inputText;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (getWindow() != null) {
            WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
            getWindow().setSoftInputMode(
                WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
                    | WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE
            );
        }
        setContentView(R.layout.activity_quick_add_widget);

        View backdrop = findViewById(R.id.quick_add_backdrop);
        View sheet = findViewById(R.id.quick_add_sheet);

        ViewCompat.setOnApplyWindowInsetsListener(backdrop, (view, windowInsets) -> {
            Insets imeInsets = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
            Insets systemBars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars());
            int bottomInset = Math.max(imeInsets.bottom, systemBars.bottom);
            view.setPadding(
                systemBars.left,
                systemBars.top,
                systemBars.right,
                bottomInset
            );
            return WindowInsetsCompat.CONSUMED;
        });
        ViewCompat.requestApplyInsets(backdrop);

        btnKindTask = findViewById(R.id.btn_kind_task);
        btnKindNote = findViewById(R.id.btn_kind_note);
        btnTargetToday = findViewById(R.id.btn_target_today);
        btnTargetInbox = findViewById(R.id.btn_target_inbox);
        targetGroup = findViewById(R.id.quick_add_target_group);
        inputText = findViewById(R.id.input_quick_add_text);
        TextView btnClose = findViewById(R.id.btn_close_quick_add);
        TextView btnSubmit = findViewById(R.id.btn_submit_quick_add);

        String currentMode = WidgetDeepLinkHelper.getWidgetViewMode(this);
        if (WidgetDeepLinkHelper.VIEW_NOTES.equals(currentMode)) {
            selectedKind = "note";
        } else if (WidgetDeepLinkHelper.VIEW_INBOX.equals(currentMode)) {
            selectedTarget = "inbox";
        }

        backdrop.setOnClickListener(v -> finish());
        sheet.setOnClickListener(v -> {
            // Consume clicks inside the sheet so backdrop does not dismiss
        });
        btnClose.setOnClickListener(v -> finish());

        btnKindTask.setOnClickListener(v -> {
            selectedKind = "task";
            updateUiState();
        });
        btnKindNote.setOnClickListener(v -> {
            selectedKind = "note";
            updateUiState();
        });

        btnTargetToday.setOnClickListener(v -> {
            selectedTarget = "today";
            updateUiState();
        });
        btnTargetInbox.setOnClickListener(v -> {
            selectedTarget = "inbox";
            updateUiState();
        });

        btnSubmit.setOnClickListener(v -> submitAndClose());

        inputText.setOnEditorActionListener((v, actionId, event) -> {
            if (
                actionId == EditorInfo.IME_ACTION_SEND
                    || (event != null
                        && event.getKeyCode() == KeyEvent.KEYCODE_ENTER
                        && event.getAction() == KeyEvent.ACTION_DOWN)
            ) {
                submitAndClose();
                return true;
            }
            return false;
        });

        updateUiState();
        inputText.post(() -> {
            inputText.requestFocus();
            InputMethodManager imm = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
            if (imm != null) {
                imm.showSoftInput(inputText, InputMethodManager.SHOW_IMPLICIT);
            }
        });
    }

    private void updateUiState() {
        boolean isTask = "task".equals(selectedKind);
        btnKindTask.setBackgroundResource(
            isTask ? R.drawable.widget_pill_selected_bg : R.drawable.widget_pill_unselected_bg
        );
        btnKindTask.setTextColor(isTask ? 0xFFFFFFFF : 0xFF94A3B8);

        btnKindNote.setBackgroundResource(
            !isTask ? R.drawable.widget_pill_selected_bg : R.drawable.widget_pill_unselected_bg
        );
        btnKindNote.setTextColor(!isTask ? 0xFFFFFFFF : 0xFF94A3B8);

        targetGroup.setVisibility(isTask ? View.VISIBLE : View.INVISIBLE);
        inputText.setHint(
            isTask
                ? R.string.widget_quick_add_task_hint
                : R.string.widget_quick_add_note_hint
        );

        boolean isToday = "today".equals(selectedTarget);
        btnTargetToday.setBackgroundResource(
            isToday ? R.drawable.widget_pill_selected_bg : R.drawable.widget_pill_unselected_bg
        );
        btnTargetToday.setTextColor(isToday ? 0xFFFFFFFF : 0xFF94A3B8);

        btnTargetInbox.setBackgroundResource(
            !isToday ? R.drawable.widget_pill_selected_bg : R.drawable.widget_pill_unselected_bg
        );
        btnTargetInbox.setTextColor(!isToday ? 0xFFFFFFFF : 0xFF94A3B8);
    }

    private void submitAndClose() {
        String text = inputText.getText() != null ? inputText.getText().toString().trim() : "";
        if (text.isEmpty()) {
            inputText.requestFocus();
            return;
        }
        WidgetDeepLinkHelper.enqueueWidgetAddInPrefs(this, selectedKind, text, selectedTarget);
        finish();
    }
}
