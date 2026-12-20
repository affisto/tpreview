# MD Visual Editor

A visual Markdown editor with offline Mermaid previews. Open an ordinary `.md` or `.markdown` file, edit its rendered content, and save back to the same file.

This early release is a separate TypeScript/Milkdown application in the tpreview repository; it does not require or launch the Rust CLI. The CLI remains available for terminal reading.

## Watch it in action

A 44-second walkthrough recorded in VS Code: edit text, format a paragraph, update tasks and table cells, change a Mermaid diagram, save, and switch to Markdown source. Korean captions are included; the video has no audio.

<video controls preload="none" width="960" poster="https://raw.githubusercontent.com/affisto/tpreview/b0e2915/docs/media/md-visual-editor/01-overview.png" src="https://github.com/affisto/tpreview/releases/download/extension-v0.1.1/md-visual-editor-walkthrough.mp4">
  <a href="https://github.com/affisto/tpreview/releases/download/extension-v0.1.1/md-visual-editor-walkthrough.mp4">Watch or download the walkthrough</a>
</video>

[Watch / download the MP4](https://github.com/affisto/tpreview/releases/download/extension-v0.1.1/md-visual-editor-walkthrough.mp4) · [한국어 사용 가이드](https://github.com/affisto/tpreview/blob/main/docs/vscode-usage.ko.md)

## Screenshots

### Edit Markdown visually

Work directly with headings, formatted text, task lists and tables in the same document.

![Visual Markdown editing with a heading, paragraph, tasks, table and Mermaid diagram](https://raw.githubusercontent.com/affisto/tpreview/b0e2915/docs/media/md-visual-editor/01-overview.png)

### Update tasks and tables

Click a checkbox to complete a task, or edit a table cell without writing Markdown syntax.

![A checked task and an updated status cell in a Markdown table](https://raw.githubusercontent.com/affisto/tpreview/b0e2915/docs/media/md-visual-editor/04-tasks-and-table.png)

### Edit Mermaid and see the result

Choose **Edit diagram** to change the source alongside its rendered preview. Rendering works offline.

![Mermaid source and the resulting Draft, Review, Publish and Feedback diagram](https://raw.githubusercontent.com/affisto/tpreview/b0e2915/docs/media/md-visual-editor/05-mermaid-code.png)

### Keep your Markdown source

Choose **Source** to return to the normal VS Code text editor. Save writes back to the original `.md` file.

![The Markdown source after editing text, checking a task, changing a table and updating Mermaid](https://raw.githubusercontent.com/affisto/tpreview/b0e2915/docs/media/md-visual-editor/07-markdown-source.png)

## Install on another computer

Download [MD Visual Editor 0.1.4](https://github.com/affisto/tpreview/releases/download/extension-v0.1.4/tpreview-markdown-0.1.4.vsix), then choose **Extensions → … → Install from VSIX…** in VS Code. Select the downloaded file. VS Code 1.96 or later is required; Node.js and Rust are not needed to install or use the package.

Or, from the folder containing the download:

```sh
code --install-extension tpreview-markdown-0.1.4.vsix
```

See the [release page](https://github.com/affisto/tpreview/releases/tag/extension-v0.1.4) for the checksum and release notes. For manual installations, install a newer VSIX to update the extension.

## Build locally

Requires Node.js 22 for development and VS Code 1.96 or later to run.

```sh
cd extensions/vscode
npm ci
npm run package
code --install-extension ../../dist/tpreview-markdown-0.1.4.vsix
```

The build writes the VSIX and its SHA-256 checksum to the repository's `dist` directory.

Open a Markdown file and run **MD Visual Editor: Open Visual Markdown Editor** from the Command Palette. You can also right-click the editor tab → **Reopen Editor With… → MD Visual Editor**. The extension is optional by default; **Configure default editor** can make it your Markdown default.

## Editing

- Edit headings, paragraphs, bold/italic/strikethrough text, links, lists, quotes, code, task checkboxes and GFM table cells directly.
- Use the formatting bar, or standard Markdown typing shortcuts. **Table** inserts a 3×3 table; Tab moves between cells. **Task** inserts a task item.
- **Diagram** inserts a Mermaid block. **Edit diagram** reveals its source; the preview updates as you type. Invalid syntax retains the last valid preview and displays an error.
- Each Mermaid preview has **− / +**, a percentage button that restores **100%**, and **Fit** for fitting its width to the pane. ⌘/Ctrl-wheel also zooms. Drag or scroll to move around a large diagram; when the preview has focus, use **+ / − / 0**. Zooming never changes the Markdown file.
- **Source** opens the same file in VS Code's text editor. Run the MD Visual Editor command to return to visual editing.
- **Save**, ⌘/Ctrl S, and VS Code's normal file saving write the Markdown document. The status bar says when changes have reached the document, not when they have been saved to disk.
- Undo/redo use the VS Code document history, including the toolbar and ⌘/Ctrl Z / Shift Z. Ctrl Y also requests redo.
- Click a link to open an HTTP/HTTPS URL in your browser or a relative/absolute Markdown path in the visual editor. Local `file:///` URLs also work; other text files open in VS Code’s text editor. `#heading` fragments jump within the current or linked document. ⌘/Ctrl-click also works; Alt-click places the caret for link-text editing.
- Edit YAML frontmatter directly above the body in the bundled YAML editor, with syntax highlighting, line numbers, two-space Tab indentation and inline diagnostics. **Save** and **Undo/Redo** work for both metadata and body edits. Comments, delimiters, BOM, line endings and unrelated body text are preserved. **Add YAML frontmatter** creates a metadata block for a document without one.
- The YAML editor contains the fields only; opening/closing delimiters are managed automatically. Syntax errors are shown while you type and can be saved as text; delimiter lines stay in a recoverable draft until corrected. TOML remains readable, with **Open metadata source** available for editing.

### Find and replace (source builds)

Use **Find** or **⌘ F / Ctrl F**. Select text first to use it as the query. **Enter** and **Shift Enter** move between matches and wrap at either end. Turn on **Aa** to match case. **Esc** returns to the current match in the editor.

**⌥ ⌘ F / Ctrl H** opens the same panel for replacement. Use **Replace** or press Enter in the replacement field to change one match. **Replace All** changes all matches in one undoable edit. Leave the replacement empty to delete matches.

Search matches literal text within a block, including headings, table cells, link labels and visible code. Choose **Edit diagram** to include a Mermaid block. Use **Source** to search metadata, link destinations and Markdown syntax.

## Source preservation and conflicts

Opening or selecting content never rewrites the file. Unchanged top-level blocks retain their original Markdown spelling. Edited blocks use the editor's Markdown serializer, so editing one list or table can normalize that entire block. CRLF and the existing final-newline convention are preserved. This is not a byte-preserving editor for changed blocks.

Unclosed frontmatter, raw HTML, reference links/images, footnotes, code fence metadata, and documents that fail a semantic round-trip check open in a source-only fallback. The original text is shown inertly and stays unchanged. Files over 1 MB also use this fallback.

The underlying VS Code `TextDocument` is authoritative. Each visual edit is version checked and sent as a minimal text replacement. Clean external changes update the view. If another editor changes a file while a visual edit is pending, the extension stops editing and preserves the local draft. Copy it before choosing **Use file version**. Pending drafts are also stored in the webview state for recovery when VS Code restores that view.

## Local operation

All scripts, the YAML editor/parser, editor dependencies and Mermaid rendering are bundled. No CDN, server, Rust binary, or API key is needed at runtime. Document HTML is never executed, Mermaid uses strict security mode, and diagrams are limited to 50,000 characters. Local images inside the document's directory are supported. External images are shown as placeholders rather than fetched automatically. Remote links open only on an explicit click. VS Code Remote can run the extension on its extension host; vscode.dev/browser-only hosting is not included in this version.

## Development and verification

Open this directory in VS Code and press F5 to launch an isolated Extension Development Host. Or run:

```sh
npm run check
npm test
npm run build
npx playwright install chromium
npm run test:ui
npm run test:host
npm run package
```

`test:ui` uses the production webview bundle and CSP with a document bridge harness. It covers text/task/table editing, save/source actions, Mermaid rendering and errors, external edits, conflicts, undo/redo, synthetic Korean composition events, and narrow editor panes. Real OS IME candidate-window behavior still requires a manual check.

`test:host` launches an isolated VS Code profile, drives the actual extension with Playwright over a temporary local debugging port, and verifies the file on disk. It checks opening without writes, YAML editing and byte preservation, metadata save/undo/redo, Mermaid zoom without document changes, relative/absolute links and cross-document anchors, editing, tasks, external file updates, and source switching. On macOS it uses an installed VS Code; otherwise it downloads the stable test build. Set `VSCODE_EXECUTABLE` to choose another build. Linux CI needs `xvfb-run -a npm run test:host`. The test closes its process and removes its temporary profile. A screenshot is written to `../../dist/vscode-editor-preview.png`.

Manual follow-ups: real Korean IME composition, accessibility with a screen reader, very large documents, and remote extension hosts.

## Capture the usage guide

With FFmpeg available, run `npm run build && npm run capture`. This opens an isolated VS Code profile with `demo/launch-notes.md` and records only that editor window through the Chrome DevTools screencast API. It creates seven PNG screenshots, an MP4 with Korean captions, a separate SRT subtitle file, the edited example, and capture metadata in `../../dist/md-visual-editor-media/`. The recording is silent. The capture script currently uses the macOS Apple SD Gothic Neo font for Korean captions; another OS needs that font or a suitable local Korean font substitution.

## Structure

- `src/extension.ts`: custom text editor, VS Code document edits, links and resource scope.
- `src/webview/main.ts`: Milkdown editor and interaction wiring.
- `src/webview/sync.ts`: serialized edits, version handling and draft conflicts.
- `src/webview/markdown.ts`: semantic checks and unchanged-block preservation.
- `src/webview/views.ts`: Mermaid, task and image node views.
- `src/webview/diagram-zoom.ts`: per-diagram zoom, fit, keyboard/wheel controls and dragging.
- `src/webview/find.ts`: search shortcuts, match highlighting and replacement transactions.
- `src/webview/frontmatter.ts`: bundled CodeMirror YAML editor and diagnostics.

MIT. Bundled dependency license notices are included alongside the distribution assets.
