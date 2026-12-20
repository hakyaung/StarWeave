package app.starweave.sky;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.xml.parsers.DocumentBuilderFactory;
import org.junit.Test;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;

public class AndroidPackageTest {
    private static final Path SOURCE = Path.of("src/main");
    private static final Path WEB = SOURCE.resolve("assets/public");

    @Test
    public void bundledEntryPointHasLocalScriptAndStyle() throws Exception {
        String html = new String(Files.readAllBytes(WEB.resolve("index.html")), StandardCharsets.UTF_8);
        Matcher assets = Pattern.compile("(?:src|href)=\"/(assets/[^\"]+)\"").matcher(html);
        boolean script = false;
        boolean style = false;
        while (assets.find()) {
            String path = assets.group(1);
            assertTrue(path, Files.size(WEB.resolve(path)) > 0);
            script |= path.endsWith(".js");
            style |= path.endsWith(".css");
        }
        assertTrue("Rebuild the web app and run cap sync", script && style);
    }

    @Test
    public void offlineExplorationIncludesMapsAndIllustrations() throws Exception {
        for (String map : new String[]{"Earth", "Moon", "Mars", "Jupiter", "Saturn", "ring", "sky"}) {
            assertTrue(map, Files.size(WEB.resolve("maps/" + map + ".webp")) > 0);
        }
        try (var files = Files.list(WEB.resolve("illustrations"))) {
            assertEquals(85L, files.filter(path -> path.toString().endsWith(".png")).count());
        }
    }

    @Test
    public void virtualSkyRemainsAvailableWithoutCameraHardware() throws Exception {
        var xml = DocumentBuilderFactory.newInstance().newDocumentBuilder()
            .parse(SOURCE.resolve("AndroidManifest.xml").toFile());
        NodeList features = xml.getElementsByTagName("uses-feature");
        boolean optional = false;
        for (int i = 0; i < features.getLength(); i++) {
            Element feature = (Element) features.item(i);
            if ("android.hardware.camera".equals(feature.getAttribute("android:name"))) {
                optional = "false".equals(feature.getAttribute("android:required"));
            }
        }
        assertTrue("Allow installation on tablets without a camera", optional);
    }
}
