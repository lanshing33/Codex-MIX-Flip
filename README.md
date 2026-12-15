# Codex MIX Flip 1.2

独立 Android 客户端，连接运行在本机 Termux 的 Codex CLI。界面为简体中文。面向 Android 11 及以上系统，在小米 MIX Flip 上开发。本版 versionCode 为 8，以便相同签名的旧测试版覆盖升级。

## 使用

输入栏上方点「普通 · 逐次确认」选择下一条消息的执行身份与审批方式。切换会话或发送后恢复本机默认值。重新生成和排队各自使用单独的选择。运行管理会显示每个任务的权限。

- 权限面板底部可将「双 Root · 全自动」设为本机默认值，也可随时恢复普通默认值。工程模式会为 Codex CLI 请求完整访问和自动执行（danger-full-access / never），移除客户端额外的行为提示。新会话的 phone_terminal 支持 route 参数选 app 或 termux，默认走应用，派发前客户端离线时走 Termux。每条命令只交给一个通道，已派发的命令不会自动重试。两端都需要系统授权。
- 普通身份用 Termux Bash。「Root 超级用户」在 su 支持 --mount-master 时使用全局挂载视图，挂载操作可能影响全系统。按当前 Android 用户进入 Termux 项目，目录不可用时停止执行。选 Root 时，仅 phone_terminal 命令按次调用系统 su 和系统 shell。「Root · Termux」使用 Termux 已有授权，「Root 超级用户」由 Android 客户端单独请求授权，请在超级用户管理器中选择对应应用。无授权会明确失败。普通模式不会主动提权，若 Termux 已有 su 权限，普通模式也可能通过其他命令获得该权限。建议仅给必要的应用授权。Root 创建的文件可能需要恢复普通用户所有权。
- 全自动会批准本轮终端命令、CLI 命令和文件请求，phone_terminal 命令内容记入对话。外部服务的登录和交互仍交由本人处理。Root 加全自动具有系统读写能力，须特别留意不可信的文件与网页。停止不会撤销已执行的更改。结束进程或失去连接后，已启动的系统子进程可能继续运行。
- 外屏在 MIX Flip 国行 OS4 上通过设备端窗口兼容规则接入。首次配置后进入系统设置 → 外屏 → 外屏应用添加 Codex 终端。规则仅针对 local.cx.mobile，随系统版本可能变化。参见 [MixFlipTool](https://github.com/parallelcc/MixFlipTool) 的兼容性研究，项目未打包该工具或模块。

- 发送后按消息编号核对回执，超时恢复草稿。结束时按任务编号释放状态。运行中定期同步，CLI 长时间静默时核查当前轮次，确认结束后继续派发。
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

已有签名时跳过 keytool。新密钥签名与旧版不兼容，请保留原签名和本机历史。tests/test_manager.py 使用临时目录和模拟 CLI，覆盖并行、排队、断线重连、拒绝与批准、引导、停止、压缩和退出。在 Termux 用 bash tests/run.sh --live 可另调用一次真实模型，会消耗少量额度。

## 运行及安全说明

服务通过带一次性随机值的本机回环连接与 Termux 通信。独立管理进程在 Termux 私有目录监听 Unix socket，保存运行队列和未确认的最终事件。界面重连时同步任务和待审批项。系统结束管理进程、强制停止 Termux 或重启设备会丢失内存中的活动任务。历史和草稿保存在应用私有空间，导出可能包含敏感命令与结果。

工作目录是起始位置。普通终端命令使用 Termux 用户权限，Root 终端命令使用超级用户权限，可访问其文件和网络，默认超时 120 秒。停止操作不负责回滚或清理自行脱离进程组的外部程序。请在审批前阅读完整命令。云端推理需要网络及可用账号。

详见 [依赖与许可](NOTICE.md)。

## MIX Flip 外屏

在已授权调试的电脑上运行以下命令，确认返回 `applied policy:allowstart` 后，到「设置 → 外屏 → 外屏应用」添加 Codex 终端。

```sh
adb shell dumpsys window -setForceDisplayCompatMode local.cx.mobile allowstart
```

如果重启或升级后规则被系统重置，可再次运行。移除外屏快捷方式可直接在同一设置页操作。此命令仅在支持该指令的 HyperOS 版本上生效。
