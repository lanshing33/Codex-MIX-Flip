# 依赖与许可

这是独立社区客户端，与 OpenAI、Termux 或小米没有隶属或背书关系。
本仓库根据既有本地客户端更新。新增界面、任务管理、代码着色和简式公式排版使用平台 API 与标准库实现。

| 外部项目 | 许可与来源 | 使用方式 |
| --- | --- | --- |
| OpenAI Codex CLI | [Apache-2.0](https://github.com/openai/codex/blob/main/LICENSE) | 单独安装，以 stdio 调用 app-server |
| Termux App | [GPL-3.0-only 及其组件说明](https://github.com/termux/termux-app/blob/master/LICENSE.md) | 单独安装，通过 RUN_COMMAND Intent 启动本地脚本 |
| Python | [PSF 许可及历史条款](https://docs.python.org/3/license.html) | 运行桥接脚本 |
| Git | [GPL-2.0](https://github.com/git/git/blob/master/COPYING) | 可选，读取变更 |

上述外部程序与 Android SDK、JDK 均由使用者自行获取。源码和 APK 不打包这些程序、手机上的定制 CLI 启动器或登录材料。
构建工作流调用 GitHub 官方 checkout 和 upload-artifact 操作，仓库未复制其源码。
如修改分发内容，请重新核查随附文件的归属、许可证、署名和源代码提供义务。

本项目自身尚未授予额外开源许可。上游许可仅描述相应外部项目。

外屏兼容命令参考 [MixFlipTool](https://github.com/parallelcc/MixFlipTool) 的研究，仅调用系统窗口服务。未复制该项目源码或分发其二进制文件。
