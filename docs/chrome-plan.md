# Add Chrome support to the Safari Sizer extension

## Context
The user asked whether the extension can also run in Chrome. It can. The extension is plain MV3 WebExtension JS (`Shared (Extension)/Resources/`). `SafariWebExtensionHandler.swift` only echoes messages back, and no JS calls `sendNativeMessage`, so nothing depends on the native app. The resize logic in `background.js` measures the browser's own chrome size each time it runs rather than hard-coding it, so it should work in Chrome as it is. The work is mostly about compatibility, plus a separate Chrome package.

## What blocks Chrome today
| Issue | Where | Fix |
|---|---|---|
| Uses the `browser.*` namespace; Chrome exposes `chrome.*` | background.js, popup.js, widths.js | Add a one-line shim `globalThis.browser ??= chrome;` in a small `compat.js`. Import or load it first in background.js, popup.html, and options.html. |
| `background.scripts` isn't allowed in Chrome MV3; Chrome requires `service_worker` | manifest.json | Use a Chrome manifest variant with `"background": { "service_worker": "background.js", "type": "module" }` |
| Chrome can't use SVG toolbar icons | manifest `action.default_icon` | Add `toolbar-16/32.png` and use them in the Chrome manifest |
| `onMessage` listener returns a Promise. Older Chrome versions ignore this and need `sendResponse` + `return true` | background.js:195 | Switch to `sendResponse` + `return true`. This works in Safari and Chrome. |
| `lastError` and the resize queue live only in memory | background.js | Same problem as Safari's non-persistent background page. Optionally move `lastError` to `storage.session`. |

These already work in Chrome: `storage.session`, `scripting.executeScript`, `windows.get/update`, `action.setBadgeText/setTitle`, `i18n`, `options_ui.open_in_tab`. background.js doesn't use the DOM, so it can run as a service worker.

## Approach
1. Add `Resources/compat.js` with the namespace shim. Load it in background.js (as an `import "./compat.js"`), popup.html, and options.html before the other scripts. widths.js and editor.js are modules used by those pages.
2. Change the `runtime.onMessage` handler in background.js to use `sendResponse` / `return true`.
3. Add a `chrome/manifest.json` override. Add a small `scripts/build-chrome.sh` that copies `Resources/` to `dist/chrome/`, swaps in the Chrome manifest, and zips the result for the Chrome Web Store. The Safari/Xcode build stays the same.
4. Add PNG toolbar icons for Chrome.

## Verification
- Safari: build and run with the Xcode `BuildProject` tool. Check that resizing still works (width only and width + height) and that the error badge still shows.
- Chrome: run the build script, open `chrome://extensions`, turn on Developer Mode, and use "Load unpacked" on `dist/chrome`. Test presets on a normal page, on a page that can't be scripted (e.g. `chrome://newtab`, which uses the cached delta), at page zoom, and in full screen.
- Check the service worker console in chrome://extensions for errors after it has been idle and restarted.
