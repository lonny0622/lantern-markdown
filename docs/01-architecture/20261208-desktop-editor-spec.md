# 首版桌面编辑器技术规格

| 状态 | 对应源码范围 | 创建日期 | 最后更新 |
| --- | --- | --- | --- |
| 草案，M4 macOS 已验收 | `src/`、`src-tauri/`，后续验收放入 `tests/` | 2026-12-08 | 2026-12-10 |

<a id="scope"></a>
## 一. 背景与目标

用户从 Finder 或资源管理器打开一份本地 Markdown，在排版后的正文里改列表和表格，随时查看源码。关闭应用后再打开，可以从原来的标签和阅读位置继续。开启双语时，译文随段落显示，拼音选词、原文件和撤销历史保持独立。

首版覆盖单窗口多标签、新建无标题文档、打开文件或文件夹、左侧文件树与右侧文档大纲、保存及另存为、未保存关闭确认、草稿和会话恢复、浅色和深色主题、Typora 式单栏编辑、完整源码视图、代码高亮、Mermaid 与安全 HTML 预览，以及可配置的段落翻译。同步、协作、移动端及新的导出格式另行确认。首发验证暂按 macOS Apple Silicon 和 Windows 11 x64。产品需求来自本项目此前的交互 brief 与已确认的编辑方向。界面构图、组件和令牌参考[首版设计导出](../../design/README.md)。

