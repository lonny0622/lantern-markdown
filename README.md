# Lantern

Lantern 是一款面向 macOS 和 Windows 的本地 Markdown 编辑器。首版支持所见即所得编辑、源码视图、文件树、文档大纲、多标签、草稿恢复，以及可选的逐段双语阅读。

[文档索引](docs/README.md)提供技术选型、模块架构、编码规范、文档维护和各平台验收记录的入口。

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
APPLE_SIGNING_IDENTITY=- npm run tauri -- build --bundles app,dmg
```

macOS 本机签名包输出到 `src-tauri/target/release/bundle/`。Apple Silicon 构建生成 `macos/Lantern.app` 和 `dmg/Lantern_1.0.0_aarch64.dmg`。设置中的「关于」显示版本和产品简介，macOS 的 Lantern 菜单也会打开该页面。版本由 `package.json` 提供给 Tauri 和关于页。

`npm run build` 生成 Web 资源，构建与启动都会从令牌清单生成样式。
