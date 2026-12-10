# 文档索引

## 一. 权威主题

| 主题 | 用途 | 状态 |
| --- | --- | --- |
| [首版桌面编辑器技术规格](01-architecture/20261208-desktop-editor-spec.md) | 查首版功能范围、运行流程、文件与翻译契约、实施顺序及验收 | 草案，M4 macOS 已验收 |
| [目录分层与模块架构](01-architecture/20261208-module-architecture.md) | 查前端和 Rust 路径、状态归属、依赖边界及目录拆分规则 | 草案，已同步至 M4 |
| [技术选型](01-architecture/20261208-technology-selection.md) | 查 Tauri、Rust 和编辑器内核的取舍、原型证据及双平台重审条件 | 已采用技术方向，双平台待验证 |
| [设计体系、设计令牌与主题](02-design/20261208-design-system/README.md) | 查令牌清单、组件接入、主题切换与视觉检查 | 现行，首版 v2 |
| [首版开发计划](06-tracking/20261208-phase-one-development-plan.md) | 查 M0 至 M5 的任务、依赖和验收清单 | 现行，M4 macOS 已验收 |
| [编码规范](05-governance/20261208-coding-standards.md) | 查可读性、类与函数、文件拆分、注释、字面量、命名与格式化 | 现行，自动检查已接入 |
| [文档维护规则](05-governance/20261208-documentation-policy.md) | 查目录、命名、权威来源、更新和迁移规则 | 现行 |

## 二. 按任务阅读

- 开始实施或验收一个阶段，查[阶段及依赖](06-tracking/20261208-phase-one-development-plan.md#milestones)。
- 改组件样式、新增令牌或接入主题切换，查[令牌结构](02-design/20261208-design-system/README.md#token-contract)、[接入方式](02-design/20261208-design-system/README.md#usage)和[主题运行机制](02-design/20261208-design-system/README.md#theme-runtime)。
- 准备落代码、判断状态该放哪里或拆分模块，查[前端状态归属](01-architecture/20261208-module-architecture.md#frontend)、[Rust 系统边界](01-architecture/20261208-module-architecture.md#rust)和[模块拆分规则](01-architecture/20261208-module-architecture.md#module-growth)。
- 写代码或评审时，查[函数与类](05-governance/20261208-coding-standards.md#functions-and-classes)、[命名规则](05-governance/20261208-coding-standards.md#naming)、[格式化与检查](05-governance/20261208-coding-standards.md#formatting)和[开源代码参考](05-governance/20261208-coding-standards.md#open-source-references)。
- 改编辑、源码切换或中文输入体验，查[编辑器与选区](01-architecture/20261208-desktop-editor-spec.md#editing)。
- 改文件夹浏览、侧栏布局或标题定位，查[左侧文件树](01-architecture/20261208-desktop-editor-spec.md#folder-tree)和[右侧文档大纲](01-architecture/20261208-desktop-editor-spec.md#outline)。
- 改保存、草稿或会话恢复，查[文件保存](01-architecture/20261208-desktop-editor-spec.md#file-save)和[草稿与会话](01-architecture/20261208-desktop-editor-spec.md#workspace-recovery)。
- 接桌面命令或翻译服务，查[桌面接口](01-architecture/20261208-desktop-editor-spec.md#desktop-contract)和[逐段双语](01-architecture/20261208-desktop-editor-spec.md#translation)。
- 维护界面语言及跨窗口同步，查[界面语言](01-architecture/20261208-desktop-editor-spec.md#interface-language)和[模块架构](01-architecture/20261208-module-architecture.md#frontend)。
- 复评桌面外壳或编辑器，查[技术选型与判定条件](01-architecture/20261208-technology-selection.md#poc-gates)。
- 新建、拆分或移动文档，查[文档组织](05-governance/20261208-documentation-policy.md#organization)和[引用核验](05-governance/20261208-documentation-policy.md#verification)。
