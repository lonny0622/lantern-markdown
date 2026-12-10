# Lantern — Phase 1 design

This project’s pages, files, and uploads as this browser tab had them at export.
Anything left out is listed below.

## Contents

- `AppIcon.dc.html`
- `app-icon/` — [Lantern app icon sources and exports](app-icon/README.md)
- `BilingualConsent.dc.html`
- `BilingualDone.dc.html`
- `BilingualFailed.dc.html`
- `BilingualProgress.dc.html`
- `Browse.dc.html`
- `CloseUnsaved.dc.html`
- `CodeMermaid.dc.html`
- `CodeReference.dc.html`
- `Components.dc.html`
- `DiskReview.dc.html`
- `EditLink.dc.html`
- `EditTable.dc.html`
- `ExternalChange.dc.html`
- `Main.dc.html`
- `MermaidReference.dc.html`
- `NoHeadings.dc.html`
- `PrefsAbout.dc.html`
- `PrefsAppearance.dc.html`
- `PrefsFailed.dc.html`
- `PrefsKeyRemove.dc.html`
- `PrefsKeyReplace.dc.html`
- `PrefsTranslation.dc.html`
- `ReformatOnSave.dc.html`
- `Restored.dc.html`
- `Restoring.dc.html`
- `SaveError.dc.html`
- `Saved.dc.html`
- `SourceMode.dc.html`
- `SourceOnly.dc.html`
- `Tokens.dc.html`
- `Workspace.dc.html`
- `WorkspaceDark.dc.html`
- `WorkspaceLeftHidden.dc.html`
- `WorkspaceNarrow.dc.html`
- `WorkspaceRightHidden.dc.html`
- `canvas.json` — the canvas: its pages, where each artboard sits, its notes and shapes
- `_runtime/` — what runs the pages in a browser; not part of the design

## Viewing

To view a page, start a local web server in this folder (for example `python3 -I -m http.server`), then open an artboard’s `.dc.html` file through it. Opening the file directly may not work, because some browsers block its scripts.

## Left out of this export

The export never includes hidden files (files whose names start with a dot) or
files the editor keeps for its own use.
