# 目录分层与模块架构

| 状态 | 对应源码范围 | 创建日期 | 最后更新 |
| --- | --- | --- | --- |
| 草案，已同步至 M4 | `src/`、`src-tauri/`，后续验收放入 `tests/` | 2026-12-08 | 2026-12-10 |

<a id="purpose"></a>
## 一. 目标与方案

用户从左侧文件树打开文档后，文件树只需知道打开结果，标签系统只需知道该激活哪个标签。与此同时，编辑器要恢复光标，文档会话要跟踪文件版本，翻译要识别旧请求。该链路横跨多个模块，若都写在窗口组件或工作区入口，之后每加一个功能都容易碰到同一批状态和监听器。

保留单个 Tauri 桌面应用和一个 Rust crate。**应用层装配和串起用例，功能模块持有各自状态，平台层提供系统能力。** 同一产品功能内部再按机制划分目录。采用 [Tauri 默认项目根目录惯例](https://v2.tauri.app/start/project-structure/)，让构建、配置和代码位置易于定位，等出现独立运行、共享或编译隔离的需求再拆包。

本文维护模块路径、状态归属、依赖方向和拆分规则。产品行为、桌面接口、字段、错误与验收由[首版技术规格](20261208-desktop-editor-spec.md#desktop-contract)维护。文件内部的可读性、命名和格式化遵循[编码规范](../05-governance/20261208-coding-standards.md)。

<a id="frontend"></a>
## 二. 前端目录与状态归属

### 2.1 目录按功能和机制展开

以下路径表达首版代码归属。子目录在对应功能进入实现时建立。

```text
src/
├── main.tsx
├── app/
│   ├── bootstrap/
│   ├── appearance/
│   ├── localization/
│   ├── commands/
│   └── shell/
├── features/
│   ├── workspace/
│   │   ├── tabs/
│   │   ├── layout/
│   │   ├── tree/
│   │   └── persistence/
│   ├── documents/
│   │   └── session/
│   ├── editor/
│   │   ├── surface/
│   │   │   ├── visual/
│   │   │   └── source/
│   │   ├── highlight/
│   │   ├── markdown/
│   │   ├── outline/
│   │   ├── preview/
│   │   └── table/
│   └── translation/
│       ├── requests/
│       └── settings/
├── i18n/
│   └── locales/
├── platform/
│   ├── contract/
│   └── tauri/
└── ui/
    ├── primitives/
    └── theme/
```

### 2.2 每类状态交给一个模块

| 模块 | 持有的状态及主要出口 |
| --- | --- |
| `app` | 应用启动、关闭流程、菜单与快捷键路由。装配平台客户端与各功能，把用户动作交给对应入口。`shell` 管理主窗口顶栏和工作区，`settings` 负责独立窗口的分类和表单装配。`appearance` 协调主题选择、宿主偏好写入和跨窗口主题通知，共享样式及系统主题订阅在 `ui/theme`。 |
| `workspace` | `tabs` 呈现标签、状态和关闭入口，`layout` 管理两侧栏的宽度、开合和窄窗口覆盖布局，`tree` 持有根目录与分支状态，`search` 按关键词与根目录范围管理搜索请求和结果，`persistence` 负责工作区快照的时机、序号和提交。 |
| `documents` | `session` 统一管理标签顺序、活动标签、文件授权、磁盘基线及每个标签的书签和草稿。`recent` 呈现宿主的最近文件记录。应用层 `app/commands` 协调保存核对和关闭确认，通过会话执行保存或替换。 |
| `editor` | 持有各标签的编辑状态、组合输入状态、选区、编辑修订号和模式内撤销历史。`surface` 接入编辑内核，`markdown` 处理共用的原文语法结构，`outline` 维护标题索引与定位，`highlight` 提供延迟加载的语言和着色区间，`preview` 管理异步预览的加载、作废和展示。`table` 为可视单元格和 HTML 预览共用短文本布局规则。 |
| `translation` | 按标签持有双语开关、请求代次、分段任务、结果和重试状态。`settings` 持有翻译配置表单及连接测试状态。请求层通过分段快照和标识工作，通过编辑器入口提交只读译文。 |
| `platform` | `contract` 维护前端一侧的桌面接口和传输类型，`tauri` 实现命令调用与事件接收。测试装配按同一接口替换宿主。 |
| `i18n` | 配置 i18next 和 react-i18next，按功能集中维护中英文词条。React 消费 `useTranslation`，编辑器 DOM 适配只更新控件文案。由 `app/localization` 读取、保存和同步语言偏好，并在主窗口组字时延迟应用。 |
| `ui` | 可复用的控件和设计令牌。`navigation` 提供自动隐藏的滚动条和分支吸顶样式，文件树和大纲各自保留行渲染和操作。表格编辑工具栏及译文状态留在功能模块。`theme` 提供共享令牌和主题应用入口，详见[设计体系](../02-design/20261208-design-system/README.md#usage)。 |

当前标签编辑时，正文和撤销栈由编辑器直接更新。React 窗口只订阅标题、未保存标记、模式等需要展示的状态。保存、模式切换或草稿检查点才向编辑器请求对应修订的快照。只有活动编辑器参与正文布局。`documents/session` 记录标签访问顺序，`app/shell` 按访问顺序、标签数量和打开时的原文长度保留最近使用的视图。`editor` 管理视图的释放与重建，保留每个标签的编辑状态和撤销历史。

### 2.3 前端依赖约束

- `main.tsx` 进入 `app/bootstrap`。应用层通过功能模块公开入口装配依赖，通过 `app/commands` 路由跨功能的用户动作。具体保存、翻译和解析策略在各自模块执行。
- 功能模块可使用共享 UI、平台接口类型及装配时传入的客户端。入口只接收当前用例所需的方法，例如文件树接收目录读取和文件打开，翻译请求接收翻译和取消。只有 `platform/tauri` 直接依赖 Tauri JavaScript API。启动装配选择宿主实现。
- 同级功能之间通过应用层传递操作意图、只读快照和结果。译文请求层接收分段文本，编辑器接收译文装饰数据，二者各自维护生命周期 [逐段双语](20261208-desktop-editor-spec.md#translation)。
- 应用层从各功能的 `index.ts` 或已声明的入口调用，入口列出实际调用者需要的接口与类型。功能内部直接引用相邻实现，跨功能的数据由装配层通过明确定义的参数交接。共享 UI 和平台层保持独立于功能模块。

<a id="rust"></a>
## 三. Rust 目录与系统边界

### 3.1 命令、服务与平台适配

目录表示各阶段的归属。M0 开始使用命令、契约、启动和偏好模块，`capabilities/` 在引入需要声明权限的能力时建立。

```text
src-tauri/
├── capabilities/
└── src/
    ├── main.rs
    ├── lib.rs
    ├── host/
    │   ├── lifecycle.rs
    │   └── menu.rs
    ├── commands/
    ├── contracts/
    ├── documents/
    │   └── disk.rs
    ├── folders/
    ├── workspace/
    │   ├── legacy.rs
    │   └── storage.rs
    ├── preferences/
    │   └── translation.rs
    └── translation/
        ├── credentials.rs
        ├── endpoint.rs
        ├── provider.rs
        ├── requests.rs
        └── settings.rs
```

`main.rs` 进入应用启动，`lib.rs` 声明模块和公开启动入口。由 `host` 装配服务、注册插件和命令并处理窗口及系统文件打开事件。命令层按文件、会话、偏好、翻译场景组织，负责参数转换、调用服务和映射可序列化错误。传输类型与事件字段放在 `contracts`，供命令层序列化。偏好等同步磁盘操作由命令入口派到阻塞工作线程。

| 服务 | 归属和协作 |
| --- | --- |
| `documents` | 按规范路径发放 `FileId` 并持有逐文件写锁。`disk` 负责 UTF-8 读取、版本检查、同目录临时写入与原子替换。`links` 校验 Markdown 相对链接的目标范围，并将合规网页地址交给系统。`recent` 管理最近文件的路径、历史 ID 与持久化恢复。 |
| `folders` | 管理窗口中宿主已授权的多个根目录，按 `FolderId` 验证相对路径并按需列出直接子项。`search` 在这些根内扫描、去重和排序，并按请求代次取消过时的搜索。 |
| `workspace` | 持有版本化会话、草稿清单和提交队列。恢复时通过 `documents` 和 `folders` 重建授权。`storage` 持有清单和草稿格式，`legacy` 只读导入 M1 草稿。 |
| `preferences` | `preferences.json` 的唯一写入方。主题、界面语言和翻译配置在同一处串行合入。 |
| `localization` | 按语言读取共享词条的 `native` 部分，为菜单、设置窗口标题和文件选择器提供文案。宿主在保存语言偏好后刷新这些界面并通知 WebView。 |
| `translation` | `requests` 管理运行中的请求、取消和设置版本作废，`provider` 调用 OpenAI 兼容接口并映射错误。`endpoint` 负责端点规范化，`settings` 协调配置提交与凭据更换，`credentials` 封装系统钥匙串和端点绑定。 |

### 3.2 Rust 依赖约束

启动装配和命令可调用业务服务的公开入口。业务服务的固定协作是 `workspace` 调用 `documents` 的文件恢复接口，`translation` 调用 `preferences` 的配置提交接口。系统适配放在拥有该用例的子模块中，例如 `documents/disk` 和 `translation/credentials`。命令参数结构、Tauri 窗口句柄和事件发射留在相应适配边界，文档、会话、偏好和翻译服务以普通 Rust 类型运行。

每个 Rust 目录由 `mod.rs` 声明子模块、显式导出必要入口。跨模块入口按需要使用 `pub(crate)`，内部结构和函数优先使用私有或父模块可见性。操作系统分支在对应适配处通过条件编译或特定实现收敛。单 crate 内仍需复核公开入口的依赖方向，编译器可检查私有实现是否被越级访问。[Rust 可见性规则](https://doc.rust-lang.org/reference/visibility-and-privacy.html)

<a id="flows"></a>
## 四. 跨模块操作的落点

### 4.1 打开和保存一份文档

从系统或树中发起打开时，`app/commands` 将文件请求送到宿主。Rust 返回文件快照或错误，应用层交给 `documents/session` 建立文件基线，由同一个文档会话更新标签。首次打开另一份文档时，`documents/session` 暂存待切换标签，`editor` 在离屏建立实例。完成后一次更新活动标签与正文。同一文件的去重保留现有文档会话。

正文链接也经 `app/commands` 进入文件打开流程。宿主命令把已授权的源文件和工作区根目录交给 `documents/links` 校验。前端在目标标签可用后，通过编辑器位置接口处理标题锚点。

保存时，`app/commands` 请求当前修订的不可变快照。可视模式的原文检查由 `editor/markdown` 提供。快照通过检查后交给 Rust，`documents/disk` 比较文件版本并完成替换。回执交还原标签的文档会话。工作区根据保存状态触发新的检查点，期间新增的编辑仍显示未保存。[保存与冲突流程](20261208-desktop-editor-spec.md#file-save)

### 4.2 工作区恢复和双语更新

恢复时，`workspace/persistence` 提供标签、文件树和面板位置快照的汇总入口。宿主负责恢复磁盘版本并标明草稿冲突或授权失败。应用层用返回的数据分别恢复标签、文档会话和侧栏，首次访问时建立对应编辑器实例。超过视图缓存预算时，已访问的标签保留 ProseMirror 编辑状态，返回后用该状态重建可视视图。[草稿与会话恢复](20261208-desktop-editor-spec.md#workspace-recovery)

开启双语后，装配层连接编辑器的提交订阅和 `translation/requests`。请求层合并连续输入，读取已提交的段落快照。结果由任务模块验证设置版本、标签和原文，再经编辑器公开入口显示。编辑器以当前组合输入和修订号判断何时安全应用视图装饰。切换文档或关闭双语时，应用层更新任务上下文并移除对应译文，光标和正文历史继续由编辑器管理。[逐段双语策略](20261208-desktop-editor-spec.md#translation)

<a id="module-growth"></a>
## 五. 模块如何增长

1. **先判断业务归属，再给文件命名。** 表格导航进入 `editor/surface/visual/` 的表格扩展，目录展开和刷新进入 `workspace/tree/`，冲突恢复进入 `app/commands/`。文件名在其目录内描述单一职责。比如表格扩展确实需要分别维护键盘导航、命令和视图时，可在 `visual/table/` 内使用 `navigation.ts`、`commands.ts`、`view.tsx`。
2. **按变化原因拆分。** 当一个目录开始同时维护不同状态、不同生命周期的副作用，或出现一串靠相同前缀辨认的文件时，检查能否形成一个有明确入口的子模块。一起变化的规则、实现与单元测试相邻放置。
3. **向上提取要有实际调用方。** 两个业务模块都有相同且稳定的需求时，按职责提取共享部件。纯交互组件放 `ui`，系统能力放 `platform`，业务规则留在拥有它的模块。避免把缺少归属的文件堆到通用工具目录。
4. **包边界用于真实隔离。** 首版采用模块入口、测试和依赖检查。出现第二个消费端、独立发布要求，或 Rust 模块确实需要独立编译限制依赖时，再单独评估包或 crate。目录深度和文件数用来发现问题，具体拆分依据是状态所有权和变更边界。

<a id="architecture-checks"></a>
## 六. 检查机制与落地顺序

### 6.1 编译与依赖检查

在首个可运行样机中加入前端依赖检查。候选工具采用 dependency-cruiser，检查循环引用、功能模块之间的直接依赖、应用层越过公开入口访问功能内部，以及在宿主适配外直接导入 `@tauri-apps/api`。构建与检查使用同一套路径别名和模块解析。用一条故意违规的临时样例验证检查确实失败，再将规则纳入 CI。[dependency-cruiser 规则参考](https://github.com/sverweij/dependency-cruiser/blob/main/doc/rules-reference.md)

Rust 首版以编译可见性限制内部访问，以无 Tauri 窗口的服务测试验证文件、会话和翻译逻辑能独立运行，公开入口的依赖方向由评审核对。接口仍由[首版规格](20261208-desktop-editor-spec.md#desktop-contract)定义语义。实现阶段使用共享 JSON 样例核对 Rust 命令的序列化结果与前端类型，至少覆盖一个成功响应和一个结构化错误。编辑器纯逻辑和组件测试与模块相邻，跨进程场景、共享语料及真实安装包验收放入根 `tests/`。

### 6.2 实施节点

模块目录随[开发计划](../06-tracking/20261208-phase-one-development-plan.md#milestones)逐步建成。工程启动时搭建设计令牌与主题入口，样机阶段即检验编辑器、文件和主题之间的边界。旧原型的保存、解析回退和拼音回归案例按这些机制引入。新版验证使用隔离的工作区及应用配置，旧版会话迁移按首版规格处理。

<a id="update-log"></a>
## 七. 更新记录

| 日期 | 变更摘要 | 关联模块 / 说明 |
| --- | --- | --- |
| 2026-12-10 | 记录可视编辑和 HTML 预览共用的表格布局规则 | [前端分层](#frontend) |
| 2026-12-10 | 明确多标签视图缓存和编辑状态的所有权 | [前端分层](#frontend) · [工作区恢复与双语更新](#flows) |
| 2026-12-10 | 记录语言词条、偏好同步和原生界面的依赖边界 | [前端分层](#frontend) · [Rust 系统边界](#rust) |
| 2026-12-10 | 记录目录搜索与最近文件的前端和宿主职责 | [前端分层](#frontend) · [Rust 系统边界](#rust) |
| 2026-12-09 | 同步 M4 请求取消、端点绑定和系统钥匙串的模块归属 | [Rust 系统边界](#rust) |
| 2026-12-09 | 同步 M3 大纲、语法着色、异步预览和宿主菜单的归属 | [前端分层](#frontend) · [Rust 系统边界](#rust) |
| 2026-12-09 | 记录多文档会话、目录授权、检查点和窗口事件的实现边界 | [工作区恢复](20261208-desktop-editor-spec.md#workspace-recovery) |
| 2026-12-08 | 细化前端与 Rust 目录、状态所有权、模块依赖及拆分规则 | [首版技术规格](20261208-desktop-editor-spec.md#architecture) |
