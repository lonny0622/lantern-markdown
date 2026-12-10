# 灯下 Markdown

灯下是面向 macOS 和 Windows 的本地 Markdown 编辑器。首版采用单栏就地编辑，支持打开文件夹、左侧文件树、右侧文档大纲、源码视图、多标签、草稿恢复和可选的段落双语阅读。

M0 提供可启动的桌面空工作区、侧栏布局及外观设置。[文档索引](docs/README.md)提供技术选型、模块架构、编码规范和文档维护规则的入口。

界面实现从[设计导出说明](design/README.md)、[工作区画板](design/Workspace.dc.html)和[设计令牌画板](design/Tokens.dc.html)入手。功能行为与实施顺序见[首版规格](docs/01-architecture/20261208-desktop-editor-spec.md#delivery)。

工程任务和验收清单见[首版开发计划](docs/06-tracking/20261208-phase-one-development-plan.md)，组件样式、令牌和主题机制见[设计体系](docs/02-design/20261208-design-system/README.md)。

## 本机启动

使用 Node.js 24、npm 11 和 Rustup。Rust 工具链及组件由 `rust-toolchain.toml` 指定，桌面环境按 Tauri 的系统要求安装。 [Tauri 系统要求](https://v2.tauri.app/start/prerequisites/)

```sh
npm ci
npm run tauri -- dev
```

`npm run dev` 可在浏览器预览工作区。在「设置 → 外观 → 界面语言」可切换简体中文和 English。桌面版外观和界面语言存入 `com.lantern.markdown.dev` 的独立配置目录。

## 检查与打包

```sh
npm run check
APPLE_SIGNING_IDENTITY=- npm run tauri -- build --debug --bundles app
```

第二条命令在 macOS 生成本机调试用的 `src-tauri/target/debug/bundle/macos/灯下 Markdown Dev.app`。`npm run build` 生成 Web 资源，构建与启动都会从令牌清单生成样式。开发期间修改令牌后可运行 `npm run tokens` 刷新生成结果。
