package it.roberta.mestolo;

import android.graphics.Color;
import android.view.Window;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Matches the phone's status and navigation bars to the theme chosen inside the app:
 * the colour behind the bars and light or dark icons (clock, battery...).
 */
@CapacitorPlugin(name = "SystemBarsTheme")
public class SystemBarsThemePlugin extends Plugin {

    @PluginMethod
    public void apply(PluginCall call) {
        String background = call.getString("background", "");
        boolean dark = Boolean.TRUE.equals(call.getBoolean("dark", false));
        if (background == null || !background.matches("^#[0-9A-Fa-f]{6}$")) {
            call.reject("background must be a #RRGGBB colour");
            return;
        }
        int color = Color.parseColor(background);
        getBridge().executeOnMainThread(() -> {
            Window window = getActivity().getWindow();
            // On WebView versions that do not draw under the bars, this colour shows behind them.
            window.getDecorView().setBackgroundColor(color);
            WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, window.getDecorView());
            controller.setAppearanceLightStatusBars(!dark);
            controller.setAppearanceLightNavigationBars(!dark);
            call.resolve();
        });
    }
}
