# 设计体系、设计令牌与主题

| 状态 | 对应源码范围 | 创建日期 | 最后更新 |
| --- | --- | --- | --- |
| 现行，首版 v2 | `src/ui/theme/`、`src/ui/primitives/` 及各功能的样式适配 | 2026-12-08 | 2026-12-09 |

工作区、编辑器、代码、图表和译文共享一套设计令牌。`system`、`light`、`dark` 是用户的外观偏好，运行时解析成浅色或深色调色板，供现有组件即时切换。产品行为和偏好接口见[首版规格](../../01-architecture/20261208-desktop-editor-spec.md#desktop-contract)，实施进度见[首版开发计划](../../06-tracking/20261208-phase-one-development-plan.md#visual-refresh)。

<a id="source"></a>
## 一. 设计来源与维护位置

当前采用新版导出中 `Apple-` 前缀的 v2。蓝色操作强调、浅深两套中性灰及状态色取自 [Apple-Tokens](../../../design/Apple-Tokens.dc.html)。控件状态查 [Apple-Components](../../../design/Apple-Components.dc.html)，正文、源码和表格操作采用[正文画板](../../../design/Apple-DocumentReading.dc.html)，窗口构图查[浅色工作区](../../../design/Apple-Workspace.dc.html)、[深色工作区](../../../design/Apple-WorkspaceDark.dc.html)、[窄窗口](../../../design/Apple-WorkspaceNarrow.dc.html)和[设置](../../../design/Apple-PrefsAppearance.dc.html)。旧版设计与可交互预览保存在[设计导出](../../../design/README.md)。

运行时数值及映射以 [tokens.json](tokens.json) 为准。两套配色使用相同角色和布局令牌。变更布局时更新画板与本主题，变更令牌时重新生成 CSS 与布局指标。[图标画板](../../../design/AppIcon.dc.html)供下一轮迭代参考，应用沿用原有图标资源。

<a id="token-contract"></a>
## 二. 令牌结构与命名

所有公开 ID 用 `kebab-case`，按用途命名，CSS 变量前缀为 `--ln-`。同一角色在两套主题中同名，允许不同角色在某一主题使用相同值。颜色直接以用途维护，首版允许语义角色有独立取值。跨界面共用的状态由清单定义别名，组件局部的组合样式留在其模块。

| 清单字段 | 命名与输出 | 含义 |
| --- | --- | --- |
| `schemaVersion` | 整数 `1` | 清单结构版本。结构不兼容时升级，普通值调整沿用同一版本。与应用偏好记录独立。 |
| `colors.light`、`colors.dark` | `--ln-color-<role>` | 六位 sRGB 十六进制颜色。两主题需有相同角色。覆盖背景、文字、边框、强调、链接、状态和六种代码高亮。 |
| `fontFamily` | `--ln-font-<role>` | 有序字体栈，通用族和系统关键字原样输出，多词字体名加引号。 |
| `typography` | `--ln-type-<role>-{family,size,line-height,weight}` | 家族引用 `fontFamily`，`sizePx` 输出 `px`，`lineHeight` 无量纲，`weight` 输出数字。可选 `emphasisWeight` 输出 `-emphasis-weight`，`letterSpacingEm` 输出 `-letter-spacing` 和 `em`。 |
| `spacePx`、`radiusPx`、`layoutPx` | `--ln-space-<step>`、`--ln-radius-<role>`、`--ln-layout-<role>` | 正数 CSS 像素。共享间距、控件圆角、窗口尺寸和正文边距。侧栏宽度和正文预留宽度同时生成到带类型的 `layout-metrics` 入口。 |
| `motionMs` | `--ln-motion-<role>` | 共享过渡时长，单位 ms。系统减少动态效果时应用归零。 |
| `elevation.light`、`elevation.dark` | `--ln-elevation-<role>` | 两主题同名的 CSS 阴影。这里可引用清单中声明的 CSS 颜色变量。 |
| `aliases` | `--ln-role-<role>` | 引用 `color.<role>` 并输出 `var(--ln-color-<role>)`。引用目标必须在两主题存在。 |

清单中的设计值按如下方式使用：

- 共享间距从 `4 / 8 / 12 / 16 / 24 / 32 / 48` px 选取。与文档结构有关的额外尺寸归在 `layoutPx`，组件内部特有的几何可以就近维护。Mac 原生窗口控件由宿主按平台处理。
- 排版分别定义文档标题、正文、译文、代码和 UI。`doc-body` 是 `16px / 1.72 / 400`，调用方按同一角色取字号、行高和字重。源码与围栏代码共用 `code` 和等宽字体。正文和状态文案中的中英文使用清单的字体回退顺序，离线环境用可用的本机字体完成首屏。
- 正文文字列最大宽度为 `860px`，实际宽度随编辑区收缩。正文居中，水平留白介于 `22px` 和 `56px`。长代码和宽表局部滚动。
- 中央区域按文档标题和操作、标签条、独立滚动的正文、状态栏排列。工具栏、标签条和状态栏分别使用 `52px`、`36px` 和 `24px` 基线。可视与源码用独立的平面按钮切换，当前模式以文字颜色和底线标识，次要文档操作放进菜单，窄窗口保留图标及其键盘焦点、可访问标签和提示。
- 文件树默认 `248px`，大纲默认 `240px`。拖动面向正文的一侧边缘可在 `180–420px` 范围内调整，内嵌时至少留出 `440px` 编辑区，覆盖时至少留出 `48px` 可点按区域。两栏在当前窗口各自记住宽度，收起再打开会沿用。实际可用空间不足时限制显示宽度，窗口恢复后再使用原宽度。
- 文件树在工具栏使用同一开关，目录展开时显示打开轮廓，折叠时显示闭合轮廓。分隔条悬停、聚焦和拖动时显示强调色，键盘可用左右方向键及 Home、End 调整。
- 列表标记用 `list-marker` 并和首行文字对齐。表体采用 `doc-table`，表头用 `table-header-surface`、600 字重和单线分隔，表体使用轻度隔行底色。表格选中、悬停或以键盘聚焦时显示右上角操作入口，浮层不改变正文排版。源码与正文共用阅读列，CodeMirror 使用透明背景和无框焦点样式。译文用 `doc-translation` 和独立底色，双语进度位于标签下方。

| 侧栏 | 最小内嵌窗口宽度 | 宽度不足时 |
| --- | --- | --- |
| 文件树 | `820px` | 从工具栏临时覆盖 |
| 大纲 | `960px` | 从工具栏临时覆盖 |

覆盖态同一时刻只显示一个侧栏。关闭、按 Esc 或切换到另一侧时按焦点进入路径归还焦点。在覆盖文件树中成功打开文件后收起覆盖层，并把焦点交给编辑器。窗口宽度恢复时重新使用两个独立的展开偏好。内嵌侧栏以宽度过渡开合，覆盖抽屉沿侧边滑入和滑出。抽屉退出时立即停用交互。模态弹窗在淡入淡出期间由原生 `dialog` 管理焦点与背景隔离。

<a id="usage"></a>
## 三. 模块边界与接入

| 位置 | 职责 |
| --- | --- |
| `ui/theme` | 提供主题样式入口、系统主题读写辅助与纯布局指标。应用的可订阅外观状态由 `app/appearance` 持有。 |
| `ui/primitives` | 按钮、输入、弹层和状态提示消费令牌。控件通用的交互状态和焦点行为集中维护。 |
| `app/bootstrap`、`app/shell` | 启动时统一加载主题样式，装配主题与偏好接口。根节点设置 `data-theme="light"` 或 `data-theme="dark"`，同步 CSS `color-scheme` 供浏览器原生控件。应用内弹层挂在同一主题根下。 |
| `features/workspace/layout` | 以 `ResizeObserver` 取得工作区内容宽度，并用生成的布局指标计算内嵌与覆盖态。展开偏好可单独初始化、读取和更新，便于后续由会话快照恢复。侧栏关闭或缩放卸载时将原先持有的焦点归还入口。 [ResizeObserver](https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver) |
| `features/editor` | 正文、CodeMirror、代码高亮、Mermaid、HTML 和译文消费公共角色。需要颜色实值的渲染库由所属适配器读取已生效的角色。受限 HTML 预览如使用隔离上下文，只传递白名单里的文档角色。 |
| `platform/contract`、`platform/tauri` 与 Rust `preferences` | 沿用 `Theme`、`getTheme()` 和 `setTheme()`。Rust 偏好服务串行合入主题及翻译配置的变更。 |

生成步骤从 JSON 校验主题对称性、单位、引用目标和输出名称，按稳定顺序产出主题 CSS 与布局指标模块。应用构建和开发启动使用相同生成入口。运行时只载入生成后的变量与当前模式，组件直接用 CSS 或所在渲染器的适配入口。工作区只在面板状态变化时发布新的布局状态，拖动期间分隔条直接更新侧栏的 CSS 宽度，松手后提交到布局状态。窗口缩放时重新核对可用空间。

可视表格和安全 HTML 表格复用 `tableGrid`、`tableHeaderDivider` 和 `tableHeaderSurface` 角色。表格按内容分配列宽，窄窗口优先折行，超出正文时在表格区域内滚动。代码高亮类在源码和可视模式映射至同一套语法色。Mermaid 适配器读取当前生效的 CSS 色值和正文字体，主题变更时重新生成静态图像。

WebKit 滚动条宽度和高度均使用 `scrollbar-size` 的 `7px`，轨道透明，滑块使用当前主题的 `scroll-thumb` 与 `scroll-thumb-hover`。文件树和大纲的滚动条靠近正文分隔线，分隔线以内留 `4px` 槽距。两侧列表和正文保留原生滚动槽，滚动后保持显示 `650ms`，指针进入滚动条所在一侧的 `20px` 感应区也可唤出。显隐使用 `scrollbar` 的 `160ms` 过渡，并跟随系统减少动态效果偏好。标题和操作留在两侧滚动区之外。根目录与其他吸顶祖先沿用 `navigation-row-height` 的行高排列，最多三层。

设置弹窗使用 `settings-panel-height` 的 `520px` 高度。窗口空间不足时按可用尺寸缩小，外观和翻译分类共用外框。标题、分类和返回按钮固定，较长内容在内部滚动。

文档标签在标签容器上应用悬停底色，标题和关闭按钮共用同一底色。已选标签使用 `surface-tab-active-hover`，其余标签使用 `surface-tab-hover`，键盘焦点仍绘制在实际控件上。

下面是大纲选中项的用法。前景和背景具有各自语义，焦点留有独立轮廓。

```css
.outline-row[aria-current='location'] {
  color: var(--ln-role-selection-text);
  background: var(--ln-color-surface-selection);
  border-radius: var(--ln-radius-row);
}

.outline-row:focus-visible {
  outline: var(--ln-layout-focus-ring-width) solid var(--ln-role-focus-ring);
  outline-offset: var(--ln-layout-focus-ring-offset);
}
```

优先查已有角色，再决定是组件局部组合还是公共令牌。新增公共角色时同时补两主题的值、使用场景和需要的对比度检查。组件样式中的颜色字面量限于设计清单及有明确依据的外部内容适配，视觉例外记录使用位置和理由。应用构建使用本地资源或系统回退，预览画板的外部字体链接只用于设计稿。需要随包分发字体时在资产接入阶段核对许可、体积和两端回退。

<a id="theme-runtime"></a>
## 四. 主题运行机制与异常

1. **启动。** 原生窗口先保持隐藏。挂载工作区前给偏好读取最多 1.5 秒，失败或超时则跟随系统并允许重试，系统查询不可用时回退浅色。工作区有主题后请求显示窗口。宿主等待 4 秒仍未收到成功显示信号时，尝试显示可关闭的启动页面。若窗口显示失败则退出进程。
2. **选择或系统变化。** `light`、`dark` 直接解析。`system` 用 `matchMedia('(prefers-color-scheme: dark)')` 解析并订阅变化，退出跟随系统时解绑，回到跟随系统时重新读取。系统变化仅更新有效主题，应用复用现有组件和编辑器实例。 [prefers-color-scheme](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-color-scheme) · [color-scheme](https://developer.mozilla.org/en-US/docs/Web/CSS/color-scheme)
3. **用户偏好写入。** 界面即时呈现最新选择，单通道串行写入。已有请求时，未发送的选择合并为最后一次。成功确认对应的选项。若已有更新选择，旧失败不得覆盖它。最后一次写入失败且没有更新选择时，恢复最近一次成功确认的偏好并显示可重试错误。读取失败过的会话以系统模式作为临时回退，重试读取时以宿主记录为准。损坏的偏好文件仅在用户选择新主题时备份并重建，不兼容版本等待重新读取。重启从 Rust 最近一次成功持久化的数据恢复。
4. **编辑器更新。** 普通主题变化更新根属性和样式，CodeMirror 通过现有实例更新主题配置。任一编辑面正在组合输入时缓存最后一个有效主题，在组合结束且已提交文字进入编辑器状态后再统一刷新。Mermaid 等异步预览结果按文档修订、视图实例和当前有效主题校验；旧结果丢弃或按最新主题重渲染。应用主题前后焦点、选区、滚动锚点与撤销历史保持连续。
5. **后续扩展。** 优先在相同角色契约下增加调色板。将新主题作为可保存的选项时，同时更新 `Theme` 契约、偏好兼容、设置项、系统映射和双端回归。现有三档的存储值保持稳定。

<a id="visual-validation"></a>
## 五. 视觉验收与设计修订

新版画板的深色蓝在白字按钮上需要更深一级。实现在深色主题用 `#0068d4`，浅色沿用 `#0066cc`。控件轮廓和表头的分隔采用 `border-control`，浅色 `#828287`、深色 `#797980`。侧栏以本地令牌合成渐变，菜单采用实色底和浮层阴影。设置面板共用分类导航，窄窗把分类放到顶部。文档正文使用独立的文字、标题、分隔线和表格角色。阅读列从 `720px` 调整到 `860px`，留白独立计算。标题留出章节间距并以细线标出一级和二级标题边界。

- 对普通文字、代码、状态、链接及译文验证实际前景和背景，目标至少 `4.5:1`。依靠轮廓辨认的控件和可见焦点提示按相邻背景检查，目标至少 `3:1`。弱分隔线承担布局分组，状态同时使用文案、图标或其他可见线索表达。 [WCAG 文字对比](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [WCAG 非文字对比](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)
- 建立固定样例验证空工作区、左右两栏开合、窄窗口、浅色和深色、长表格和列表、源码语法色、Mermaid/HTML、译文状态、设置与保存提示。覆盖 `820px`、`960px` 两个临界宽度及相邻一个像素，核对焦点、局部滚动和恢复偏好。
- 在 macOS WebKit 与 Windows WebView2 核对实际字体回退和文本指标。验证设置中切换、系统主题变化、连续切换、重启、写入失败，以及主题切换恰逢组合输入和预览返回。截图或记录标明平台、窗口宽度和主题。
- 同一次令牌变更核对两个变体的键一致、引用完整、生成结果稳定、关键配色达标。变更公用角色的用途时检查现有调用点；重复使用的字面量先定位归属，再决定是否要提升为共享角色。

<a id="update-log"></a>
## 六. 更新记录

| 日期 | 变更摘要 | 关联模块 / 说明 |
| --- | --- | --- |
| 2026-12-09 | 记录原生滚动条的显示规则及侧栏吸顶排版 | [令牌接入](#usage) |
| 2026-12-09 | 同步细滚动条、标签悬停角色和表格内容列宽 | [令牌接入](#usage) |
| 2026-12-09 | 统一文件树开关和目录展开图标，补充侧栏拖宽规则 | [令牌结构](#token-contract) |
| 2026-12-09 | 更新正文、源码、表格工具与共享开合动效 | [正文画板](../../../design/Apple-DocumentReading.dc.html) · [令牌结构](#token-contract) |
| 2026-12-09 | 采用 v2 调色板、工作区构图、设置导航和新侧栏阈值 | [设计来源](#source) · [令牌结构](#token-contract) |
| 2026-12-09 | 同步编辑表格、代码着色与预览图表的令牌接入 | [令牌接入](#usage) |
| 2026-12-08 | 从首版画板提取令牌，定义主题运行机制、组件接入及视觉验收 | [令牌清单](tokens.json)与[阶段计划](../../06-tracking/20261208-phase-one-development-plan.md) |
