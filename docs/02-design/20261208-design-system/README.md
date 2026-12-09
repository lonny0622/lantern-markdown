# 设计体系、设计令牌与主题

| 状态 | 对应源码范围 | 创建日期 | 最后更新 |
| --- | --- | --- | --- |
| 实施中，M0 已接入 | `src/ui/theme/`、`src/ui/primitives/` 及各功能的样式适配 | 2026-12-08 | 2026-12-08 |

工作区、编辑器、代码、图表和译文共享一套设计令牌。`system`、`light`、`dark` 是用户的外观偏好，运行时解析成浅色或深色调色板，供现有组件即时切换。产品行为和偏好接口见[首版规格](../../01-architecture/20261208-desktop-editor-spec.md#desktop-contract)，实施进度见[首版开发计划](../../06-tracking/20261208-phase-one-development-plan.md#m0)。

<a id="source"></a>
## 一. 设计来源与维护位置

[Tokens](../../../design/Tokens.dc.html)给出颜色、字号、间距、圆角、阴影和窗口尺寸。[Components](../../../design/Components.dc.html)给出控件及状态，[Workspace](../../../design/Workspace.dc.html)、[WorkspaceDark](../../../design/WorkspaceDark.dc.html)、[WorkspaceNarrow](../../../design/WorkspaceNarrow.dc.html)和[PrefsAppearance](../../../design/PrefsAppearance.dc.html)用于核对实际组合。

本主题的 [tokens.json](tokens.json) 维护进入代码的具体数值和映射。画板中浅色和深色的 35 项颜色原值已录入，并补了控件轮廓。运行时主题样式和布局指标由清单生成。设计联审涉及值或角色时更新清单，涉及应用方式时更新本文，涉及界面构图时更新相应画板或设计来源。画板与实现规范的差异记录在[设计修订](#visual-validation)。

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
| `elevation.light`、`elevation.dark` | `--ln-elevation-<role>` | 两主题同名的 CSS 阴影。这里可引用清单中声明的 CSS 颜色变量。 |
| `aliases` | `--ln-role-<role>` | 引用 `color.<role>` 并输出 `var(--ln-color-<role>)`。引用目标必须在两主题存在。 |

清单中的设计值按如下方式使用：

- 共享间距从 `4 / 8 / 12 / 16 / 24 / 32 / 48` px 选取。与文档结构有关的额外尺寸归在 `layoutPx`，组件内部特有的几何可以就近维护。Mac 原生窗口控件由宿主按平台处理。
- 排版分别定义文档标题、正文、译文、代码和 UI。`doc-body` 是 `16px / 1.65 / 400`，调用方按同一角色取字号、行高和字重。源码与围栏代码共用 `code` 和等宽字体。正文和状态文案中的中英文使用清单的字体回退顺序，离线环境用可用的本机字体完成首屏。
- 正文文字列最大宽度为 `820px`。两侧留白各取编辑区超出文字列上限的宽度的一半，再限制在 `24px` 至 `56px`。正文在扣除留白后以可用宽度布局，达到上限时居中。长代码和宽表局部滚动。
- 侧栏内嵌时给编辑区预留 `640px`，含窄布局的左右留白。只有相应侧栏处于展开偏好、且工作区剩余宽度足够时才内嵌。闭合的侧栏不占宽度。两侧都想展开时优先为左侧文件树留位，剩余空间再分给右侧大纲。无法内嵌的侧栏可临时覆盖，覆盖状态不改用户展开偏好。
- 列表标记用 `list-marker` 并和首行文字对齐。表头用 `table-header-surface`、600 字重和 `table-header-divider`，网格用 `table-grid`。单元格选中或聚焦另用明确的轮廓及状态。

布局阈值由三个令牌相加得到。以下宽度指应用内容区，按可用宽度达到阈值时切入内嵌布局。

| 展开偏好 | 最小内嵌宽度 | 宽度不足时 |
| --- | --- | --- |
| 仅大纲 | `640 + 224 = 864px` | 大纲可临时覆盖 |
| 仅文件树 | `640 + 248 = 888px` | 文件树可临时覆盖 |
| 两侧均展开 | `640 + 248 + 224 = 1112px` | 达到 `888px` 先内嵌文件树，大纲可临时覆盖。低于 `888px` 时两侧都走覆盖入口 |

覆盖态同一时刻只显示一个侧栏。关闭、按 Esc 或切换到另一侧时按焦点进入路径归还焦点。在覆盖文件树中成功打开文件后收起覆盖层，并把焦点交给编辑器。窗口宽度恢复时重新使用两个独立的展开偏好。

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

生成步骤从 JSON 校验主题对称性、单位、引用目标和输出名称，按稳定顺序产出主题 CSS 与布局指标模块。应用构建和开发启动使用相同生成入口。运行时只载入生成后的变量与当前模式，组件直接用 CSS 或所在渲染器的适配入口。工作区只在面板状态变化时发布新的布局状态，普通缩放仍交给 CSS 布局。

可视表格和安全 HTML 表格复用 `tableGrid`、`tableHeaderDivider` 和 `tableHeaderSurface` 角色。代码高亮类在源码和可视模式映射至同一套语法色。Mermaid 适配器读取当前生效的 CSS 色值和正文字体，主题变更时重新生成静态图像。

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

首版清单保留画板的 35 对原始颜色。补充的 `border-control`（浅 `#88847c`、深 `#7a756c`）用于依靠轮廓辨认的控件和表头分隔。选中行文字映射到 `text-secondary`。原画板的 `720px` 含两侧各 `56px` 的留白，正文实际最多约 `608px`。实施时使用独立的 `820px` 文字列上限和自适应留白，并按侧栏实际占宽决定内嵌。原画板继续保留为交接来源。深色对话框阴影、焦点线几何和 `ui-label` 行高为工程补值，随首轮视觉核对。

- 对普通文字、代码、状态、链接及译文验证实际前景和背景，目标至少 `4.5:1`。依靠轮廓辨认的控件和可见焦点提示按相邻背景检查，目标至少 `3:1`。弱分隔线承担布局分组，状态同时使用文案、图标或其他可见线索表达。 [WCAG 文字对比](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [WCAG 非文字对比](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)
- 建立固定样例验证空工作区、左右两栏开合、窄窗口、浅色和深色、长表格和列表、源码语法色、Mermaid/HTML、译文状态、设置与保存提示。覆盖三种侧栏组合各自的临界宽度及相邻一个像素，核对焦点、局部滚动和恢复偏好。
- 在 macOS WebKit 与 Windows WebView2 核对实际字体回退和文本指标。验证设置中切换、系统主题变化、连续切换、重启、写入失败，以及主题切换恰逢组合输入和预览返回。截图或记录标明平台、窗口宽度和主题。
- 同一次令牌变更核对两个变体的键一致、引用完整、生成结果稳定、关键配色达标。变更公用角色的用途时检查现有调用点；重复使用的字面量先定位归属，再决定是否要提升为共享角色。

<a id="update-log"></a>
## 六. 更新记录

| 日期 | 变更摘要 | 关联模块 / 说明 |
| --- | --- | --- |
| 2026-12-09 | 同步编辑表格、代码着色与预览图表的令牌接入 | [令牌接入](#usage) |
| 2026-12-08 | 从首版画板提取令牌，定义主题运行机制、组件接入及视觉验收 | [令牌清单](tokens.json)与[阶段计划](../../06-tracking/20261208-phase-one-development-plan.md) |
