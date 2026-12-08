# 灯下 Markdown 技术选型

| 状态 | 对应源码范围 | 创建日期 | 最后更新 |
| --- | --- | --- | --- |
| 已采用技术方向，双平台待验证 | 桌面宿主、编辑器、存储与发布 | 2026-12-08 | 2026-12-08 |

本文维护技术选择及重审条件。首版运行行为和接口见[首版技术规格](20261208-desktop-editor-spec.md)。

<a id="recommendation"></a>
## 一. 推荐方案

首选 **Tauri 2 + Rust + React/TypeScript/Vite + 按需组装的 Milkdown Kit（ProseMirror）**。以 Typora 式单栏就地编辑为主体验，由应用定义编辑交互。用 CodeMirror 6 做完整源码模式和代码块编辑。渲染器与桌面宿主之间保留一层薄接口，让同一套编辑器和界面可以在需要时用 Electron 复验。

平台顺序暂按 **macOS Apple Silicon 与 Windows 11 x64 首发**，两者都要验证真实安装包。Linux 预留平台接入口，发行承诺等 WebKitGTK、凭据存储和发行格式验证后再定。Intel Mac、Windows ARM64 和最低 macOS 版本也留待实际用户范围及测试机器确认。这是本轮的规划假设。若首发必须包含 Linux，需把它加入同一轮 POC 和预算。

本轮优先保证本地 Markdown 安全保存、所见即所得、多标签与草稿恢复、中文拼音输入，以及按文档开启的段落双语。同步、移动端和协作留待单独确定范围。可更新的依赖等 POC 时统一锁定。本轮核对的原型版本是 0.1.6，锁文件里是 Tauri Rust 2.12.6、Wry 0.57.2、Milkdown 7.23.0 和 Mermaid 12.3.0。

<a id="prototype-evidence"></a>
## 二. 原型中可沿用的证据

| 已核对 | 对决策的影响 |
| --- | --- |
| macOS arm64 应用包磁盘占用约 12.4 MiB，ZIP 约 4.5 MiB，签名校验通过。 | 证明轻量分发在现有 macOS 场景可行。冷启动、内存和 Windows 安装包仍须独立测量。 |
| 早期 macOS 验证记录覆盖了 52 份文档、37 张 Mermaid 图，以及拼音选词过程中收到译文的场景。 | 可以复用测试场景和回归方法。Windows、最终编辑器组合和大文件耗时仍需验证。 |
| 前端入口同时管理标签、编辑器、翻译、保存和恢复。Rust 入口同时接桌面事件、文件读写与翻译请求，凭据直接使用 macOS Keychain 接口。 | 新版按职责拆开这些功能，复用经过验证的文档行为和样例。将凭据、文件打开事件和路径处理替换为可按平台实现的接口。 |

证据来自 2026-11-18 的独立原型工作区 `2026-11-18/zhe`。工作区相对定位为原型代码 `work/lantern-markdown`、安装包 `outputs/Lantern-Markdown-macOS-arm64.zip`、语料和图表结果 `work/lantern-rich/final-corpus-results.txt` 与 `final-diagram-results.txt`，以及输入法记录 `work/lantern-ime/patched-marked-clean.log` 和 `patched-marked-dirty.log`。原始材料随原型工作区保留。

<a id="desktop-host"></a>
## 三. 桌面宿主取舍

| 方案 | 收益 | 代价和适用条件 |
| --- | --- | --- |
| **Tauri 2 + Rust，首选** | 可复用 TypeScript 编辑器和已验证的文件处理经验。macOS 用 WKWebView，Windows 用 WebView2，Linux 用 WebKitGTK。常规应用包可以依赖系统 WebView。 | 三个平台的编辑、剪贴板、IME 和 CSS 表现都要验证。Windows 安装包若内嵌离线 WebView2，须单独统计大小。 |
| **Electron，宿主备选** | 应用随包分发 Chromium 和 Node.js，编辑相关的浏览器内核版本可随应用固定，能够降低跨 WebView 的复现成本。 | 分发包需要携带运行时，内存和启动差异应以同一工作负载测量。团队需要跟进 Chromium/Electron 的安全更新。切换时重做桌面桥接及打包，用同一编辑器和测试文档对照。 |
| **Qt 原生富文本，暂不进入 POC** | QTextDocument 提供 Markdown 读写，可沿 Qt 桌面路线开发。 | Qt 文档说明其富文本转回 Markdown 可产生文本差异，且 QTextEdit 导出 Markdown 不能保留嵌入 HTML。要满足现有 Markdown 保真及预览需求，需要另建编辑与渲染方案。 |

