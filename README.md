# Sizer for Safari

A Safari extension for macOS that resizes the current window to a preset **viewport** size, for checking responsive layouts at known device sizes and CSS breakpoints.

Click the toolbar button, pick a preset, and the window is resized so the page's `window.innerWidth` (and, optionally, `window.innerHeight`) lands on it exactly, accounting for the toolbar, sidebar, scrollbars, and page zoom.

## Features

- **Three preset lists**, chosen from a dropdown in the popup:
  - **Popular devices** (default): iPhone, iPhone Duo, iPad Mini, and MacBook sizes.
  - **Tailwind**: 360, 414, 640 (sm), 768 (md), 1024 (lg), 1280 (xl), 1536 (2xl).
  - **Bootstrap**: 360, 414, 576 (sm), 768 (md), 992 (lg), 1200 (xl), 1400 (2xl).
- **Width only, or width and height.** In "Width only" mode (the default) the window's height is left alone; in "Width and height" mode, presets that have a height set both.
- **Shows where you are.** The popup outlines the preset that matches the current width in green. If none matches, a "this window" row shows the current size between its neighbours, and the closest narrower (min-width) or wider (max-width) preset is outlined in yellow, per the "Measure by" setting.
- **Editable presets.** Add, edit, or remove presets (width, optional height, optional description) in the popup or on the options page. Edits apply to the active list; "Reset to defaults" restores only that list.
- **Private.** Settings are stored locally on your Mac and aren't synced. The extension makes no network requests. See the [privacy policy](https://gist.github.com/EricWVGG/0525242997e7c5a87e08aef9733590dd).

## Requirements

macOS 26 or later, Safari, and Xcode to build.

## Building and installing

1. Open `safari-sizer.xcodeproj` in Xcode.
2. Select the **safari-sizer (macOS)** scheme and **My Mac**.
3. If you're not on the project's development team, choose your own team under *Signing & Capabilities* for both targets.
4. Build and run (⌘R), then click **Quit and Open Safari Settings…** in the app.
5. In Safari → Settings → Extensions, turn on **Sizer for Safari** and allow its permissions.
   - For unsigned or locally-signed builds, first enable Safari → Settings → Advanced → *Show features for web developers*, then Settings → Developer → *Allow unsigned extensions*.
6. Click the arrow icon in the toolbar (add it via View → Customize Toolbar if it's hidden) and pick a preset.

## How it works

The project is a Manifest V3 Safari Web Extension wrapped in a small SwiftUI container app, which only exists to ship and explain the extension. All the real work is plain JavaScript in `Shared (Extension)/Resources/`, with no build step or dependencies:

| File | Role |
| --- | --- |
| `background.js` | Measures the page's viewport and resizes the window, correcting over a few passes until it lands on the exact size. |
| `widths.js` | Preset lists, settings, storage, and validation. |
| `popup.*` | The toolbar popup. |
| `editor.js` | The preset editor and toggles shared by the popup and the options page. |
| `options.*` | The full-page settings editor. |

Safari's `windows.update` sets the window's *outer* size, so the extension measures the difference between the outer window and the page's viewport and adjusts for it. Pages that can't be scripted (such as the Start Page) are resized approximately.

Note that in the "popular devices" list, a bit of vertical space is trimmed off for the macOS menu and default dock height. (IMO, as a designer/developer, you should not be concerned with screen height in the first place; websites scroll.)

See [`AGENTS.md`](AGENTS.md) for detailed notes on the architecture, conventions, versioning, and testing.
