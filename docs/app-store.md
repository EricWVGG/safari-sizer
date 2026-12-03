# Mac App Store readiness — Sizer for Safari

## Context
What's missing before Sizer for Safari can be published to the Mac App Store. Audit of the project (targets, build settings, assets, manifest, container app) found the gaps below. Updated after the rename (Safari Sizer → Sizer for Safari) and the new Icon Composer app icon.

## Done
- **App icon** — the empty `AppIcon.appiconset` was replaced by an Icon Composer icon, `Shared (App)/AppIcon.icon` (arrow + sides + dial layers, light/dark gradient fills, macOS only). It's included in the `safari-sizer (macOS)` target, and `ASSETCATALOG_COMPILER_APPICON_NAME = AppIcon` picks it up.
- **App name** — user-facing name is now "Sizer for Safari" everywhere: `INFOPLIST_KEY_CFBundleDisplayName` (app: "Sizer for Safari", extension: "Sizer for Safari Extension"), `macOS (App)/InfoPlist.xcstrings` (`CFBundleName` / `CFBundleDisplayName`), the window title and status text in the SwiftUI container app (`SizerApp.swift`, `ContentView.swift`), `options.html` title, and `extension_name` in `_locales/en/messages.json`. `PRODUCT_NAME` is still `safari-sizer` (only affects the `.app`/`.appex` filenames, not what users see).
- **`LSApplicationCategoryType`** — set to `public.app-category.developer-tools`.
- **Container app rewritten in SwiftUI** — the template's storyboard + `WKWebView` + HTML page (`AppDelegate.swift`, `Main.storyboard`, `ViewController.swift`, `Main.html`, `Script.js`, `Style.css`, `Icon.png`) was replaced by `macOS (App)/SizerApp.swift` (a single fixed-size `Window`) and `Shared (App)/ContentView.swift`. It shows the app icon, whether the extension is on (re-checked whenever the app comes to the front), the "Quit and Open Safari Settings…" button (with an alert if Settings can't be opened), and the privacy policy link. WebKit is no longer linked. `SafariWebExtensionHandler.swift` no longer echoes; it just completes the request.
- **`INFOPLIST_KEY_ITSAppUsesNonExemptEncryption = NO`** — set on the app target.
- **`INFOPLIST_KEY_NSHumanReadableCopyright`** — set on both targets ("Copyright © 2026 Eric Jacobsen. All rights reserved.").
- **Bundle ID** — now `com.whiskyvangoghgo.safari-sizer` (extension: `com.whiskyvangoghgo.safari-sizer.Extension`). `ContentView.swift` derives `extensionBundleIdentifier` from `Bundle.main.bundleIdentifier`, so the two can't get out of sync.
- **`PrivacyInfo.xcprivacy`** — added to the app target, declaring no tracking, no collected data, and no required-reason APIs.
- **Placeholder artwork** — the template's lightning-bolt PNGs were replaced with renders of the new `AppIcon.icon`: `Shared (Extension)/Resources/images/icon-48/96/128/256/512.png` (extension icons in Safari Settings, matching the sizes listed in `manifest.json`; the unused `icon-64.png` was deleted). `toolbar-icon.svg` is the toolbar arrow, not the app icon, so it's unchanged. The empty template `LargeIcon.imageset` was deleted from `Assets.xcassets`.

  To regenerate the icon PNGs after editing the icon: Icon Composer → File → Export at each size, or build the app and render its icon with `NSWorkspace.shared.icon(forFile:)` at each pixel size (the built `AppIcon.icns` only goes up to 256px; the larger Liquid Glass renders live in `Assets.car`). Xcode's `ictool` doesn't have an export option.
- **Network entitlement removed** — `ENABLE_OUTGOING_NETWORK_CONNECTIONS` is gone from the app target now that there's no `WKWebView` (a sandboxed web view can't launch its helper processes without `com.apple.security.network.client` and shows a blank window — don't reintroduce a web view without it). The privacy policy `Link` opens in the default browser, which needs no entitlement. The app's only entitlements are the sandbox and user-selected read-only files.

## Outside Xcode (App Store Connect)
- Paid Apple Developer Program membership, App ID (`com.whiskyvangoghgo.safari-sizer`, plus the `.Extension` ID) + app record in App Store Connect named "Sizer for Safari"
- Privacy policy URL and Support URL: both https://gist.github.com/EricWVGG/0525242997e7c5a87e08aef9733590dd — the gist has a Contact section (sizer@wvgg.co) above the privacy policy. Text mirrored in `docs/privacy.md`; keep the two in sync. Also linked from the container app window and the extension's Settings page.
- Screenshots (Mac, e.g. 2880×1800), description, keywords, age rating
- App Privacy questionnaire → "Data Not Collected" (matches `PrivacyInfo.xcprivacy`)
- Archive with Release config, Distribute → App Store Connect

## Verification
Passed on 2026-12-02 (version 2026.12.5):
- [x] Product → Archive, then Validate App in Organizer — passed with no errors.
- [x] The new icon looks right in light and dark mode.
- [x] The menu bar reads "Sizer for Safari".
- [x] In Safari → Settings → Extensions, "Sizer for Safari" is listed with the new icon and toggles on/off.
- [x] In the app window, the status message matches the extension's state and updates after toggling it in Safari and switching back; "Quit and Open Safari Settings…" opens Safari's Extensions settings and quits the app; "Privacy Policy" opens the gist in the default browser.
