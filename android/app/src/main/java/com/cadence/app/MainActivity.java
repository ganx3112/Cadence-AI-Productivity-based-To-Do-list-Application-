package com.cadence.app;

import android.content.Intent;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppIconPlugin.class);
        registerPlugin(CadenceWidgetBridgePlugin.class);
        captureWidgetLaunchRoute(getIntent(), false);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        setIntent(intent);
        super.onNewIntent(intent);
        captureWidgetLaunchRoute(intent, true);
    }

    private void captureWidgetLaunchRoute(Intent intent, boolean notifyActivePlugin) {
        String route = WidgetDeepLinkHelper.extractWidgetRouteFromIntent(intent);
        if (route == null || route.isEmpty()) return;
        WidgetDeepLinkHelper.savePendingWidgetRoute(this, route);
        if (notifyActivePlugin) {
            CadenceWidgetBridgePlugin.emitWidgetLaunch(route);
        }
    }
}
