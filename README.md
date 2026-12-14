# TextDrop

A lightweight, local-first Manifest V3 Chrome extension for canned replies—styled with Material Design 3, with no login, no cloud tracking, and zero external dependencies.

## Features

- **Slash Commands**: Type `/keyword` in any `<input>`, `<textarea>`, or `contenteditable` field to open a floating autocomplete menu (`ArrowUp`/`ArrowDown`, `Enter`/`Tab`, `Esc`).
- **Quick-Search Palette**: Press `Alt+Shift+D` anywhere to open a centered search modal and insert any reply. (May not work when there isn't a valid text field - functionality will be updated in the future)
- **Direct Hotkeys**: Optional `Alt+1` through `Alt+9` shortcuts to paste your top 9 pinned/ordered replies.
- **Toolbar Popup**: Click the TextDrop icon for instant search, category filter chips, and one-click paste (with automatic clipboard fallback and snackbar confirmation when no field is focused).
- **Placeholders**: Supports `{{cursor}}` (cursor placement after insert) and `{{date}}` (current localized date).
- **Full-Page Options & Backup**: Manage replies (create, edit, delete, reorder, pin), toggle each trigger independently, restrict by allowed domains, and export/import `.json` backups (Merge or Overwrite).

## Architecture

- **Zero External Dependencies**: Pure vanilla HTML, CSS, and JavaScript so corporate Content Security Policies (CSP) never block execution.
- **Shadow DOM Isolation**: On-page slash menu and quick-search modal render inside an open Shadow DOM (`attachShadow({ mode: 'open' })`) so host website styles cannot break the UI.
- **Local-First Storage**: All replies and settings live in `chrome.storage.local` with Light & Dark Material Design 3 theme tokens (`prefers-color-scheme`).

## Chrome Web Store

- **Chrome Web Store**: [TextDrop: Canned Replies & Snippets](https://chromewebstore.google.com/detail/fbjkddnclfdmoljlaboikfhpaoblhega)

## Local Development & Testing

1. Clone or download this repository from [github.com/vinzlez/textdrop](https://github.com/vinzlez/textdrop).
2. Open `chrome://extensions` in Chrome and enable **Developer mode**.
3. Click **Load unpacked** and select the `textdrop` project folder.
4. Click the **TextDrop** toolbar icon or open **Extension options** to customize your replies and triggers.

## Issues & Feedback

- Report bugs or share feedback at [github.com/vinzlez/textdrop/issues](https://github.com/vinzlez/textdrop/issues).

## Privacy & License

- Privacy Policy: See [PRIVACY.md](PRIVACY.md).
- License: **All Rights Reserved** — Copyright (c) 2026 `vinzlez`. See [LICENSE](LICENSE).
