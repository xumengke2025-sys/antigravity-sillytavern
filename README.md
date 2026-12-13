# 反重力酒馆 · Antigravity SillyTavern

在 Antigravity 桌面版的 Plugins 面板里运行 SillyTavern 1.19.1。酒馆管理角色、世界书和聊天记录，官方 Antigravity CLI 通过 ACP 执行角色回合。默认场景采用原创江南夜渡背景。

![酒馆背景](overlay/canal-night.jpg)

## Windows 安装

1. 安装 Git、Node.js 22 或更高版本（含 npm）、支持 MCP Apps 的 Antigravity 桌面版。使用 ACP 还需要官方 Antigravity CLI。新终端中运行 `agy acp --help` 确认可用；第一次可运行 `agy` 完成官方登录。插件也识别默认安装位置 `%LOCALAPPDATA%\agy\bin\agy.exe`。[官方安装指南](https://antigravity.google/docs/getting-started/) · [ACP 使用说明](https://antigravity.google/docs/cli/acp/)
2. 在准备长期保留的目录打开 PowerShell。私有仓库需要当前 GitHub 账号拥有读取权限。以下命令会下载固定版本的酒馆和锁文件指定的依赖。

```powershell
git clone https://github.com/xumengke2025-sys/antigravity-sillytavern.git
cd antigravity-sillytavern
npm.cmd run setup
```

3. 重新打开 Antigravity，进入 **Plugins → 反重力酒馆**。使用 ASTAR 启动器的电脑，继续从原来的 **Antigravity (ASTAR)** 快捷方式启动。下载失败时检查 Git 和 npm 的网络连接。
4. 安装程序注册当前用户的插件到 `~/.gemini/config/plugins/sillytavern-local`，并将该注册指向本目录。只准备文件可用 `npm.cmd run setup -- --prepare-only`。酒馆使用本机端口 18771、18772。

## 第一次游玩

在 **角色与世界书** 选一张卡，点 **进入角色聊天**。首次体验可以选随包的《雾港值夜台》，问「你好，我看见了三号浮标。请告诉我你是谁。」菜单里的 **使用指南** 可随时回看。

- **角色与规则**：保留开场白、备用开场、人物设定、示例对话。在对话补全模式下，酒馆按当前预设编排角色、历史、世界书和提示词条目，ACP 接收按顺序标明角色的文本消息。其他接口类型沿用原 ACP 故事路径，最多取 40 条非系统消息。
- **导入**：资料页面可导入常见角色卡和世界书。大于 4 MiB 的文件从酒馆原版角色或世界书面板导入。卡内或已关联的世界书随角色使用。独立世界书可通过顶部书本菜单绑定到角色、当前聊天或全局。资料页的勾选用于发到反重力会话的剧情交接。
- **预设**：顶部 **A → 系统提示词**，启用并选择中文预设。社区预设以 Chub · 开头。《DeepSeek V3 0324 中文角色卡》使用中文提示词。使用星光等对话补全预设时，顶部接口类型选 Chat Completion，在「AI 响应配置」选预设，底部保持「反重力 ACP」。模型与思考深度由官方 ACP 控制。temperature、top_p 等采样设置不会传给 ACP。
- **模型**：底部选择 **反重力 ACP**；旁边的模型列表来自已登录 CLI 当前创建的 ACP 会话。可以跟随 CLI 默认，也可先选模型系列，再选思考深度。每个系列仅列出官方返回的档位。发送时锁定本轮使用的档位，等待回复时调整只对下一轮生效。所选模型不可用时会提示重选；每次成功回复会在消息元数据记录模型。桌面聊天的模型选择与酒馆选择分别管理。
- **发送**：点发送或按 Enter，Shift+Enter 换行。空输入可重试聊天末尾未获回复的玩家消息。**酒馆原有连接** 使用顶部插头配置的模型。会话侧栏的 **用反重力续聊** 会将确认后的剧情带入宿主聊天。

## 快速刷新与更新

| 情况 | 操作 |
| --- | --- |
| 只更新模型列表 | 点 **刷新模型**，保留草稿。原档位下线时请重新选模型或明确选「跟随 ACP 默认」。若读取失败，检查官方 CLI 的登录状态和网络，然后点 **重试模型列表**。 |
| 刚导入资料 | 本轮结束并清空草稿后，点 **刷新酒馆**，插件会尝试恢复当前单人对话。资料页另有目录刷新按钮。 |
| 本地改了界面、服务代码或随包资料 | 在原安装目录执行 `npm.cmd run refresh`。它同步静态文件、补充缺失内容、重建面板，并在当前安装的酒馆服务运行时重启该服务。 |
| 获取 GitHub 最新版 | 在原安装目录执行 `npm.cmd run update`。它快进拉取当前分支、重新安装锁定依赖并执行安装流程。老版本没有这条命令时，先运行 `git pull --ff-only`。 |

更新前请完成正在生成的回合并发送或保留草稿。更新外层插件界面后，关闭并重开插件页；如果改了 MCP 工具，在 Antigravity 的插件管理中重启 tavern MCP 服务，或从日常使用的启动器重新打开 Antigravity。

## 资料与备份

本地保存聊天不等于离线推理。发送时会将本轮所需的角色、上下文和相关设定交给官方 CLI。请确认有权使用相关内容，并遵守服务条款和账号额度限制。

同一安装目录中的 `state/data/default-user/` 保存角色、聊天、群聊、世界书、预设和设置。安装和更新只补充缺失的随包资料，已存在的同名资料保留。更换电脑或安装目录前，退出酒馆并备份整个 `state/`。GitHub 仓库只包含程序与发行素材。此前个人下载的社区卡保存在各自本机。

默认从 Chub 下载 8 张近期中文角色卡、4 本独立中文世界书和 12 套社区预设（含 6 套 Gemini 专项）。角色使用原作者 PNG；ACP 预设按原文提取主提示和后置指令，模型及采样参数由 ACP 管理。首次安装会优先选择已成功下载的社区卡。项目附带的额外原创书架改为可选，使用 npm.cmd run setup -- --examples 可安装。单件收藏数和作者来源见 [社区清单](社区清单.md)。如网络中断，运行 npm.cmd run community 补齐。[使用与兼容性](使用与兼容性.md) · [上游 SillyTavern](https://github.com/SillyTavern/SillyTavern/tree/82b64a45c34facbc98ff4b9f33c067d3ccab6a17) · [许可证](LICENSE)