新版工程的启动和外观验证见[开发计划](../06-tracking/20261208-phase-one-development-plan.md#m0)。编辑相关基线来自独立工作区的 0.1.6 macOS 原型及 Milkdown Kit 7.24.0 的本地小样本验证，详见[原型证据](20261208-technology-selection.md#prototype-evidence)和[原文保留验证](20261208-technology-selection.md#typora-editing)。新版的应用级编辑验证见[实施与验收](#delivery)。

<a id="architecture"></a>
## 二. 整体架构与职责

采用 [Tauri 2、Rust、React/TypeScript、Milkdown Kit 与 CodeMirror 6](20261208-technology-selection.md#recommendation)。React 持有窗口和工作区的呈现状态，编辑器持有当前正文和编辑历史，Rust 持有文件授权、磁盘版本与本地持久化。通过一层类型化的 Tauri 进程间通信（IPC）接口调用系统能力。跨平台差异集中在原生文件打开、保存、凭据和安装环节。[Tauri IPC 命令](https://v2.tauri.app/develop/calling-rust/)

前端的工作区、文件树、文档会话、编辑器和翻译各自维护可定位的功能入口。Rust 将命令入口分离于文件、会话、偏好、翻译服务及平台适配。完整目录、状态所有权、模块入口和依赖检查以[目录分层与模块架构](20261208-module-architecture.md)为准。

已有原型中的 Markdown 样例、宽表布局、原文回退、异步译文隔离与测试方法按行为复用。双平台验证期间保持同一套编辑器与测试文本，便于区分编辑内核和系统 WebView 的问题。

<a id="workspace"></a>
## 三. 文档与编辑流程

### 3.1 打开和标签切换

系统文件对话框支持多选 UTF-8 Markdown，显式打开同时支持 `.txt`。系统关联主入口为 Markdown 后缀。macOS 的文件打开事件和 Windows 启动参数都由 Rust 接收。Rust 在窗口初始化时记录待处理路径。前端完成恢复后监听 `open-requests-available` 并拉取已有路径。后续事件再次排空，事件本身无需携带文件路径。Windows 重复启动将参数传给已有实例。批量失败按文件展示，已打开成功的标签继续可用。[Tauri 单实例插件](https://v2.tauri.app/plugin/single-instance/)

Rust 为每个授权文件发放进程内有效的 `FileId`。同一已打开文件经规范路径或可靠的系统身份判为重复时，切到原标签，保留其中的未保存修改。相同文件名的标签通过路径提示区分。切换标签时保留内存中的选区与编辑器状态。已有文档在屏幕上时，首次打开的新编辑器先在离屏初始化，完成后再同时切换标题、正文和滚动位置。加载期间保留原视图，正文暂停接收输入。检查点保存源码偏移和滚动位置。启动时先挂载活动标签，其他标签在首次激活时才初始化编辑视图。新建、打开、保存、另存为、关闭和源码各有菜单与平台快捷键。macOS 中常用快捷键使用 Command，Windows 使用 Ctrl。

欢迎页和标签栏提供「新建文档」，也可使用 ⌘N。无标题文档直接进入可视编辑，保存在工作区会话中。若有正文修改，按草稿机制持久化，重开后仍可直接编辑。首次保存由系统对话框选择目标文件。窄窗口可通过标签栏的列表在已打开标签间切换。

标签栏内用左右方向键浏览，用 Home 和 End 跳到两端，用 Enter 或空格打开焦点所在的标签。目标编辑器准备期间，目标标签显示等待状态。活动或正在打开的标签自动滚入可见范围。

最近使用的标签可复用隐藏的编辑视图。视图缓存按标签数量和打开时的原文长度限制。移出缓存时释放可视编辑器的 DOM，保留当前文档、选区和撤销历史。返回时从内存中的编辑状态重建视图并恢复滚动位置。

<a id="editing"></a>
### 3.2 可视编辑、源码和位置映射

普通 UTF-8 Markdown 进入单栏可视编辑。CommonMark 和 GFM 作为首轮语法基线，优先验证标题、强调、链接、图片、引用、嵌套列表、待办、表格和代码块。表格支持直接编辑单元格、跨格导航和行列操作。光标进入表格、指针悬停或键盘聚焦操作入口时显示工具按钮。链接、行内代码与可预览围栏提供就地编辑入口。编辑扩展沿用同一文档事务和撤销记录，工具栏、主题和预览更新只改变视图。

可视 Markdown 表格和安全 HTML 表格按内容分配列宽。日期、状态和短编号等短文本优先占用单行所需宽度，较长内容在可用列宽内折行。列过多时在表格区域内横向滚动。可视单元格随编辑、撤销和重做更新布局，列宽判断仅用于显示。

点击可视编辑中的 Markdown 链接，或聚焦链接后按 Enter，即可打开目标。悬停在链接上时显示手型指针。相对文档链接沿用标签打开与去重流程。链接带锚点时，在目标编辑器就绪后定位对应标题或可视文档里的显式命名锚点。当前文档内的锚点直接定位。宿主按源文件位置解析相对路径，工作区内的源文件使用已授权根目录，独立打开的源文件使用其同级目录。HTTP 和 HTTPS 链接交由系统默认浏览器处理。

右键 Markdown 链接，或将光标放入链接后按 `⌘K`（Windows 为 `Ctrl+K`）或选择「更多」中的「编辑链接地址」，在链接旁显示地址编辑框。完成后以一条可撤销的事务更新整个链接的地址，保留文案、行内样式和可选标题。取消保留原地址。修改仍通过原文检查和普通保存流程。

Markdown 原文是持久化格式。每个标签同一时刻仅一个模式可写。可视模式由 ProseMirror 持有正文和撤销状态，源码模式由 CodeMirror 持有文本和撤销状态。切换前结束已提交的编辑事务，保存当前位置和当前快照。需要时用源文档中顶层块的范围及块内偏移映射光标和首个可见块，位置无法精确映射时落到最近的存活块。未编辑的来回切换复用原状态。另一模式有编辑并提交后，重新建立当前模式的撤销基线。首版撤销在各模式内连续工作。

UTF-8 BOM、YAML front matter 和换行信息纳入原文。包含 YAML、引用定义等需要保护的结构时初次打开进入源码模式。源码模式可查看和修改原始语法。HTML 片段在可视文档中保存原始文本，显示只读预览。顶层配对 HTML 块支持 `<details>` 内的 Markdown 表格。引用和列表内跨 Markdown 块的 HTML 按语法片段保存，保留原有容器前缀。HTML 源码和过滤后的显示结果分开存放。[Milkdown 原文保留接口](https://milkdown.dev/docs/api/core#preservesourcectx-slicetype)

代码语言按围栏语言声明延迟加载，着色只添加视图装饰。可视模式默认展示 Mermaid 图表并折叠源码。通过「查看源码」或「收起源码」开合编辑区，图表保持显示。源码模式可开启图表与 HTML 预览。Mermaid 使用严格模式和静态 SVG 图片，拒绝文档内的渲染器配置。HTML 使用允许列表，支持常见的排版、表格和折叠元素，忽略事件和资源地址。预览失败时保留围栏或 HTML 源码入口，用户可继续编辑。

主题默认为跟随系统，用户可选择浅色或深色。正文最大阅读宽度按设计稿确定，随窗口收缩。列表标记对齐首行，表头与数据行可辨，列宽按内容分配。宽表和长代码行在自身区域滚动。正文、代码和译文的排版、颜色和主题应用机制见[设计体系](../02-design/20261208-design-system/README.md)。

组字期间，保存、模式切换或关闭动作等待已提交文字进入编辑器状态。译文、图表和主题的外部刷新推迟到输入法组合结束后，避免更新当前编辑 DOM。应用读工作区状态时以已提交的编辑事务为准。

<a id="file-save"></a>
### 3.3 原文检查、保存和冲突

1. 文档保存流程在保存时向编辑器获取当前标签的不可变快照，并从文档会话获取它所依据的 `FileVersion`。正文无修改时复用原始字节。可视模式用 Milkdown 的原文保留能力生成候选文本，再检查重新解析后的文档语义、受保护原文片段和未影响块。来源映射不足时将该结果视为待确认。
2. 有语义差异、未知语法遗失或受保护片段变化时，暂停保存，保留可编辑草稿并提供重新打开原文源码的入口。仅有由序列化带来的范围外格式改写时，显示候选差异。用户可以回到编辑、保存副本，或确认这一次候选快照。确认随快照失效。用户在源码中亲自修改的文本按实际编辑结果原样保存。
3. Rust 在文件锁内准备同目录临时文件，写入并同步文件内容。替换前重新核对授权目标及 `FileVersion`，在支持的文件系统上用平台原子替换能力提交，适用时同步目录元数据。对新文件使用不会覆盖已存在文件的创建或提交方式。比较窗口外仍可能存在未协调的外部写入，外部检测与原子替换的覆盖范围由平台验收记录。无法满足写入语义时保留草稿，允许另存到可用位置。[Rust 临时文件持久化](https://docs.rs/tempfile/latest/tempfile/struct.NamedTempFile.html#method.persist)
4. 发现文件已改、消失、被锁或无写权限时返回相应错误，保留编辑状态及旧基线。外部改动走比较、重新打开磁盘版本或另存为。另存为由系统对话框授权目标，确认替换后也要重新核对版本。目标已在其他标签编辑时，提示选择其他目标或先处理该标签。对可能已替换但确认失败的情况返回 `writeUncertain`。普通保存会先读取磁盘，内容一致时允许按新版本重试同步，期间保留未保存草稿。macOS 替换会复制 ACL 和文件扩展属性。卷不支持复制元数据时仍可保存，权限拒绝时保留原文件并允许另存。文件所有者及创建时间的保留不作保证。
5. 成功后以返回的版本和被保存的快照更新基线。保存期间新增的编辑继续显示未保存，再次保存时使用最新确认的磁盘版本。关闭有修改的标签提供「保存」「放弃」「取消」。保存失败或取消选择时继续保留标签。放弃后等会话清单提交成功再回收对应草稿。

<a id="workspace-recovery"></a>
### 3.4 草稿、恢复和版本共存

工作区在编辑提交、标签切换和退出时生成会话快照。输入停止约 600 ms 后写草稿，连续输入以约 2 秒为一次合并写入上限，这两个值为初始工程默认。系统只把已成功提交的会话快照视为可恢复。正常退出先提交最新快照，若失败则允许在当前窗口处理错误、重试或由用户确认退出。强制退出时恢复到最近一次已提交的位置或编辑内容。

Rust 保存版本化的本地会话。先将草稿写入按内容校验和寻址的独立文件，再原子替换整份会话清单。可以安全往返且能重开为可视编辑的快照保存 Markdown。语义无法往返、格式需要核对或生成标记会导致重开为源码时，保存原始 Markdown、版本化编辑器文档和选区。失败时保留上次已提交清单，清理仅触及无引用且确认属于当前配置的草稿。工作区按快照序号串行提交，迟到的旧快照不能复活已关闭的标签。M2 重启书签采用源码的 UTF-16 偏移和视口滚动像素。通过可视结构恢复的草稿额外恢复编辑器选区。块级滚动定位留在后续编辑体验验收范围。

| 重开时的状态 | 恢复结果 |
| --- | --- |
| 文件可读，且草稿依据的磁盘版本一致 | 恢复到原标签，显示未保存标记。 |
| 文件可读但版本已改变 | 打开当前磁盘版本，并在独立标签保留恢复的草稿。草稿与原路径不直接绑定写回。 |
| 文件路径失效、权限丢失或分区暂不可用 | 显示可定位的文件问题。若存在草稿，仍可打开或另存。 |
| 可视编辑临时无法得到安全 Markdown | 草稿保存编辑器结构、选区及所依据的原文。重开时校验编辑器结构版本并重建视图，随后继续对保存文本做原文检查。结构不可读时仍可查看和复制原文与恢复记录。 |
| 会话或草稿版本未知或受损 | 保留原数据用于恢复，提示使用相容版本或另存恢复数据。有效文档仍可打开。 |

开发和验收使用独立于 0.1.6 的应用配置与测试语料。用户的普通 Markdown 文件可以在新版直接打开。旧版会话、草稿和钥匙串配置的导入为独立决策，旧配置留给原型作为恢复入口。首个正式发行前确定应用标识与配置迁移方式。

<a id="folder-tree"></a>
### 3.5 打开文件夹与左侧文件树

用户从「打开文件夹」选择一个或多个目录，左侧文件树将它们追加为同级根目录。重复选择同一目录时展开已有根目录。根目录和子目录均可独立展开或折叠，也可一次折叠全部目录。点击文件按现有标签规则打开或切换。将根目录从树中移除后，已打开的标签和草稿继续可用。活动文件路径与可见树项一致时，该树项突出显示。

文件树标题和操作固定在列表上方。向下滚动展开的分支时，根目录和父目录逐层吸顶，合计最多三层。吸顶的目录仍可点击折叠，滚出对应分支后让位给下一分支。

先读取展开根目录的直接子项，再按需读取用户展开的层级。子目录排在可打开的文件前，同类按显示名称自然排序，文件后缀和直接打开功能一致。目录首次展开时显示读取状态。手动刷新时保留已展示的目录和滚动位置，逐分支更新实际内容，并使折叠分支在下次展开时重新读取。空目录显示空状态，失败时在对应节点提供重试。刷新或移除时丢弃相应根目录的在途结果。

Rust 只遍历通过系统选择器或已保存会话授权的根目录。枚举和打开均校验解析后的实际目标在授权根内。符号链接和 Windows 目录联接不能绕过根目录限制，目录循环不继续展开。树项只有在用户实际打开时取得 `FileId`，随后沿用文件级编辑与保存契约。

<a id="outline"></a>
### 3.6 右侧文档大纲与侧栏布局

右侧大纲展示活动文档的 Markdown 一级至六级标题，按文档顺序组织层级。跳级标题挂到前面最近的较高层标题下。分组可独立展开收起，也可折叠所有分组。点击标题后在当前编辑模式中滚动到对应位置，并随滚动更新当前章节提示。重复标题使用各自的位置定位。大纲导航只改变视图位置，正文文本、选区和撤销历史继续由编辑器持有。

可视模式从已提交的编辑器文档提取标题，源码模式按 Markdown 解析结果提取，代码围栏中的标题标记不会进入大纲。编辑标题和切换标签时更新大纲，异步结果按活动标签、模式与修订号核对。空文档或无标题时显示空状态。标题身份可映射时保留当前标签里的分组折叠状态。

大纲的面板标题和折叠所有标题操作固定在列表上方。展开的上层标题沿用文件树的吸顶规则，仍可定位和折叠。两侧栏的开关各保留在工具栏。两侧列表和正文滚动区域的滚动条平时隐藏，滚动或指针进入右边缘时显示。

两个侧栏各有独立开关，操作入口可通过键盘到达。拖动侧栏面向正文的边缘可以改变宽度，键盘焦点落在边缘时也可以调整。宽度在当前窗口内独立保留，可用空间由侧栏布局规则限制。窄窗口优先保留正文宽度，侧栏按需临时覆盖显示。覆盖文件树中成功打开文档后收起侧栏，并将焦点交给编辑器。窗口恢复足够宽度后回到用户选择。会话快照保存根目录的顺序、每个根的展开状态和子目录路径，以及两个面板的展开偏好。恢复时只读取已展开的分支。根目录不存在或权限失效时保留该目录的提示，其余根目录和标签按自身状态恢复。

<a id="settings-window"></a>
### 3.7 顶栏与独立设置窗口

活动文档名称、模式、双语、保存和侧栏入口共用窗口顶栏。macOS 保留系统窗口按钮，在顶栏留出可拖动区域。设置按钮和 `⌘,` 打开独立的设置窗口。再次打开时激活已有窗口。外观与翻译使用同一个固定尺寸窗口和各自的内容区。关闭设置窗口不关闭编辑工作区；关闭主窗口仍按原有草稿流程处理。

应用、安装包与系统菜单统一显示 Lantern。设置中的「关于」显示应用图标、简介和版本。macOS 的「关于 Lantern」打开同一个设置分类。首版继续使用 `com.lantern.markdown.dev` 读取现有工作区、偏好与本机凭据。

设置窗口获得焦点时停用面向文档的菜单项，`⌘W` 关闭设置窗口，`⌘,` 保持当前分类。表单组字时按 Esc 交给输入法处理。

外观和翻译配置保存后由宿主通知主窗口。外观在输入法组合结束后应用；翻译沿用配置版本作废旧请求和显示结果。目标语言支持从常见语言中选择，也保留自定义名称和以前保存的名称。浏览器预览的设置通过本地对话框呈现。

<a id="file-discovery"></a>
### 3.8 目录搜索、最近文件和复制代码

- 顶栏搜索按文件名和相对路径匹配已打开目录及其子目录。多词全部匹配，忽略大小写，沿用文件树的隐藏项、链接、文件类型与授权边界。Rust 在后台单次最多检查 50,000 项，从扫描范围内选取排序最靠前的 100 个匹配，优先显示文件名命中项。关键词或根目录变化后只显示新范围的结果，截断和读取失败会提示。搜索弹窗隔离工作区快捷键，点击结果使用已有的目录文件打开流程。
- 欢迎页显示最多 20 个本机最近文件。成功打开或另存为后按规范路径去重，最近一项排到前面。无历史记录时用本次恢复成功的标签初始化。宿主原子写入历史，路径优先以 UTF-8 字符串保存，必要时保留系统原生编码。历史无法解析时备份原始字节再重建。列表隐藏暂时找不到或已被链接替换的路径，重开时按不透明历史 ID 再次核对路径。历史读写失败与文档打开、保存结果分开处理。
- 可视代码块的复制按钮将当前代码纯文本写入系统剪贴板。Mermaid 折叠源码时也可复制。等待剪贴板时保留按钮的键盘焦点。反馈位于代码头部，复制不产生编辑事务。原生剪贴板调用只接受工作区窗口的写入。

<a id="interface-language"></a>
### 3.9 界面语言

设置的外观分类提供简体中文和 English，首次启动及旧偏好缺少语言字段时使用简体中文。选择后立即同步主窗口、独立设置窗口、应用菜单和应用提供的后续文件选择器标题，重新启动沿用保存的语言。编辑器组字时，主窗口等待组合结束再应用界面语言。已打开文档、正文、选区和撤销记录继续由原编辑器实例持有。

界面语言与段落翻译目标语言各自保存。预置目标语言在下拉和双语状态中使用当地化名称，提交给翻译服务的目标语言值保持原配置。Markdown、文件名、自定义的语言名称和译文以原文字面内容显示。

<a id="translation"></a>
## 四. 逐段双语与凭据

双语按标签开启，启动恢复后默认关闭。未配置时引导到翻译设置。开启前显示当前文档、服务地址、模型和目标语言，并可返回设置。活动文档、编辑器实例或设置版本变化时关闭并作废当前确认。用户可选择在本次运行中跳过相同配置的确认，配置变更后需要重新确认。任务触发以已提交的正文为准，首版发出普通段落及标题中可读文本，排除代码、表格和原始 HTML。链接只提交可见文本。译文仅在当前标签的可视模式显示。译文更新不进入 Markdown、撤销或批注持久化。

前端为任务保留标签、当前开关代次、设置版本和段落身份。段落身份绑定当前文档中的位置及原文内容。原文改变时取消对应任务并移除旧译文。切标签、进入源码、关闭双语或变更服务设置时立即淘汰旧视图结果。完成消息应用前再核对代次及当前段落，迟到结果丢弃。切回同一标签可复用内存中匹配原文和设置版本的成功结果。输入法组字时可以接收结果，待组合结束再显示。

并发默认每窗口最多 3 个请求，采用可取消的非流式段落请求。单段上限沿用原型的 12,000 个 Unicode 字符，请求超时初值 20 秒。超限段落单独反馈。翻译时顶栏显示已翻译段落数、进度条和停止按钮，双语按钮保留目标语言。停止时取消请求并保留现有译文，允许继续处理待完成段落。双语开启后，顶栏双语按钮显示选项浮层，可查看进度、打开设置或关闭当前文档的双语。完成或停止时显示浮层。正文同时最多显示 3 处在途提示，段落完成后显示译文或失败原因。段落失败时可单独重试，顶栏提供全部重试。服务端限流时按返回的等待时间启用重试。状态提示和译文共用只读编辑器装饰，保存在视图状态中。请求与缓存按文档和设置隔离，已关闭文档的内容不再进入网络队列。

Rust 按配置连接 OpenAI 兼容的 Chat Completions 接口。可填写含版本路径的基址，例如 `https://api.openai.com/v1`，也可填写完整端点。地址支持 HTTPS，HTTP 仅用于本地回环。客户端拒绝重定向。测试连接发送固定样例，启用双语并确认目的地后逐段发送当前文档的可翻译文本。密钥只经设置操作送到 Rust。macOS 钥匙串条目同时保存密钥和规范化后的完整端点，发送前再次核对端点。偏好只保存凭据引用。更换地址时解除旧密钥的关联。早期开发包留下的未绑定密钥需要在设置中重新填写并保存。替换凭据时先准备新条目再提交新配置，失败继续使用上个已确认配置。清除操作先取消引用，钥匙串条目清理失败时显示待处理状态，允许重试。代理返回值作为纯文本展示。

<a id="desktop-contract"></a>
## 五. 桌面接口与持久化契约

此处为首版设计契约，由 `src/platform` 的调用方与 Rust 命令共同遵循。传输字段为 camelCase，Rust 验证必填参数、长度、枚举及本次会话的文件授权。序号与修订号为从 1 开始、前端安全整数范围内的单调计数，`EditRevision` 是每标签内的编辑快照序号。返回 `null` 表示该操作明确定义的取消或缺省情况。类型定义是规格样例。

```typescript
type TabId = string;   // 工作区生成的稳定标识，随会话恢复。
type FileId = string;  // Rust 颁发的本次进程文件授权标识。
type FileVersion = string; // 由原始文件内容计算，跨进程可比较，调用方原样回传。
type EditRevision = number;
type Mode = "visual" | "source";
type Theme = "system" | "light" | "dark";

interface FileSnapshot {
  fileId: FileId;
  /** 用于提示同名文件，调用方不能据此授予读写权限。 */
  displayPath: string;
  /** 严格解码的 UTF-8 文本，含原有 BOM 和换行。 */
  markdown: string;
  version: FileVersion;
}

interface OpenBatch {
  files: FileSnapshot[]; // 用户选择顺序，可包含已打开文件的同一 FileId。
  failures: Array<{ displayPath: string; error: DesktopError }>;
}

type FolderId = string; // Rust 颁发的本次进程目录授权标识。
type FolderPath = string[]; // 单级名称组成的相对路径，空数组表示根目录。

interface FolderRoot {
  folderId: FolderId;
  name: string;
  displayPath: string;
}

interface FolderEntry {
  path: FolderPath;
  name: string;
  displayPath: string;
  directory: boolean;
}

interface SidebarState {
  /** 记录用户选择，与窄窗口临时覆盖显示分开。 */
  fileTree: boolean;
  outline: boolean;
}

interface FolderTreeState {
  folderId: FolderId;
  expanded: boolean;
  /** 已展开的子目录。收起根目录时保留单独的展开状态。 */
  expandedDirectories: FolderPath[];
}

interface SourceBookmark {
  /** 当前快照的源码 UTF-16 光标偏移与编辑区滚动像素。 */
  offset: number;
  scrollTop: number;
}

interface VisualRecovery {
  editorSchemaVersion: number;
  documentJson: string;
  anchor: number;
  head: number;
}

interface Draft {
  editRevision: EditRevision;
  /** 独立草稿为空。已有文件时记录草稿基于的磁盘版本。 */
  baseVersion: FileVersion | null;
  /** 有可视结构时保留进入可视编辑时的原文。 */
  markdown: string;
  visualRecovery?: VisualRecovery;
}

interface CheckpointTab {
  tabId: TabId;
  fileId: FileId | null;
  title: string;
  mode: Mode | null;
  position: SourceBookmark;
  draft: Draft | null;
  retainDraft?: boolean;
}

interface WorkspaceCheckpoint {
  /** 每次恢复生成新代次，同一代次只接受递增序号。 */
  generation: number;
  sequence: number;
  activeTabId: TabId | null;
  tabs: CheckpointTab[];
  folders: FolderTreeState[];
  sidebars: SidebarState;
}

interface RestoredTab extends CheckpointTab {
  file: FileSnapshot | null;
  issue: DesktopError["code"] | null;
}

interface WorkspaceRestoration {
  generation: number;
  tabs: RestoredTab[];
  activeTabId: TabId | null;
  issues: DesktopError["code"][];
  folders: {
    root: FolderRoot;
    expanded: boolean;
    expandedDirectories: FolderPath[];
    issue: DesktopError["code"] | null;
  }[];
  sidebars: SidebarState;
}

type SaveAsReceipt = { file: FileSnapshot; editRevision: EditRevision };
type SaveAsOutcome =
  | { kind: "saved"; receipt: SaveAsReceipt }
  | { kind: "replace"; token: number; target: FileSnapshot };

interface TranslationConfig {
  baseUrl: string;
  model: string;
  targetLanguage: string;
}

interface TranslationSettings extends TranslationConfig {
  /** 每次生效配置改变时，Rust 生成新版本。 */
  version: string;
  hasCredential: boolean;
  credentialCleanupPending: boolean;
}

type TranslationSettingsInput = TranslationConfig & {
  credential:
    | { action: "keep" }
    | { action: "replace"; secret: string }
    | { action: "clear" };
};

interface TranslationRequest {
  /** 调用方生成的请求标识，原样用于取消和匹配。 */
  requestId: string;
  settingsVersion: string;
  text: string;
}

type DesktopError = {
  code:
    | "invalidInput" | "notAuthorized" | "notFound"
    | "unsupportedEncoding" | "fileConflict" | "fileInUse"
    | "targetAlreadyOpen" | "storageUnavailable" | "writeUncertain"
    | "preferencesDamaged" | "recoveryIncompatible" | "staleCheckpoint" | "hostUnavailable"
    | "settingsChanged" | "credentialUnavailable" | "credentialReentryRequired"
    | "providerRejected" | "rateLimited" | "timeout" | "cancelled";
  /** 速率受限时可提供建议等待毫秒数，其他情况为空。 */
  retryAfterMs: number | null;
};

interface AppearancePreferences {
  getTheme(): Promise<Theme>;
  setTheme(theme: Theme): Promise<void>;
}

type Locale = "zh-CN" | "en";

interface LocalePreferences {
  getLocale(): Promise<Locale>;
  setLocale(locale: Locale): Promise<void>;
  onLocaleChange?(listener: (locale: Locale) => void): Promise<() => void>;
}

interface DesktopHost {
  appearance: AppearancePreferences;
  locale: LocalePreferences;
  /** 前端已准备好显示工作区后通知宿主。 */
  showWorkspace(): Promise<void>;
}

interface DesktopApi extends AppearancePreferences {
  chooseFiles(): Promise<OpenBatch>;
  /** 系统目录选择器支持多选，取消时返回空批次。 */
  chooseFolders(): Promise<{ folders: FolderRoot[]; failures: OpenBatch["failures"] }>;
  listFolder(input: { folderId: FolderId; path: FolderPath }): Promise<FolderEntry[]>;
  searchFolders(folderIds: FolderId[], query: string): Promise<{
    hits: { folderId: FolderId; entry: FolderEntry }[];
    truncated: boolean;
    skipped: number;
  }>;
  listRecentFiles(): Promise<{ id: string; name: string; displayPath: string }[]>;
  openRecentFile(id: string): Promise<FileSnapshot>;
  copyText(text: string): Promise<void>;
  openFolderFile(input: { folderId: FolderId; path: FolderPath }): Promise<FileSnapshot>;
  takeOpenRequests(): Promise<OpenBatch>;
  restoreWorkspace(): Promise<WorkspaceRestoration>;
  /** 读取先前授权目标的当前磁盘快照，用于比较、恢复或核对保存。 */
  readFile(fileId: FileId): Promise<FileSnapshot>;
  openDocumentLink(fileId: FileId, relative: string, folderIds: FolderId[]): Promise<FileSnapshot>;
  openWebLink(url: string): Promise<void>;
  saveFile(input: {
    fileId: FileId; expectedVersion: FileVersion;
    markdown: string; editRevision: EditRevision;
  }): Promise<{ version: FileVersion; editRevision: EditRevision }>;
  saveAs(input: {
    openFileIds: FileId[]; suggestedName: string;
    markdown: string; editRevision: EditRevision;
  }): Promise<SaveAsOutcome | null>;
  replaceFile(input: {
    token: number; markdown: string; editRevision: EditRevision;
  }): Promise<SaveAsReceipt>;
  /** 返回仅能展示已核对安全范围内的资源 URL。 */
  resolveLocalImage(input: { fileId: FileId; relativeRef: string }): Promise<string>;
  checkpointWorkspace(input: WorkspaceCheckpoint): Promise<{
    sequence: number;
    draftFailures: { tabId: TabId; code: DesktopError["code"] }[];
  }>;
  getTranslationSettings(): Promise<TranslationSettings>;
  saveTranslationSettings(input: TranslationSettingsInput): Promise<TranslationSettings>;
  testTranslationSettings(input: TranslationSettingsInput): Promise<{ sample: string }>;
  translate(input: TranslationRequest): Promise<{ requestId: string; translation: string }>;
  cancelTranslation(requestId: string): Promise<void>;
}
```

### 5.1 方法行为和错误

M2 文件与会话 IPC 的机器定义在 [TypeScript 契约](../../src/platform/contract/index.ts)、[Rust 传输类型](../../src-tauri/src/contracts/workspace.rs)及[共享响应样例](../../tests/fixtures/workspace-ipc.json)。后续功能按本节的产品语义增量接入。

- M0 实现 `DesktopHost`，应用层通过 `appearance` 使用两项外观方法。外观缺省为跟随系统。读取失败区分文件损坏 `preferencesDamaged`、版本不兼容 `recoveryIncompatible` 和存储不可用 `storageUnavailable`。用户选择新主题后，宿主先备份损坏的原始字节，再写入新配置。版本不兼容时保留原文件。宿主调用或回执不可用时返回 `hostUnavailable`。`showWorkspace` 仅由启动流程调用，异常时另有[宿主显示兜底](../02-design/20261208-design-system/README.md#theme-runtime)。

- 打开对话框取消返回空批次，另存为取消返回 `null`。系统文件事件经 Rust 验证存在性和打开范围，`takeOpenRequests` 每次原子取走当时的积压；拉取期间的新事件触发下一次读取。窗口上的 `open-requests-available` 事件由 Rust 发出，载荷为空。
- `listFolder` 返回指定目录的直接子项，根路径可为空数组。`openFolderFile` 要求具体文件路径，执行与手动打开相同的编码检查、去重与授权。Rust 按平台校验路径各段，校验失败返回 `invalidInput`，越过授权边界返回 `notAuthorized`，已移走的路径返回 `notFound`。目录失效时保留现有标签和草稿。
- `openDocumentLink` 要求源文件已有授权。宿主在包含源文件的已选根目录中选择层级最深的一项，并校验目标的规范路径。只打开该范围内的 Markdown 或文本文件。`openWebLink` 验证协议、主机及用户信息后，将地址交给系统。
- 已保存文件的单次写入成功回执携带新版本。调用方校验 `editRevision` 并按快照更新基线。文件冲突、被占用、授权不足、保存目标重复打开和无法确认结果分别映射到明确错误。`readFile` 可读回当前磁盘版本供比较，工作区仅在用户确认重新载入后改编辑器基线。错误保留对应标签和草稿，恢复动作按[原文检查、保存和冲突](#file-save)执行。
- 另存为新路径直接返回保存回执。已有目标返回其磁盘快照及一次性替换标识。窗口确认后用 `replaceFile` 提交，Rust 在文件写锁内复核目标版本。目标已在标签中打开时返回 `targetAlreadyOpen`。
- 草稿与清单仅使用宿主批准的文件记录。Rust 将 `fileId` 兑换为保存在本地清单里的路径，恢复时重新发放 `FileId`。暂不可用文件的 `FileId` 可以随清单再次保存，`readFile` 重试时仍核对实际路径和权限。独立草稿在磁盘版本冲突后以新标签标识返回，关联文件为空。清单为未知版本时报告 `recoveryIncompatible`。重复检查点可引用宿主已确认的同一标签草稿。单份草稿失败时保留同路径的上一版草稿，提交其他标签并在回执中列出失败项。整份清单写入失败时保留上次清单。
- 本地图片通过文件授权和相对路径定位，检查实际目标范围与文件类型。仅能直接读取文档所在目录树的可访问图像。超出范围时显示占位和路径信息，用户可在源码中修正引用。Markdown 或 HTML 内容不能直接指定任意文件读取命令。
- 设置测试只验证传入配置，返回固定样例的译文。主题与翻译配置分别提交，宿主串行修改最新偏好记录。变更配置时旧请求收到 `settingsChanged` 或被前端丢弃。取消按请求标识做尽力而为的网络中止，请求已结束或不存在时也可安全重复调用。除批量打开和恢复中的逐项错误，失败均以结构化 `DesktopError` 返回。界面按错误码本地化，日志仅记录诊断所需的错误类和耗时。

### 5.2 磁盘格式

界面语言通过 `get_locale`、`set_locale` 与宿主通信。写入完成后，宿主以 `locale-changed` 通知当前窗口，事件负载为语言代码。偏好文件的顶层 `locale` 保存语言代码，浏览器预览使用同源本地存储。

正式版在独立应用数据目录内维护三类版本化记录。会话清单 `workspace.json` 保存 `schemaVersion: 1`、已提交序号、活动标签和按顺序排列的记录。条目沿用 `CheckpointTab` 的显示字段，将 `fileId` 写成经宿主授权的绝对路径或空值，草稿写成对应草稿文件引用或空值。`folders` 按顺序保存经宿主授权的根路径与展开状态，恢复时重新发放 `FolderId`。旧版的单根 `folderTree` 恢复为一个已展开的根。`SidebarState` 独立保存两侧面板偏好，缺省为收起。草稿文件保存 `schemaVersion: 1` 与 `Draft`。可视结构字段可选，编辑器结构有独立版本且单份 JSON 上限为 32 MiB。清单持有标签标识和草稿引用，恢复阶段校验草稿文件的内容哈希。M1 的 `prototype-draft.json` 在缺少新版清单时只读导入。偏好 `preferences.json` 保存 `schemaVersion: 1`、主题和当前 `TranslationConfig`、设置版本及可空的凭据引用。总览返回的凭据状态由宿主生成。译文和密钥不写入这些 JSON 文件。

<a id="delivery"></a>
## 六. 实施顺序与验收

各阶段交付物、前置条件和勾选进度见[开发计划](../06-tracking/20261208-phase-one-development-plan.md#milestones)。以下场景用于验收首版产品行为，启动、输入与大文件测量沿用[技术选型判定条件](20261208-technology-selection.md#poc-gates)。

| 场景 | 环境、操作与可观察验收 |
| --- | --- |
| 可视编辑和源码 | 在两端真实 WebView 上用同一混排文档新建并编辑列表、表格和链接，切换模式继续编辑。光标和滚动回到对应内容，切换或取消局部编辑后焦点回到正文。 |
| 文件树和大纲 | 两端打开含多层子目录与同名文档的文件夹，展开和收起子目录，从树中重复打开文件。验证按需读取和标签去重。切换文档和模式、编辑或点击重复标题，验证大纲准确定位。重开验证根目录、展开分支和两侧开关可恢复。缩窄窗口后正文可继续编辑。 |
| 原文保留 | 用 LF、CRLF、BOM、YAML、引用定义和 HTML 样例对比保存前后的实际文件。未修改时字节相同，普通段落修改不改写无关内容，不安全的转换保留草稿并提示。 |
| 中文输入与双语 | macOS 拼音和 Windows 微软拼音实际选词时让测试服务返回译文。文字及光标正确，撤销只影响正文变更。随后关闭双语、改原文、换标签和换服务，旧请求结果均不出现。 |
| 保存与恢复 | 使用两种系统的真实文件，另一个进程改写磁盘内容或锁住文件后保存。检查报错、原文件及草稿。中断应用再开，恢复到最近提交的会话。旧磁盘版本变化时另开恢复草稿。 |
| 安装与资源 | 在参考设备用 Release 包统计算法预算、核对普通安装包体积与离线运行条件。安装后从系统打开 Markdown，测试升级与卸载路径。普通 Windows 包与带 WebView2 的离线包单独计量。 |

表中的场景为首版产品验收计划，已核对的工程启动、主题等结果在[开发计划](../06-tracking/20261208-phase-one-development-plan.md)按阶段记录。

<a id="pending"></a>
## 七. 待决事项

- **双平台样机。** Windows 实机或带 GUI 的 Windows VM、目标 WebView 版本与输入法是首版发布的验证前提。Mac 可以先完成独立检查，宿主及编辑器组合定版以双平台结果为准。
- **UX/UI 实现核对。** 按[首版设计导出](../../design/README.md)核对菜单、侧栏、标签溢出和窄窗口布局。文件状态、编辑模式及译文状态以本规格的行为与契约为准。
- **发行身份和原型迁移。** 在签名安装包交付前确定最低 macOS 版本、应用标识和旧配置的导入方式。正式安装范围改变时更新技术选型和迁移章节。

<a id="update-log"></a>
## 八. 更新记录

| 日期 | 变更摘要 | 关联模块 / 说明 |
| --- | --- | --- |
| 2026-12-10 | 统一 Lantern 品牌并接入设置与 macOS 菜单的关于入口 | [顶栏与独立设置窗口](#settings-window) |
| 2026-12-10 | 表格短文本优先单行，长内容按列宽折行 | [可视编辑与源码](#editing) |
| 2026-12-10 | 可视模式支持编辑已有 Markdown 链接的地址 | [可视编辑与源码](#editing) |
| 2026-12-10 | 更新标签键盘浏览、加载提示和文件树刷新行为 | [文档工作区](#workspace) · [文件树](#folder-tree) |
| 2026-12-10 | 加入简体中文、英文界面及独立的持久化语言偏好 | [界面语言](#interface-language) |
| 2026-12-10 | 同步搜索弹窗隔离、历史恢复、复制焦点、设置菜单与双语确认失效 | [目录搜索、最近文件和复制代码](#file-discovery) · [逐段双语](#translation) |
| 2026-12-09 | 支持多根目录及其恢复，兼容旧版单根清单 | [文件树](#folder-tree) · [桌面契约](#desktop-contract) |
| 2026-12-09 | 同步两侧栏独立滚动、父级吸顶与单一开关行为 | [文件树](#folder-tree) · [大纲](#outline) |
| 2026-12-09 | 同步可视 Markdown 链接和 Mermaid 源码开合行为 | [可视编辑与源码](#editing) · [桌面契约](#desktop-contract) |
| 2026-12-09 | 补充 v2 新建文档、标签切换和侧栏折叠入口 | [文档工作区](#workspace) |
| 2026-12-09 | 同步 M4 接口地址、macOS 凭据和目的地确认行为 | [逐段双语](#translation) |
| 2026-12-09 | 同步 M3 表格、代码着色、Mermaid 与受限 HTML 预览 | [可视编辑与源码](#editing) |
| 2026-12-09 | 同步 M2 文件授权、替换确认、可视草稿结构恢复和窄窗口焦点 | [文件保存](#file-save) · [桌面契约](#desktop-contract) |
| 2026-12-08 | 收录首版设计稿入口，明确界面实现参考及核对范围 | [首版设计导出](../../design/README.md) |
| 2026-12-08 | 将源码目录和模块所有权归入独立架构主题 | [目录分层与模块架构](20261208-module-architecture.md) |
| 2026-12-08 | 将打开文件夹、左侧文件树和右侧文档大纲纳入首版 | [文件树](#folder-tree)、[文档大纲](#outline)与[会话契约](#desktop-contract) |
| 2026-12-08 | 建立首版桌面编辑器技术规格草案 | [技术选型](20261208-technology-selection.md)及本项目既有需求和验证记录 |
