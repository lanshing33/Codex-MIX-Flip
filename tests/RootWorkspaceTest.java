package local.cx.mobile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

public class RootWorkspaceTest {
    public static void main(String[] args) throws Exception {
        Path base = Files.createTempDirectory("cx");
        String project = "a 'quoted' folder/sub";
        Path target = Files.createDirectories(base.resolve("work").resolve(project));
        for (String folder : new String[]{project, "missing"}) {
            String script = RootWorkspace.script(10, folder, "test", "pwd")
                .replace("/system/bin/id -u", "echo 0")
                .replace("/data/user/10/com.termux/files/home", base.toString());
            if (script.contains("/data/data/")) throw new AssertionError("Wrong user fallback");
            Process process = new ProcessBuilder("sh", "-c", script).start();
            String result = new String(process.getInputStream().readAllBytes()).trim();
            boolean missing = folder.equals("missing");
            if (process.waitFor() != (missing ? 125 : 0) ||
                !result.equals(missing ? "test" : "test\n" + target)) throw new AssertionError(result);
        }
        try {
            RootWorkspace.script(0, "../escape", "test", "pwd");
            throw new AssertionError("Invalid project accepted");
        } catch (IOException expected) {}
    }
}
