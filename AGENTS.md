# Sizer for Safari

A macOS-only Safari Web Extension (Manifest V3) that resizes the current Safari window to a preset **viewport** width (and, optionally, height). Click the toolbar button, pick a preset, and the window is resized so the page's `window.innerWidth` matches it. In "Width only" mode (the default) the height is left alone; in "Width and height" mode, presets that also carry a height resize the viewport's `window.innerHeight` too. Useful for checking responsive layouts at known device sizes.

The Xcode project started as the stock Safari Web Extension template, trimmed to macOS: a small SwiftUI container app (`safari-sizer (macOS)`) that only exists to ship and explain the extension, and the extension itself (`safari-sizer Extension (macOS)`). All the real work happens in the extension's JavaScript.

## Features

- **Toolbar popup** with a button for each preset, showing its width (and height, in "Width and height" mode, when the preset has one) and description. The matching preset is highlighted, updating live if the window is resized while the popup is open — the outline is always width-based, regardless of mode. If no preset matches, a non-clickable "this window" row (outlined green, showing the current width, or width × height in "Width and height" mode) is inserted between the closest narrower and closest wider presets, and one neighbour is outlined yellow per the "Measure by" setting.
- **Preset lists**: "Popular devices" (the default), "Tailwind", and "Bootstrap". A dropdown on the left of the popup header (and above the editor on the options page, kept in sync) picks the active list; the popup shows and the editor edits only that list.
- **Measure by: min-width / max-width** radios in the editor (under the preset list, in both the popup and the options page). With min-width (the default) the yellow outline goes on the closest narrower preset; with max-width, on the closest wider one. "Reset to defaults" does not change it.
- **Width only / Width and height toggle**, shown in the popup (under the header) and on the options page, always in sync. Defaults to "Width only". In "Width and height" mode, clicking a preset without a height still only adjusts the width.
- **The popup closes as soon as a preset is clicked**; the resize finishes in the background script.
- **Editable presets**: width (required) + optional height + optional description. Adding, editing, and removing apply to the active list only; "Reset to defaults" restores only the active list to its factory presets. Edit them in the popup (Edit toggle) or on the full-page options page (Safari Settings → Extensions → Sizer for Safari → Settings, or the popup's "Settings…" link). Both stay in sync live. The height column is hidden while in "Width only" mode, but any heights already entered are kept.
- **Defaults**: the factory lists are `PRESET_LISTS` in `widths.js`. Popular devices: 390 iPhone 17e, 669 iPhone Duo (portrait), 744 iPad Mini, 951 iPhone Duo (wide), 1200 Macbook Air, 1440 Macbook Pro 14", 1600 Macbook Pro 16" (each with a height). Tailwind and Bootstrap use their breakpoints, with heights derived from the width (xs/sm ×2.22, md ×1.33, lg/xl/2xl ×0.5625, rounded; "modern smartphones" 414 × 920):

  | Breakpoint | Tailwind | Bootstrap |
  | --- | --- | --- |
  | xs: low-end smartphones | 360 × 799 | 360 × 799 |
  | modern smartphones | 414 × 920 | 414 × 920 |
  | sm: phablets | 640 × 1421 | 576 × 1279 |
  | md: tablets (portrait) | 768 × 1021 | 768 × 1021 |
  | lg: tablets (landscape) / small laptops | 1024 × 576 | 992 × 558 |
  | xl: desktops / standard laptops | 1280 × 720 | 1200 × 675 |
  | 2xl: large desktops | 1536 × 864 | 1400 × 788 |

- Presets (one storage key per list: `widths` for Popular devices, so pre-lists edits carry over, and `widths:<id>` for the others), the active list (`list`), the mode, and the Measure by setting are stored per device in `browser.storage.local` (deliberately **not** synced between devices).

## Layout

| Path | Purpose |
| --- | --- |
| `Shared (Extension)/Resources/manifest.json` | MV3 manifest. Permissions: `storage`, `activeTab`, `scripting`. Declares the popup, background module, and `options_ui`. |
| `Shared (Extension)/Resources/background.js` | Measures the page and resizes the window; serializes requests; reports failures. |
| `Shared (Extension)/Resources/widths.js` | Preset model: `PRESET_LISTS`, `DEFAULT_LIST`, `getPresets`, `setPresets`, `resetPresets` (all default to the active list, or take a list id), `sanitize`, `onPresetsChanged` (fires with the active list's presets and id on edits or list switches); active list: `getList`, `setList`, `onListChanged`; width/height mode: `MODES`, `getMode`, `setMode`, `onModeChanged`; Measure by: `MEASURES`, `getMeasure`, `setMeasure`, `onMeasureChanged`. |
| `Shared (Extension)/Resources/editor.js` | `mountEditor(container)`: the shared preset editor used by the popup and the options page. `mountModeToggle(container)`: the shared "Width only" / "Width and height" toggle. `mountListPicker(container)`: the shared preset list dropdown. |
| `Shared (Extension)/Resources/popup.html/js/css` | Toolbar popup. `popup.css` also styles the editor and the options page. |
| `Shared (Extension)/Resources/options.html/js` | Full-page settings editor. |
| `Shared (Extension)/Resources/images/toolbar-icon.svg` | Toolbar icon (double-headed horizontal arrow). |
| `Shared (Extension)/SafariWebExtensionHandler.swift` | Template native-messaging handler (unused). |
| `macOS (App)/SizerApp.swift` | SwiftUI `@main` app: a single fixed-size window (the app quits when it closes). |
| `Shared (App)/ContentView.swift` | The container app's window: app icon, whether the extension is on, "Quit and Open Safari Settings…", and the privacy policy link. |
| `Shared (App)/AppIcon.icon` | App icon (Icon Composer). The extension's `images/icon-*.png` are renders of it. |
| `safari-sizer.xcodeproj/project.xcproj` | Project file (JSON-like format, not `project.pbxproj`). |
| `safari-sizer.xcodeproj/xcshareddata/xcschemes/safari-sizer (macOS).xcscheme` | Shared scheme. Its Run pre-action calls `scripts/safari-reset.sh` on the just-built app (log: `$TMPDIR/safari-sizer-reset.log`). |
| `scripts/safari-reset.sh` | Unregisters every other copy of the app from LaunchServices/PluginKit so Safari lists only one Sizer for Safari. Run by hand with `debug`, `release`, or an `.app` path. |

## How resizing works

`windows.update(id, {width, height})` sets the **outer** window size, but presets are **viewport** sizes (`window.innerWidth`/`innerHeight`, which include the scrollbars and match CSS media queries). So `background.js`:

1. Receives `{type: "resize", width, height, tabId, windowId}` from the popup, queues it, and acknowledges immediately so the popup can close without losing the message. `height` is `null` when only the width should change (width-only mode, or a preset without a height).
2. Refuses to resize full-screen windows.
3. Injects a script (`scripting.executeScript`) to read `innerWidth`/`innerHeight`, and requests each active axis as `target + (outer − inner)` for that axis.
4. Polls until every active axis has re-laid out (up to ~600 ms), then corrects. Each axis's correction is scaled independently by the ratio learned from the previous pass, so it still lands under page zoom. At most 3 passes; ±1px counts as a match per axis. It stops correcting an axis early if Safari clamped the window on it (screen edge or minimum width/height).
5. If the page can't be scripted (Start Page, other extensions' pages, denied sites), it uses the last known chrome size for that window per axis (cached in `storage.session`, or memory if unavailable), or `0`, and doesn't correct.
6. On failure, sets a "!" badge on the toolbar button with the error as its tooltip. The next popup open shows the error and clears the badge.

Messages handled by the background: `resize`, `measure` (returns `{width, height}` of the viewport, or `null`), `takeLastError`.

## Conventions and gotchas

- **Target membership is explicit.** The `Shared (Extension)` folder uses an `inclusions` list for `safari-sizer Extension (macOS)` in `project.xcproj`. New resource files are **not** bundled automatically; add them to that list. `Shared (App)` works the same way for `safari-sizer (macOS)` (`macOS (App)` includes everything). Xcode may need the project file touched (or reopened) before it picks up edits.
- Plain JavaScript ES modules, no build step or dependencies. Use the `browser.*` namespace.
- Presets are validated by `sanitize()` in `widths.js`: integer widths 200–10000 (required), deduped by width (first wins), sorted; an optional integer height 200–10000 (invalid/empty → `null`); descriptions trimmed and capped at 40 characters. Bare numbers are accepted for backward compatibility (no height, no label).
- The width/height mode (`"width"` or `"both"`) is validated by `getMode()`/`setMode()` in `widths.js`, defaulting to `"width"` for anything else.
- The editor commits a row when focus leaves the row (or on Enter; Escape reverts), never per keystroke, and avoids re-rendering while an input has focus.
- The popup must not find its tab with `tabs.query({ currentWindow: true })`: Safari returns the *focused* window, even when the popup was opened from another (unfocused) window's toolbar. Instead, `background.js` gives every tab its own popup URL (`popup.html?tab=<id>`, via `action.setPopup`), and `findTab()` in `popup.js` reads it, falling back to `currentWindow` only for untagged tabs.
- macOS only; there are no iOS/iPadOS targets.

## Versioning

The version is CalVer, `YYYY.M.N`: the year, the month (no leading zero), and the commit's number within that month, starting at 1. For example, `2026.3.1` is the first commit in March 2026, `2026.3.2` the second.

**Bump the version in every commit**, as part of the commit itself:

1. Take the current version from `MARKETING_VERSION` in `project.xcproj`. If its year and month match today's date (local time), the new version is `YYYY.M.(N+1)`; otherwise it's `YYYY.M.1` for the current year and month.
2. Set it in all five places, which must always match:
   - `MARKETING_VERSION` and `CURRENT_PROJECT_VERSION` for **both** targets in `safari-sizer.xcodeproj/project.xcproj` (App Store Connect rejects an extension whose version differs from its app).
   - `"version"` in `Shared (Extension)/Resources/manifest.json`.
3. Include the bump in the same commit as the change.

Versions must only ever increase: App Store Connect won't accept a build whose version is lower than, or the same as, one already uploaded. Gaps between released versions are fine. If you need to re-upload without code changes (e.g. a rejected upload), make a commit anyway so the version moves on.

## Testing

There are no automated tests. Build with Xcode (or the `BuildProject` tool), then check manually in Safari:

- Each preset lands on the exact `innerWidth` (check in Web Inspector), with and without a sidebar, with and without a vertical scrollbar, and with the page zoomed.
- In "Width and height" mode, a preset with a height also lands on the exact `innerHeight`; a preset without one only changes the width. The toolbar button outline always follows width, regardless of mode.
- Full screen shows "Exit full screen to resize"; a preset wider/taller than the screen reports the actual size; the Start Page still resizes (approximately).
- Edits (including heights), the active list, and the mode persist across Safari relaunches and sync live between the popup and options page. Edits stay in their own list; Reset restores only the active list and leaves Measure by alone. Switching to "Width only" and back doesn't lose entered heights.
- Not yet verified in Safari: that `windows.update` resizes the window, that full screen is reported as `state === "fullscreen"`, and that `executeScript` with `activeTab` still works after the popup has closed. If the last one fails, every resize is treated as approximate.

## App Store releases

See `docs/app-store.md` for the full checklist. Before preparing a new build for App Store Connect:

- **TODO before the first release: explain the yellow and green outlines somewhere users will see them.** In the popup (`highlight()` in `popup.js`, colors `--match` / `--near` in `popup.css`), a **green** outline marks the preset matching the current viewport width (±1px), or, if none matches, the inserted "this window" row; a **yellow** outline then marks the closest preset *narrower* (Measure by: min-width) or *wider* (max-width) than the current width. Both are width-only, even in "Width and height" mode. Nothing in the UI explains this yet. Decide where the explanation goes (e.g. the popup, the options page, the App Store description, or the gist), then remove this item.

- **Check the gist for changes.** The privacy policy and support page lives at https://gist.github.com/EricWVGG/0525242997e7c5a87e08aef9733590dd (it's both the Privacy Policy URL and the Support URL, and the app and options page link to it). `docs/privacy.md` is a copy of it, but the gist is edited directly on GitHub, so the two can drift. Compare them, and update `docs/privacy.md` to match the gist (not the other way round — the gist is the live version):

  ```sh
  curl -sf https://api.github.com/gists/0525242997e7c5a87e08aef9733590dd \
    | python3 -c 'import json,sys; print(list(json.load(sys.stdin)["files"].values())[0]["content"])' \
    | /usr/bin/diff - docs/privacy.md
  ```

  If the release changes what the app or extension does with data (new permissions, storage, network access), the policy text needs updating too — on the gist, by its owner — and the App Privacy answers in App Store Connect and `PrivacyInfo.xcprivacy` must still match it.

## Installation

Requirements: macOS 26 or later, Xcode, Safari.

1. Open `safari-sizer.xcodeproj` in Xcode.
2. Select the **safari-sizer (macOS)** scheme and **My Mac** as the destination.
3. If you're not on the project's development team, choose your own team under *Signing & Capabilities* for both targets.
4. Build and run (⌘R). The container app opens; click **Quit and Open Safari Settings…**.
5. In Safari → Settings → Extensions, turn on **Sizer for Safari**.
   - If it doesn't appear (e.g. an unsigned or locally-signed build), enable Safari → Settings → Advanced → *Show features for web developers*, then Settings → Developer → *Allow unsigned extensions*, and check again. This setting resets when Safari quits.
6. Allow the extension's permissions when Safari asks (it needs access to the current page to measure its viewport).
7. Click the arrow icon in the Safari toolbar (add it via View → Customize Toolbar if it's hidden) and pick a width.

To keep the extension installed between Xcode runs, copy the built `Sizer for Safari.app` to `/Applications` and launch it once. The built app is at `~/Library/Developer/Xcode/DerivedData/safari-sizer-<hash>/Build/Products/Debug/Sizer for Safari.app` (`Release/` for release builds); in Xcode, Product → Show Build Folder in Finder opens it, then go to `Products/Debug`. The next Run from Xcode unregisters that copy (it isn't deleted); launch it again to bring it back.
