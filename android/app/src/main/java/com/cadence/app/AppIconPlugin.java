package com.cadence.app;

import android.content.ComponentName;
import android.content.pm.PackageManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.LinkedHashMap;
import java.util.Map;

@CapacitorPlugin(name = "AppIcon")
public class AppIconPlugin extends Plugin {

    private static final Map<String, String> ALIASES = new LinkedHashMap<>();

    static {
        ALIASES.put("midnight_purple", "com.cadence.app.MainActivityMidnightPurple");
        ALIASES.put("crimson_red", "com.cadence.app.MainActivityCrimsonRed");
        ALIASES.put("ocean_blue", "com.cadence.app.MainActivityOceanBlue");
        ALIASES.put("emerald_green", "com.cadence.app.MainActivityEmeraldGreen");
    }

    @PluginMethod
    public void setIcon(PluginCall call) {
        String variant = call.getString("variant", "midnight_purple");
        String targetClass = ALIASES.get(variant);
        if (targetClass == null) {
            call.reject("Unknown app icon variant: " + variant);
            return;
        }

        PackageManager pm = getContext().getPackageManager();
        String pkg = getContext().getPackageName();

        // Enable target alias first so there is always an active launcher component
        pm.setComponentEnabledSetting(
            new ComponentName(pkg, targetClass),
            PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
            PackageManager.DONT_KILL_APP
        );

        for (Map.Entry<String, String> entry : ALIASES.entrySet()) {
            if (!entry.getValue().equals(targetClass)) {
                pm.setComponentEnabledSetting(
                    new ComponentName(pkg, entry.getValue()),
                    PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                    PackageManager.DONT_KILL_APP
                );
            }
        }

        JSObject ret = new JSObject();
        ret.put("variant", variant);
        call.resolve(ret);
    }
}
