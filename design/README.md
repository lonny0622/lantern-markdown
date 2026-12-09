# Lantern Markdown — Phase 1 — entire project

This project’s pages, files, and uploads as this browser tab had them at export.
Anything left out is listed below.

The application follows **v2 · Apple-inspired**. Start with [Apple-Workspace](Apple-Workspace.dc.html), [Apple-WorkspaceDark](Apple-WorkspaceDark.dc.html), [Apple-WorkspaceNarrow](Apple-WorkspaceNarrow.dc.html), and [Apple-Tokens](Apple-Tokens.dc.html). The v1 boards are the previous design. Use the [document reading artboard](Apple-DocumentReading.dc.html) for the current document typography, table controls, source view and mode selection. The file tree uses one toggle, and an expanded folder uses the open-folder outline. Both inner sidebar edges are resizable in the app. Implementation details and accessibility adjustments live in the [design system](../docs/02-design/20261208-design-system/README.md).

## Contents

### v1 · Notion-based

- `Main.dc.html` — First launch · empty workspace
- `Tokens.dc.html` — Design tokens · light and dark
- `Components.dc.html` — Components · light and dark
- `MermaidReference.dc.html` — Reference · Mermaid diagram types
- `CodeReference.dc.html` — Reference · code blocks by language
- `Workspace.dc.html` — Workspace · both sidebars
- `WorkspaceLeftHidden.dc.html` — Workspace · file tree hidden
- `WorkspaceRightHidden.dc.html` — Workspace · outline hidden
- `WorkspaceNarrow.dc.html` — Workspace · narrow window (720 px)
- `WorkspaceDark.dc.html` — Workspace · dark appearance (Windows)
- `Browse.dc.html` — Browse · try folders, tabs and outline (Play)
- `NoHeadings.dc.html` — Browse · already-open tab, no headings, unavailable folder
- `EditTable.dc.html` — Edit · table cell with table toolbar
- `EditLink.dc.html` — Edit · link popover
- `CodeMermaid.dc.html` — Code block, Mermaid diagram and safe HTML (Play to toggle source)
- `SourceMode.dc.html` — Source · same location as the table
- `SourceOnly.dc.html` — Source · document must open in source mode
- `Saved.dc.html` — Save · edit saved (tab dot cleared)
- `ReformatOnSave.dc.html` — Save · rewriting unchanged Markdown needs a decision
- `CloseUnsaved.dc.html` — Close · unsaved tab (save, don’t save, cancel)
- `ExternalChange.dc.html` — External change · edits preserved
- `DiskReview.dc.html` — External change · compare with disk
- `SaveError.dc.html` — Save failed · file unavailable (warning tab)
- `Restoring.dc.html` — Relaunch · loading
- `Restored.dc.html` — Relaunch · restored tabs and recovered draft
- `BilingualConsent.dc.html` — Bilingual · confirm what is sent
- `BilingualProgress.dc.html` — Bilingual · translating, with progress
- `BilingualFailed.dc.html` — Bilingual · partial failure and retry
- `BilingualDone.dc.html` — Bilingual · reading, turn off
- `PrefsTranslation.dc.html` — Settings · translation connected
- `PrefsFailed.dc.html` — Settings · connection failed
- `PrefsKeyReplace.dc.html` — Settings · replace stored key
- `PrefsKeyRemove.dc.html` — Settings · remove stored key
- `PrefsAppearance.dc.html` — Settings · appearance
- `AppIcon.dc.html` — App icon · directions, sizes, in context

### v2 · Apple-inspired

- `Apple-Main.dc.html` — First launch · empty workspace
- `Apple-Tokens.dc.html` — Design tokens · light and dark
- `Apple-Components.dc.html` — Components · light and dark
- `Apple-MermaidReference.dc.html` — Reference · Mermaid diagram types
- `Apple-CodeReference.dc.html` — Reference · code blocks by language
- `Apple-Workspace.dc.html` — Workspace · both sidebars
- `Apple-WorkspaceLeftHidden.dc.html` — Workspace · file tree hidden
- `Apple-WorkspaceRightHidden.dc.html` — Workspace · outline hidden
- `Apple-WorkspaceNarrow.dc.html` — Workspace · narrow window (720 px)
- `Apple-WorkspaceDark.dc.html` — Workspace · dark appearance
- `Apple-Browse.dc.html` — Browse · try folders, tabs and outline (Play)
- `Apple-NoHeadings.dc.html` — Browse · already-open tab, no headings, unavailable folder
- `Apple-EditTable.dc.html` — Edit · table cell with table toolbar
- `Apple-EditLink.dc.html` — Edit · link popover
- `Apple-CodeMermaid.dc.html` — Code block, Mermaid diagram and safe HTML (Play to toggle source)
- `Apple-SourceMode.dc.html` — Source · same location as the table
- `Apple-SourceOnly.dc.html` — Source · document must open in source mode
- `Apple-Saved.dc.html` — Save · edit saved (tab dot cleared)
- `Apple-ReformatOnSave.dc.html` — Save · rewriting unchanged Markdown needs a decision
- `Apple-CloseUnsaved.dc.html` — Close · unsaved tab (save, don’t save, cancel)
- `Apple-ExternalChange.dc.html` — External change · edits preserved
- `Apple-DiskReview.dc.html` — External change · compare with disk
- `Apple-SaveError.dc.html` — Save failed · file unavailable (warning tab)
- `Apple-Restoring.dc.html` — Relaunch · loading
- `Apple-Restored.dc.html` — Relaunch · restored tabs and recovered draft
- `Apple-BilingualConsent.dc.html` — Bilingual · confirm what is sent
- `Apple-BilingualProgress.dc.html` — Bilingual · translating, with progress
- `Apple-BilingualFailed.dc.html` — Bilingual · partial failure and retry
- `Apple-BilingualDone.dc.html` — Bilingual · reading, turn off
- `Apple-PrefsTranslation.dc.html` — Settings · translation connected
- `Apple-PrefsFailed.dc.html` — Settings · connection failed
- `Apple-PrefsKeyReplace.dc.html` — Settings · replace stored key
- `Apple-PrefsKeyRemove.dc.html` — Settings · remove stored key
- `Apple-PrefsAppearance.dc.html` — Settings · appearance

- `Apple-DocumentReading.dc.html` — Updated reading area · formatted and source views, table tools and both themes

### Other files

- `canvas.json` — the canvas: its pages, where each artboard sits, its notes and shapes
- `_runtime/` — what runs the pages in a browser; not part of the design

## Viewing

To view a page, start a local web server in this folder (for example `python3 -I -m http.server`), then open an artboard’s `.dc.html` file through it. Opening the file directly may not work, because some browsers block its scripts.

## Left out of this export

The export never includes hidden files (files whose names start with a dot) or
files the editor keeps for its own use.
