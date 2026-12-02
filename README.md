# 反重力酒馆 · Antigravity SillyTavern

在 Google Antigravity 的 Plugins 页面打开 SillyTavern 1.19.1，直接进入角色聊天。插件另有中文资料页，可导入角色卡与世界书，并在会话侧栏预览要交给反重力的剧情。

![酒馆聊天界面](预览/酒馆聊天.png)

## Windows 安装

准备 Git、Node.js 22 或更高版本（含 npm），以及支持 MCP Apps 的 Antigravity 桌面版。本机验证使用 Antigravity 2.36.0。在准备存放程序和资料的目录执行：

```powershell
git clone https://github.com/xumengke2025-sys/antigravity-sillytavern.git
cd antigravity-sillytavern
npm.cmd run setup
```

安装程序取回固定版本的 SillyTavern，应用嵌入补丁，安装两份锁文件指定的依赖，构建面板并注册当前用户的插件。首次安装会加入原创角色「雾港值夜台」和世界书「雾港航务志」。重新打开 Antigravity，进入 **Plugins → 反重力酒馆**。安装目录需要长期保留，聊天和设置保存在该目录的 `state/`。

只准备源码和本地资源可执行 `npm.cmd run setup -- --prepare-only`。正常安装会更新当前用户 `~/.gemini/config/plugins/sillytavern-local` 中的插件清单。同一台电脑一次运行一个实例，占用的本机端口为 18771，启动协调使用 18772。

## 聊天与模型

- 酒馆底部输入框使用 SillyTavern 配置的模型服务。点击顶部插头图标选择接口并连接。
- 反重力会话侧栏提供「用反重力续聊」，可预览角色、当前命中的世界书条目及最近最多十二条消息。确认后，剧情进入当前反重力会话，使用宿主模型。
- [界面和兼容性核对](使用与兼容性.md) · [角色抽屉预览](预览/原版角色面板.png) · [角色与世界书预览](预览/角色与世界书.png)

## 源码

`plugin/` 包含 MCP 服务、面板前端与数据适配。`overlay/` 包含针对上游的完整修改，`setup.mjs` 中固定了上游提交。运行安装命令后可以在 `SillyTavern/` 查看整套源码。`tests/` 收录开发时使用的 MCP 与浏览器集成检查，浏览器脚本使用环境变量 `TAVERN_PLAYWRIGHT` 指定 Playwright 模块及本机 Edge，并使用测试实例中的雾港示例资料。

上游 SillyTavern 使用 GNU AGPL v3，完整条文见 [LICENSE](LICENSE)。参考项目 Tavern Fusion 的 MIT 许可声明保存在 [plugin/licenses](plugin/licenses/Tavern-Fusion-MIT.txt)。[SillyTavern 上游版本](https://github.com/SillyTavern/SillyTavern/tree/82b64a45c34facbc98ff4b9f33c067d3ccab6a17) · [Tavern Fusion](https://github.com/anyu0804/tavern-fusion)
