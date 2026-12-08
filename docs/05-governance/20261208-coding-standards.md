# 编码规范

| 状态 | 对应源码范围 | 创建日期 | 最后更新 |
| --- | --- | --- | --- |
| 现行，自动检查已接入 | `src/`、`src-tauri/`、`tests/` 和项目配置 | 2026-12-08 | 2026-12-08 |

本规范用于灯下 Markdown 的 TypeScript、React 和 Rust 新代码及重构。功能行为查[首版规格](../01-architecture/20261208-desktop-editor-spec.md)，目录归属与模块依赖查[模块架构](../01-architecture/20261208-module-architecture.md)。格式化由工具统一，逻辑和模块边界由测试与评审核对。

<a id="readability"></a>
## 一. 可读性与控制流

- 从调用入口能顺着名称读出业务顺序。例如保存流程依次获取快照、校验原文、检查版本、提交写入。名称写实质动作，如 `captureEditSnapshot` 或 `compare_file_version`。
- 在边界校验输入。无权限、缺少文件、取消等终止路径用提前返回或结构化错误表达，让主流程顺序可读。复杂条件先给关键事实命名，再判断。例如 `const hasLocalEdits = editRevision !== savedRevision;`。
- 默认使用局部 `const` 和 Rust 不可变绑定。需要改变状态时，在拥有状态的模块通过明确入口更新。同一行为的规则优先复用已有模块，确认语义一致后再抽取。
- 函数参数要能读出调用意图。表示不同操作的布尔开关用带名称的参数对象、字面量联合类型或 Rust 枚举。如 `closeTab(tabId, { action: 'save' })`。返回值需区分取消、失败、成功以及业务上不同的结果。
- TypeScript 使用严格模式。外部 JSON、IPC 或 Markdown 扩展数据从 `unknown` 开始，在边界校验与收窄。Rust 对可失败操作优先使用 `Result`、使用 `Option` 表达没有值，文件、网络及系统返回值按可失败路径处理。测试中的断言及受控不变式可用 `unwrap` 或 `expect`，后者说明成立依据。
- 主流程需要审查的副作用直接可见。发送请求、改内存状态和提交磁盘分别保留明确触发点。异步结果回写前核对文档、修订号或任务代次。跨模块接入用实际需要的接口方法。

<a id="functions-and-classes"></a>
## 二. 函数、类与 Rust 类型

| 场景 | 推荐结构 | 在灯下的例子 |
| --- | --- | --- |
| 同一输入得到同一结果的计算或转换 | 命名函数，输入输出清楚 | `buildOutline`、`normalizeLineEndings` |
| 执行一次动作，依赖和状态能通过参数明确表达 | 命名异步函数，返回结果或结构化错误 | `saveDocument` 接收快照及需要的文件接口 |
| React 渲染和与 React 生命周期绑定的行为 | 函数组件或自定义 Hook。Hook 用 `use` 前缀 | `DocumentOutline`、`useOpenRequests` |
| 一组状态、资源与多个操作必须在完整生命周期内保持一致 | 类或闭包工厂，公开入口明确，限制内部状态访问 | 编辑会话需要创建、订阅、提交和释放时，可由 `EditorSession` 统一拥有资源 |
| Rust 领域数据或带不变式、资源生命周期的对象 | 用 `struct` 或 `enum` 表示，相关操作放进 `impl` | `FileVersion`、`SaveOutcome`、`DraftStore` |
| 已有多种实现或确有测试替换点 | TypeScript 窄接口或 Rust `trait` | macOS 和 Windows 的凭据适配共用凭据接口 |

默认从函数和明确的数据开始。如果把状态传给多处会破坏所有权，或者必须统一管理订阅、取消和释放等生命周期，再考虑类。闭包工厂适合仅需隐藏少量状态的场景。类按资源或业务对象命名，构造时接收依赖，异步启动和资源释放使用明确的方法。共享行为优先用组合和函数复用。