共享 Chromium 仍需要各平台测试输入法和文件系统行为。判断宿主是否要换，应先定位失败属于编辑器插件、系统 WebView 还是桌面适配层。只有相同编辑器在 Tauri 的目标 WebView 上存在可稳定复现的核心阻断，且 Electron 在相同场景通过、资源开销可接受时，才建议切换。[Tauri WebView 版本](https://v2.tauri.app/reference/webview-versions/) · [Tauri Windows 安装选项](https://v2.tauri.app/distribute/windows-installer/#webview2-installation-options) · [Electron 架构](https://www.electronjs.org/docs/latest/) · [Electron 支持策略](https://www.electronjs.org/docs/latest/tutorial/electron-timelines) · [Qt QTextEdit](https://doc.qt.io/qt-6/qtextedit.html)

<a id="alternative-stacks"></a>
## 四. Flutter、React Native 与纯原生

以下比较按同一产品范围进行，含 macOS 与 Windows、可视编辑、Markdown 保真、IME、表格、代码、Mermaid、HTML 和段落译文。各路线的性能排序待使用同一语料和设备实测。

| 路线 | 可以复用的能力 | 本项目承担的工作 |
| --- | --- | --- |
| **Flutter + Dart 富文本编辑器** | 官方支持 macOS、Windows 和 Linux，有相对统一的绘制与组件体系。AppFlowy Editor 提供结构化文档、编辑及 Markdown 转换入口。 | 更换文档内核，重做原文往返、代码和图表预览、译文与正文隔离，再测跨块选择、表格、中文 IME 和大文档。采用第三方编辑器前按发行方式核对许可证与平台支持。 |
| **Flutter + WebView + 现有编辑器** | 保留 Markdown 编辑内核，由 Flutter 负责窗口里的其他界面。 | 官方 `webview_flutter` 的平台清单不含 Windows 和 Linux。需引入第三方插件或各自实现，并承担窗口焦点、菜单、快捷键、剪贴板和 WebView 桥接。采用系统 WebView 时仍须处理不同浏览器内核。 |
| **React Native macOS / Windows** | 可复用 React 和 TypeScript 业务经验。可通过 `react-native-webview` 嵌入现有编辑器。 | 两个桌面平台由独立项目发布，需维护 RN、桌面扩展与原生模块的版本组合。保留 Web 编辑器就要维护 WebView 桥接；采用原生富文本就要接入并验证两端编辑实现及 Markdown 映射。 |
| **双平台纯原生** | Mac 用 Swift + AppKit / TextKit 2，Windows 用 C# + WinUI 3 / RichEditBox 等系统组件。可以直接控制菜单、焦点、无障碍、文本排版和平台文件打开行为。 | 可共享文档语义、解析和存储逻辑，但两端各自维护视图、选区与文档结构映射、输入法、预览节点和交互回归。追加 Linux 要有独立的平台与界面方案。 |

Flutter 是值得保留的编辑器路线备选。如果桌面与移动端将共用同一套产品体验，或能找到在两端通过现有文档和 IME 测试的 Dart 编辑器，再做同口径 POC。若以 Mac 为唯一或优先平台，且系统文本、无障碍、菜单体验成为主要竞争点，Swift + AppKit 值得单独验证。RN 更适合已有桌面 RN 组件与原生模块、能明确复用这些资产的情况。当前两端首发的范围内，先保留 Tauri 验证路线，Electron 用于在保留同一编辑器的前提下对照浏览器内核问题。

[Flutter 桌面支持](https://docs.flutter.dev/platform-integration/desktop) · [Flutter 官方 WebView 平台](https://pub.dev/packages/webview_flutter) · [AppFlowy Editor 与许可证](https://pub.dev/packages/appflowy_editor#license) · [RN 桌面平台](https://reactnative.dev/docs/out-of-tree-platforms) · [RN WebView 支持](https://github.com/react-native-webview/react-native-webview#platform-compatibility) · [Apple TextKit 2](https://developer.apple.com/videos/play/wwdc2021/10061/) · [WinUI RichEditBox](https://learn.microsoft.com/en-us/windows/apps/develop/ui/controls/rich-edit-box)

<a id="typora-editing"></a>
## 五. Typora 式编辑行为

| 行为 | 技术取舍 |
| --- | --- |
| 在排版后的正文上直接写 | Milkdown Kit 接入 CommonMark、GFM、历史和输入规则。用同一正文区处理标题、列表和表格单元格编辑。应用统一管理快捷键、鼠标工具和焦点。 |
| 编辑当前行内格式或块的语法 | 首轮验证链接、行内代码和预览代码围栏的就地编辑。用编辑器插件处理焦点与选区，保存上下文位置。组字期间避免打开局部编辑器、重挂载或刷新译文。 |
| 切到完整源码，再回到刚才位置 | CodeMirror 6 提供源码视图。切换时用块位置与块内偏移映射选区和滚动位置。只把当前模式作为可编辑状态，切换时交接文档快照。 |
| 改一段后保留其余 Markdown | 以 Milkdown Kit 7.24.0 的 `preserveSourceCtx` 为验证起点。它尽可能保留未改动的块，部分情况仍可能整篇规范化。应用须检查候选保存结果，对会重写未修改内容或丢失语法的情况提供源码编辑或明确的保存选择。 |

参考 Typora 的单栏编辑、模式切换保留位置，以及表格键盘导航。首轮从最常用的正文操作验证实际输入手感。译文始终作为独立视图显示。[Typora 实时预览](https://support.typora.io/Quick-Start/#live-preview) · [Typora 编辑模式](https://docs.typora.io/guide/writing-modes) · [Typora 表格](https://docs.typora.io/guide/tables) · [Milkdown 原文保留 API](https://milkdown.dev/docs/api/core#preservesourcectx-slicetype)

已在本机使用 Node 24.22.1、Milkdown Kit 7.24.0 和 CommonMark/GFM 预设运行无界面探针。LF 和 CRLF 样例在未修改时均原样输出。修改一个普通段落后，未改动的 Setext 标题、引用链接及定义、列表缩进、Mermaid 围栏和表格仍保持原样。探针调用 `getMarkdown` 检查原样输出，并用编辑器事务和 `documentSerializerCtx` 检查修改后的结果。旧原型锁定的 7.23.0 未查到该接口。完整语料、模式切换、鼠标操作和两端 IME 仍需在应用中验证。[Milkdown 7.24.0](https://github.com/Milkdown/milkdown/releases/tag/v7.24.0)

<a id="editor-engine"></a>
## 六. 编辑器与前端取舍

| 选项 | 决策与依据 |
| --- | --- |
| **Milkdown Kit + ProseMirror** | 主选。继续使用 Markdown 解析、序列化和编辑器事务的现有技术路径。按需接入表格、列表、历史和代码块等插件。Crepe 的成熟组件可选择性复用，由新界面统一工具栏、菜单、焦点和主题。 |
| **Tiptap** | 同样基于 ProseMirror，可作为编辑扩展的备选。其官方 Markdown API 在调研时仍标为 Beta。切换会改变解析、序列化与扩展层，须重新验证表格、HTML、代码围栏和原文保留。 |
| **Muya** | MarkText 使用的 Markdown 编辑内核，可作为就地编辑与源码显隐的行为参考。独立包的项目文档仍提示 API 可能变化且暂不推荐生产采用。若 Kit 在行内编辑上存在根本限制，可用同一语料测试 Muya 后重审。 |
| **直接使用 ProseMirror** | 保留为局部替代路径。可以精细控制编辑事务和视图，但需要自行维护 Markdown 映射与更多富文本交互。只有实测表明 Kit 的限制无法通过公开扩展解决时，再扩大这一方案。 |
| **以 CodeMirror 为正文内核** | 以 Markdown 原文驱动视图，对原文定位和语法显示有利。首发强调直接操作排版后的列表、表格、图片和预览块，采用该路线需额外维护这些交互，因此 CodeMirror 6 用于源码模式和代码块。[Obsidian 的 CodeMirror 装饰示例](https://docs.obsidian.md/Plugins/Editor/Decorations) |

React 负责应用界面、设置、标签和交互状态。由编辑器内核持有正在编辑的文档、光标和撤销历史。通过稳定的容器挂载编辑器，避免每次输入都驱动整页渲染或触发完整序列化。CodeMirror 6 同时覆盖源码模式和代码块编辑，语言包、Mermaid 和大型预览按需加载。前端构建沿用 Vite，将浅色、深色和正文排版做成统一样式标准。React 带来的加载与渲染成本纳入下文性能预算。[Milkdown Kit 与 Crepe](https://milkdown.dev/docs/guide/getting-started) · [ProseMirror 事务与装饰](https://prosemirror.net/docs/guide/) · [Tiptap Markdown API](https://tiptap.dev/docs/editor/markdown) · [Muya 集成状态](https://github.com/marktext/marktext/tree/develop/packages/muya) · [React 对外部 DOM 的接入](https://react.dev/learn/manipulating-the-dom-with-refs)

<a id="architecture-boundaries"></a>
## 七. 下一阶段架构的确定边界

- **文档与会话**。以 Markdown 文件为持久格式。未编辑时保存结果应与原文件字节一致。编辑后需要测试 YAML、CRLF、BOM、HTML、相对资源路径和未知语法的保留；无法可靠往返的内容可安全转入源码编辑。设置和会话起步用版本化 JSON，草稿独立按文档持久化。保存要检验外部文件修改，并在失败时保留可恢复草稿。等有全文索引之类的实际需求，再评估 SQLite。
- **桌面与文件系统**。Rust 负责授权文件、保存和恢复；宿主接口负责打开对话框、文件关联与平台路径。分别验证 Windows UNC 路径、中文文件名、CRLF、文件锁和更名冲突，以及 macOS Finder 打开和签名安装。文件保存替换与崩溃恢复须在各目标平台有集成测试。[Tauri 能力管理](https://v2.tauri.app/security/capabilities/)
- **AI 与编辑隔离**。Rust 负责翻译请求和系统凭据。先验证 `keyring` 的 macOS Keychain、Windows Credential Manager 实现，以及旧版密钥是否需要用户重新授权或迁移。译文仅作为编辑器视图装饰，原文变化时舍弃过期响应，中文输入法组字期间延迟插入。测试服务用固定样例，翻译性能与编辑性能分别计时。[keyring 平台凭据](https://docs.rs/keyring/latest/keyring/v1/index.html) · [ProseMirror 装饰](https://prosemirror.net/docs/guide/#view.decorations)
- **验证和交付**。一个仓库、锁定依赖、按平台跑构建和文件行为测试。先尝试官方文档推荐的 WebdriverIO Tauri 服务，嵌入式测试驱动仅出现在测试包中。实际输入法、窗口行为及签名安装用真实系统验证。macOS 对外安装包需准备签名和公证，Windows 需准备安装包签名以及 WebView2 分发选项。[Tauri WebDriver](https://v2.tauri.app/develop/tests/webdriver/) · [Tauri 发布与签名](https://v2.tauri.app/distribute/)

<a id="poc-gates"></a>
## 八. 双平台 POC 与判定条件

仅做打开与保存、一份富文档中的可视编辑与源码切换、一条延迟译文，以及应用退出后的草稿恢复。复用《潮汐笔记》的内容特征，再生成可随项目共享的中英混排、宽表格、CRLF 和大文档。已有内部工程文档可在本机只读验证。首轮预算暂按双平台环境就绪后 2–4 个工程日估计，置信度低，实际以 Windows 与签名环境为准。

| 场景 | 拟定通过标准 |
| --- | --- |
| 启动与打开 | Release 包上测启动到可输入的 p95，暂定 ≤ 1.5 秒。200 KiB 的普通混排 Markdown 从选定文件到可输入的 p95 暂定 ≤ 2 秒。各进行至少 20 次，区分首启、进程冷启动与热打开。 |
| 编辑与资源 | 在 200 KiB 文档编辑和切换 5 个标签时，持续键入到首帧变化的 p95 暂定 ≤ 50 ms。记录空闲、五标签和打开 1 MiB 文档时的进程树内存。1 MiB 样例用来确定大文档的可视编辑和降级策略。 |
| 所见即所得 | 用键盘新建列表与表格，完成跨格导航和撤销。切换链接或代码围栏的局部编辑，验证焦点归还。正文与全篇源码来回切换后，光标和滚动位置能回到对应段落。 |
| 输入与异步更新 | macOS 拼音和 Windows 微软拼音分别实测。一边选词一边返回译文，检查无丢字、光标或选区跳动及撤销历史污染。 |
| 文件与恢复 | 未修改保存字节一致。改一段后检查未受影响的块、空行和引用定义。验证 YAML、CRLF、相对图片、HTML 注释和未知语法。测并发外部修改、被锁文件、中断保存和草稿恢复。 |
| 安装 | 实际安装、用系统打开 .md、卸载。普通分发包和携带 WebView2 的 Windows 离线包分别报告体积。Mac 原型 4.5 MiB 仅作基线。 |

上述时间值是初始工程目标。报告记录硬件、系统与 WebView 版本、样例文件、运行口径及实际结果。Windows、本轮编辑器组合和 Electron 对照均尚未执行。先用现有 Mac 与带 GUI 的 Windows 机器或 VM 做 Tauri POC，再针对阻断项做 Electron 对照。通过核心编辑、保存和恢复验证后，进入模块规格与实现。若首发平台或必须离线部署的条件改变，重新评估发行方案及体积预算。

<a id="update-log"></a>
## 九. 改动记录

| 日期 | 变更摘要 | 关联模块 / 说明 |
| --- | --- | --- |
| 2026-12-08 | 将主体验收束为 Typora 式单栏编辑，补充局部语法编辑、源码位置映射、原文保留与判定条件。Milkdown Kit 7.24.0 的 LF、CRLF 原文保留小样本验证通过。 | [Typora 式编辑行为](#typora-editing) |
| 2026-12-08 | 补充 Flutter、React Native 与双平台原生的可行路径和重审条件。 | [其他平台路线](#alternative-stacks) |
| 2026-12-08 | 核对 0.1.6 原型代码、Mac 包与既有回归记录。提出首选技术栈、Electron 备选与双平台判定条件。 | [原型证据](#prototype-evidence) |
