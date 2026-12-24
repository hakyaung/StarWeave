package app.starweave.sky;

import static org.junit.Assert.*;

import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.res.XmlResourceParser;
import android.net.Uri;
import android.webkit.WebSettings;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.Shadows;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowWebView;
import org.xmlpull.v1.XmlPullParser;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = { 28, 36 })
public class LaunchTest {
    @Test
    public void launcherOpensLocalCapacitorBridge() {
        var app = RuntimeEnvironment.getApplication();
        Intent launch = app.getPackageManager().getLaunchIntentForPackage(app.getPackageName());
        assertNotNull(launch);
        assertEquals(MainActivity.class.getName(), launch.getComponent().getClassName());
        assertEquals(0, app.getApplicationInfo().flags & ApplicationInfo.FLAG_ALLOW_BACKUP);
        // Robolectric provides a simulated WebView without a system package.
        PackageInfo webView = new PackageInfo();
        webView.packageName = "com.google.android.webview";
        webView.versionName = "135.0.0.0";
        ShadowWebView.setCurrentWebViewPackage(webView);
        try (var controller = Robolectric.buildActivity(MainActivity.class, launch).setup()) {
            var bridge = controller.get().getBridge();
            assertNotNull(bridge);
            var url = Uri.parse(bridge.getAppUrl());
            assertEquals("https", url.getScheme());
            assertEquals("localhost", url.getHost());
            assertNotNull(bridge.getWebView());
            assertEquals(bridge.getAppUrl(), Shadows.shadowOf(bridge.getWebView()).getLastLoadedUrl());
            // Only debug builds may use the API on the PC that runs the emulator.
            boolean debug = (app.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
            assertEquals(
                debug ? WebSettings.MIXED_CONTENT_ALWAYS_ALLOW : WebSettings.MIXED_CONTENT_NEVER_ALLOW,
                bridge.getWebView().getSettings().getMixedContentMode()
            );
            int network = app.getResources().getIdentifier("network_security_config", "xml", app.getPackageName());
            assertEquals(debug, network != 0);
            assertNotNull(bridge.getPlugin("Geolocation"));
            assertNotNull(bridge.getPlugin("LocalNotifications"));
        }
    }

    @Test
    public void cordovaCanResolveGeneratedConfigByName() throws Exception {
        var app = RuntimeEnvironment.getApplication();
        int id = app.getResources().getIdentifier("config", "xml", app.getPackageName());
        assertNotEquals(0, id);
        try (XmlResourceParser xml = app.getResources().getXml(id)) {
            int event = xml.next();
            while (event != XmlPullParser.START_TAG && event != XmlPullParser.END_DOCUMENT) {
                event = xml.next();
            }
            assertEquals(XmlPullParser.START_TAG, event);
            assertEquals("widget", xml.getName());
        }
    }
}
