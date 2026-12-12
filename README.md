# Codex MIX Flip 1.0

独立 Android 客户端，连接运行在本机 Termux 的 Codex CLI。界面为简体中文。面向 Android 11 及以上系统，在小米 MIX Flip 上开发。版本名称统一为 1.0，内部 versionCode 为 5，以便相同签名的旧测试版覆盖升级。

## 使用

- 点标题栏的连接状态进入运行管理，查看起始时间对应的耗时、审批、队列和最近结果。可暂停和恢复整个队列、取消单条排队消息、停止整条任务、重新连接，空闲时可退出服务。
- 最多并行 3 个会话，每个会话再排队 12 条文字消息。切换项目和对话前请留意共享目录中的写入冲突。停止或失败会取消该会话余下队列，已经执行的命令可能留下改动。
- 在任务执行时输入文字，点「立即引导」补充当前要求，或「排队发送」等待下一轮。更多菜单可请求 Codex 压缩上下文。用量面板显示模型回传的上下文统计。
- 支持历史记录、搜索、置顶、草稿、归档、Markdown 导出、项目浏览和 Git 差异。代码块可复制，有基础关键词着色。公式支持行内上下标、常用希腊字母、简单分数和根号，复杂 TeX 会保留部分原文。
- Android 分享支持纯文本和单张图片。附件最多 5 个，单次导入 8 MiB，导入会在项目中保留副本。PNG、JPEG、WebP 可直接传给模型，UTF-8 文本每份截取前 32 KB。确认发送前请核对内容。
- 「更多 → 语音与系统集成」提供通知、默认助理设置入口、悬浮球、快捷设置磁贴、桌面启动小组件和自动朗读。也可从系统选择文字或从输入栏启动语音识别。语音处理由设备上的识别及 TTS 服务提供。缺少识别服务时会打开键盘，可点输入法上的麦克风。没有朗读引擎时请先配置系统 TTS。点通知进入运行管理。按钮映射和外屏启动取决于 ROM，紧凑布局按窗口尺寸生效。

## 准备环境

1. 从 [Termux 官方项目](https://github.com/termux/termux-app) 安装 Termux。安装 Python、Git 和能在当前 Android 环境中正常工作的 [Codex CLI](https://github.com/openai/codex)。要求 python、bash、codex 位于 Termux 的 PATH。先在 Termux 验证 codex --version、codex login status 及 codex app-server --listen stdio://。测试基线使用已配置的 0.177.3。部分 ARM64 环境需另配兼容运行时，仓库未提供设备专用二进制。
2. 按 [RUN_COMMAND 说明](https://github.com/termux/termux-app/wiki/RUN_COMMAND-Intent) 在 ~/.termux/termux.properties 中设置 allow-external-apps=true，运行 termux-reload-settings。仅给可信客户端授权。
3. 在 Termux 中进入本仓库目录，执行以下命令。旧版用户先备份同名脚本并结束旧任务。

```sh
mkdir -p ~/work
install -m 600 bridge.py manager.py ~/
```

4. 小米澎湃 OS 请在「自启动管理」中允许 Termux 自启动。客户端通过前台服务唤起 Termux 的 RunCommandService，连接时可以直接打开 Codex。若连接超时，点标题栏状态进入运行管理查看诊断和自启动设置。
5. 安装自己签名的 APK，允许执行 Termux 命令。在系统集成页面按需开启通知等权限。更新脚本前先在运行管理中退出服务。

## 构建及测试

Linux 或 WSL，JDK 17、Android SDK Platform 35、Build Tools 35.0.0、Python 3.10+、Node.js 18+。设置 ANDROID_HOME。工作流仅生成未签名 APK。首次构建可以自行生成签名，妥善保存到仓库外。

```sh
python3 tests/test_manager.py
for f in assets/*.js; do node --check "$f"; done
keytool -genkeypair -keystore "$HOME/cx-release.jks" -alias mobile -keyalg RSA -keysize 3072 -validity 10000
CX_KEYSTORE="$HOME/cx-release.jks" bash build.sh
adb install -r build/Codex.apk
```

已有签名时跳过 keytool。新密钥签名与旧版不兼容，请保留原签名和本机历史。tests/test_manager.py 使用临时目录和模拟 CLI，覆盖并行、排队、断线重连、拒绝与批准、引导、停止、压缩和退出。tests/run.sh 用于已将源码放在 ~/.cxcheck 的 Termux，另调用一次真实模型，会消耗少量额度。

## 运行及安全说明

服务通过带一次性随机值的本机回环连接与 Termux 通信。独立管理进程在 Termux 私有目录监听 Unix socket，保存运行队列和未确认的最终事件。界面重连时同步任务和待审批项。系统结束管理进程、强制停止 Termux 或重启设备会丢失内存中的活动任务。历史和草稿保存在应用私有空间，导出可能包含敏感命令与结果。

工作目录是起始位置。经批准的终端命令拥有 Termux 用户权限，可访问其文件和网络，默认超时 120 秒。停止操作不负责回滚或清理自行脱离进程组的外部程序。请在审批前阅读完整命令。云端推理需要网络及可用账号。

详见 [依赖与许可](NOTICE.md)。
