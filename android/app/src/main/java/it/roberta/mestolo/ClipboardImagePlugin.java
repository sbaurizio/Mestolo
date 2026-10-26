package it.roberta.mestolo;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentResolver;
import android.content.Context;
import android.net.Uri;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;

/**
 * Reads an image copied to the clipboard (for example "Copy image" in Chrome), which the
 * Android WebView cannot do on its own. The image is only handed to the web layer, which
 * re-encodes it and stores it on the device.
 */
@CapacitorPlugin(name = "ClipboardImage")
public class ClipboardImagePlugin extends Plugin {

    private static final int MAX_BYTES = 40 * 1024 * 1024;

    @PluginMethod
    public void read(PluginCall call) {
        JSObject empty = new JSObject();
        ClipboardManager cm = (ClipboardManager) getContext().getSystemService(Context.CLIPBOARD_SERVICE);
        if (cm == null || !cm.hasPrimaryClip()) {
            call.resolve(empty);
            return;
        }
        ClipData clip;
        try {
            clip = cm.getPrimaryClip();
        } catch (SecurityException e) {
            call.resolve(empty);
            return;
        }
        if (clip == null) {
            call.resolve(empty);
            return;
        }
        ContentResolver resolver = getContext().getContentResolver();
        for (int i = 0; i < clip.getItemCount(); i++) {
            Uri uri = clip.getItemAt(i).getUri();
            if (uri == null || !ContentResolver.SCHEME_CONTENT.equals(uri.getScheme())) continue;
            try {
                String type = resolver.getType(uri);
                if (type == null || !type.startsWith("image/")) continue;
                byte[] bytes = readLimited(resolver, uri);
                if (bytes == null) continue;
                JSObject ret = new JSObject();
                ret.put("mimeType", type);
                ret.put("data", Base64.encodeToString(bytes, Base64.NO_WRAP));
                call.resolve(ret);
                return;
            } catch (Exception e) {
                // No permission for this item or unreadable: try the next one.
            }
        }
        call.resolve(empty);
    }

    private static byte[] readLimited(ContentResolver resolver, Uri uri) throws Exception {
        try (InputStream in = resolver.openInputStream(uri)) {
            if (in == null) return null;
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[64 * 1024];
            int n;
            int total = 0;
            while ((n = in.read(buf)) != -1) {
                total += n;
                if (total > MAX_BYTES) return null;
                out.write(buf, 0, n);
            }
            return out.toByteArray();
        }
    }
}
