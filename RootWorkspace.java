package local.cx.mobile;

import java.io.IOException;

final class RootWorkspace {
    private RootWorkspace() {}

    static String script(int user, String project, String marker, String command) throws IOException {
        if (user < 0) throw new IOException();
        if (!project.isEmpty()) {
            for (String part : project.split("/", -1)) {
                if (part.isEmpty() || part.startsWith(".") || part.indexOf(0) >= 0) throw new IOException();
            }
        }
        // Android app mount namespaces can hide /data/data even for a su child.
        String home = "/data/user/" + user + "/com.termux/files/home";
        String relative = "/work" + (project.isEmpty() ? "" : "/" + project);
        String suffix = "'" + relative.replace("'", "'\\''") + "'";
        return "if [ \"$(/system/bin/id -u)\" != 0 ]; then exit 126; fi\n"
            + "echo " + marker + "\numask 077\n"
            + "HOME=" + home + "\n"
            + (user == 0 ? "if [ ! -d \"$HOME\"" + suffix + " ]; then HOME=/data/data/com.termux/files/home; fi\n" : "")
            + "export HOME\n"
            + "cd \"$HOME\"" + suffix + " || { echo 'Root 无法进入所选项目，请检查 Termux 目录。命令未执行。' >&2; exit 125; }\n"
            + command;
    }
}
