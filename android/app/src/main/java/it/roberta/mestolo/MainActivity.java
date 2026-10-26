package it.roberta.mestolo;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ClipboardImagePlugin.class);
        registerPlugin(SystemBarsThemePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
