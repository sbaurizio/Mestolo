package app.mestolo;

import android.os.Bundle;
import android.os.Environment;
import com.getcapacitor.BridgeActivity;
import java.io.File;

public class MainActivity extends BridgeActivity {

    // A photo taken with the camera is first written here by the camera app; the web layer then
    // keeps its own resized copy without metadata, so the original is only a temporary file.
    private static final long CAMERA_TEMP_MAX_AGE_MS = 60 * 60 * 1000;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ClipboardImagePlugin.class);
        registerPlugin(SystemBarsThemePlugin.class);
        super.onCreate(savedInstanceState);
        // Older than an hour: never a photo still being taken.
        deleteCameraTempFiles(CAMERA_TEMP_MAX_AGE_MS);
    }

    @Override
    public void onDestroy() {
        if (isFinishing()) deleteCameraTempFiles(0);
        super.onDestroy();
    }

    private void deleteCameraTempFiles(long minAgeMs) {
        File dir = getExternalFilesDir(Environment.DIRECTORY_PICTURES);
        File[] files = dir == null ? null : dir.listFiles();
        if (files == null) return;
        long now = System.currentTimeMillis();
        for (File f : files) {
            if (f.isFile() && f.getName().startsWith("JPEG_") && now - f.lastModified() >= minAgeMs) {
                //noinspection ResultOfMethodCallIgnored
                f.delete();
            }
        }
    }
}