<a id="file-splitting"></a>
## 三. 何时拆分文件

先找负责状态或行为的模块，按[模块架构的增长规则](../01-architecture/20261208-module-architecture.md#module-growth)放置文件。以下情况适合拆分：

- 解析 Markdown、更新选区和写磁盘等职责在不同原因下变化，已经需要独立测试。
- 一个文件同时管理不同生命周期，例如保存队列和翻译请求，排查时难以追踪状态归属。
- 同一目录出现一串靠前缀区分的文件，且它们共同实现一个可命名的机制。例如表格键盘导航、行列操作和工具视图都可归入 `visual/table/`。
- 模块需要替换宿主实现、按平台选择代码，或提供稳定的公开入口与内部实现。

单一、顺序清楚的流程可以留在一个文件。提取后的文件应能用一个名称说明职责和边界。文件长度和数量用作评审信号。就近保留相关类型、私有函数和单元测试。跨模块入口显式导出，内部实现放在子目录或保持私有。共享抽取以实际稳定的复用为依据。

<a id="comments"></a>
## 四. 注释与备注

- 常规源码注释以中文书写，保留英文协议名、类型名和 API 名。跟着代码写出原因与条件，例如「组合输入结束后再应用译文，避免这次 DOM 更新打断拼音选词」。代码已经直接表明的动作交给变量和函数名称表达。
- 在缓存身份、文件替换窗口、权限范围、退出恢复、超时重试和异步竞争处，注释写明成立条件、风险与例外。相关条件变化时，同次更新代码与注释。
- 跨模块接口和容易误用的公开方法用 JSDoc 或 Rustdoc。写清数据所有者、参数单位和缺省语义、外部副作用、错误、取消与生命周期。协议的完整行为在[规格契约](../01-architecture/20261208-desktop-editor-spec.md#desktop-contract)维护，注释用作调用提示。
- 平台规避逻辑附可定位的依据和移除条件。待办备注写清现状、完成条件与实际存在的跟踪链接。密钥、用户原文与个人路径也适用项目的日志和数据边界。

<a id="literals"></a>
## 五. 字面量、常量与魔法字符串

**魔法值**指读者必须靠猜测或查多处代码才能知道其业务含义的字面量。是否提取由含义和维护范围决定。

| 值的类型 | 放置方式 |
| --- | --- |
| 局部位置、计数变化、明显的分隔符或标准写法 | 就近写。例如 `index + 1`、`items.length === 0`、`split('\n')` 和 JSX 的 `aria-live="polite"`。 |
| 超时、并发、容量、退避或协议版本 | 在负责的模块命名，注明单位和用途。例如 `TRANSLATION_TIMEOUT_MS`、`MAX_PARALLEL_TRANSLATION_REQUESTS`。需由用户配置的值放进有校验和缺省值的设置模型。 |
| 状态、命令、事件、错误码、持久化键 | 由拥有该契约的模块定义封闭类型或运行时常量。跨进程值集中在平台契约和 Rust 传输类型，调用方引用同一份本语言定义。 |
| 需要展示和比较的状态 | TypeScript 优先用字符串字面量联合或可辨识联合。需要运行时枚举或校验时，从 `as const` 对象或列表派生类型。Rust 用 `enum`，序列化名称服从接口契约。 |
| 用户可见文案与样式值 | 跨页面含义相同的提示由所属功能集中维护，错误码在显示层映射为文案。共享颜色、间距、字重等由[设计令牌](../02-design/20261208-design-system/README.md#token-contract)提供，局部几何值就近放在组件样式。 |

相同字面量只有代表同一规则才复用常量。20 秒的翻译超时和 20 像素的视觉尺寸各自归属。一次性且含义明确的协议字段可随契约就近定义。跨进程传输的枚举使用稳定的字符串值并校验输入。协议统一采用 `camelCase` 时，Rust 可用 `#[serde(rename_all = "camelCase")]` 对齐。单个字段或变体有约定名称时，使用 `#[serde(rename = "…")]`。

例如关闭未保存标签的选项既用于渲染选项，也用于识别用户决定，可以从运行时列表派生类型。

```typescript
const CLOSE_DECISIONS = ['save', 'discard', 'cancel'] as const;
type CloseDecision = (typeof CLOSE_DECISIONS)[number];
```

<a id="naming"></a>
## 六. 命名规则

| 对象 | TypeScript / React | Rust |
| --- | --- | --- |
| 局部变量、参数和字段 | `camelCase`，如 `activeTabId` | `snake_case`，如 `active_tab_id` |
| 表达固定规则的常量 | `UPPER_SNAKE_CASE`，如 `TRANSLATION_TIMEOUT_MS` | `UPPER_SNAKE_CASE`，如 `TRANSLATION_TIMEOUT` |
| 函数和实例方法 | 动词开头的 `camelCase`，如 `saveDocument` | 动词开头的 `snake_case`，如 `save_document` |
| 类、类型和接口 | `PascalCase`，如 `EditorSession`、`FileSnapshot` | 结构体、类型和 trait 用 `PascalCase`，如 `EditorSession`、`FileSnapshot` |
| 枚举和成员 | 类型与命名成员用 `PascalCase`，如 `EditMode.Visual` | 类型与变体用 `PascalCase`，如 `EditMode::Visual` |
| 组件和 Hook | `DocumentOutline`、`useDocumentOutline` | 对应 UI 的数据类型按普通 Rust 类型规则命名 |
| 文件和目录 | `kebab-case`，如 `document-outline.tsx`，约定入口 `index.ts` 保留 | 模块文件和目录用 `snake_case`，如 `file_version.rs`，入口按 Rust 约定 |

- 布尔值读起来像判断，如 `isDirty`、`hasDraft`、`canSave`。集合通常用复数。映射变量体现键，如 `fileById`。缩写读作一个词，如 `apiUrl`、`fileId`、`DesktopApi`。
- 函数名体现副作用。`getActiveTab` 读取当前内存状态，`readFile` 涉及 I/O，`parseMarkdown` 解析输入，`saveDocument` 写入持久状态。Rust 转换按惯例使用 `as_*` 借用视图、`to_*` 产生转换结果、`into_*` 消费原值。 [Rust API 命名指南](https://rust-lang.github.io/api-guidelines/naming.html)
- 名称交代单位，如 `timeoutMs`、`lengthBytes`、`offsetUtf16`。Rust 时间首先使用 `Duration`，序列化为数值字段时标注单位。序号、ID 和会话版本分别命名。
- 外部字段、CLI 参数、IPC 命令和持久化键沿用其契约名称。绑定侧用各自语言的命名规则，在序列化或适配层完成转换。测试名称描述场景与结果，同名文件可用 `.test.ts` 或 `.test.tsx` 表示就近测试。

<a id="formatting"></a>
## 七. 格式化与检查

| 范围 | 格式化 | 检查 |
| --- | --- | --- |
| TypeScript、TSX、CSS、JSON | Prettier，UTF-8 与 LF。TS/TSX 两空格、单引号、分号、允许处保留末尾逗号，JSX 属性保留双引号。目标行宽 100。 | Prettier 格式检查、TypeScript `tsc --noEmit`、ESLint 的语言和 React 规则，以及[模块依赖检查](../01-architecture/20261208-module-architecture.md#architecture-checks)。 |
| Rust | rustfmt 默认风格，UTF-8 与 LF。默认四空格及工具默认行宽。 | 从项目根使用 `cargo fmt --manifest-path src-tauri/Cargo.toml --all -- --check` 和 `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets`，再运行受影响的测试。 |

Prettier 参数由首个样机的仓库配置维护。采用 `tabWidth: 2`、`useTabs: false`、`singleQuote: true`、`jsxSingleQuote: false`、`semi: true`、`trailingComma: "all"`、`printWidth: 100` 和 `endOfLine: "lf"`。`printWidth` 是换行目标。TypeScript 导入主要按外部依赖、项目模块、同模块相对导入分组，纯类型使用 `import type`。副作用导入如主题样式需保留加载顺序。文档和测试语料的 CRLF、BOM 等字节保真样例按原用途保留。生成的契约和产物从生成入口更新，并按其工具格式输出。 [Prettier 选项](https://prettier.io/docs/options) · [cargo fmt](https://doc.rust-lang.org/cargo/commands/cargo-fmt.html)

M0 已接入工具配置、项目级检查入口和 CI 定义。`.gitattributes` 统一源码检出的 LF，保真用的 Markdown 语料按原始字节保存。工具统一处理格式，评审集中看命名、接口、状态归属、副作用和异常路径。确需局部关闭规则时，在对应位置写明原因与适用范围。变更控制在相关模块，避免夹带全仓格式重排。

<a id="open-source-references"></a>
## 八. 开源代码参考

按遇到的维护问题阅读对应源码。将可复用的做法应用到本项目时，遵循前文的命名、注释和格式约定，模块归属查[目录分层与模块架构](../01-architecture/20261208-module-architecture.md)。

| 项目与代码位置 | 值得看的写法 | 对应灯下的场景 |
| --- | --- | --- |
| [Milkdown Crepe · `core/builder.ts`](https://github.com/Milkdown/milkdown/blob/main/packages/crepe/src/core/builder.ts) | `CrepeBuilder` 持有编辑器实例和创建期间的状态，公开 `create`、`destroy`。启动逻辑的注释说明了哪一次调用负责复位创建状态。 | 编辑器宿主统一管理实例、订阅和释放。标题提取等独立计算仍用命名函数。适用[函数与类](#functions-and-classes)及[注释规则](#comments)。 |
| [Excalidraw · `components/Stats/index.tsx`](https://github.com/excalidraw/excalidraw/blob/master/packages/excalidraw/components/Stats/index.tsx) | `Stats` 从上下文取得面板所需数据，位置、尺寸和角度等子组件就近按职责放在 `Stats/`。 | 文件树、大纲、表格工具各自在所属模块内维护入口和子组件。导入路径体现职责，避免在同一级目录堆叠同前缀文件。适用[文件拆分](#file-splitting)。 |
| [ProseMirror History 1.5.0 · `history.ts`](https://github.com/ProseMirror/prosemirror-history/blob/1.5.0/src/history.ts) | `Branch` 封装撤销或重做分支，`applyTransaction` 负责事务如何影响历史状态。接口注释让调用方知道 `addToHistory` 的作用，也说明历史分组延迟的单位和例外。 | 给影响撤销、选区或拼音组合输入的入口写清行为及边界。译文展示的行为依据[逐段双语规格](../01-architecture/20261208-desktop-editor-spec.md#translation)。 |
| Tauri Store v2 · [`lib.rs`](https://github.com/tauri-apps/plugins-workspace/blob/v2/plugins/store/src/lib.rs) 和 [`store.rs`](https://github.com/tauri-apps/plugins-workspace/blob/v2/plugins/store/src/store.rs) | 命令 `load` 将参数交给构建流程，存储实现放在 `store.rs`。选项结构使用 Serde 对齐外部字段名，`StoreState` 的注释说明锁顺序及其原因。 | 桌面命令集中处理传输类型和宿主接入，保存、恢复等规则交给各自的 Rust 模块。跨语言名称转换放在[桌面接口](../01-architecture/20261208-desktop-editor-spec.md#desktop-contract)的适配边界。 |

<a id="update-log"></a>
## 九. 更新记录

| 日期 | 变更摘要 | 关联模块 / 说明 |
| --- | --- | --- |
| 2026-12-08 | 建立 TypeScript、React 与 Rust 的编码标准，补充四个开源项目的代码参考 | [目录分层与模块架构](../01-architecture/20261208-module-architecture.md) · [开源代码参考](#open-source-references) |
