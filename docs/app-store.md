# Mac App Store readiness — Sizer for Safari

## Context
What's missing before Sizer for Safari can be published to the Mac App Store. Audit of the project (targets, build settings, assets, manifest, container app) found the gaps below.

## Hard blockers (upload/validation will fail)
1. **App icon is empty** — `Shared (App)/Assets.xcassets/AppIcon.appiconset/Contents.json` has 10 slots and no image files. App Store validation requires a full macOS icon set (incl. 512@2x / 1024px). Fix: add icon PNGs (or an Icon Composer `.icon`).
2. **No `LSApplicationCategoryType`** — `INFOPLIST_KEY_LSApplicationCategoryType` is empty on `safari-sizer (macOS)`. Mac App Store uploads are rejected without it. Fix: set to `public.app-category.developer-tools`.

## Likely App Review rejections
3. **Placeholder artwork** — `Shared (App)/Resources/Icon.png` and `Shared (Extension)/Resources/images/icon-*.png` are the Xcode template's lightning-bolt icon. Replace with real artwork (same design as #1). `LargeIcon.imageset` is also empty/unused.
4. **Template leftovers in container app** — `Shared (App)/ViewController.swift`: `message.body as! String` force cast, "Insert code to inform the user…" stubs with no error handling. `SafariWebExtensionHandler.swift` is the unused echo template. Not blockers alone, but clean up.

## Recommended (not strictly blocking)
5. Set `INFOPLIST_KEY_ITSAppUsesNonExemptEncryption = NO` (avoids export-compliance prompt each upload).
6. Remove `ENABLE_OUTGOING_NETWORK_CONNECTIONS = YES` from the app target — unused entitlement (app only loads a local HTML file).
7. Set `INFOPLIST_KEY_NSHumanReadableCopyright`.
8. Consider bundle ID `com.whiskyvangoghgo.safari-sizer` (current `wvgg.safari-sizer` works but must be registered; can't change after first release). Must update `extensionBundleIdentifier` in `ViewController.swift` to match.
9. `PrivacyInfo.xcprivacy` — not required today (no required-reason native APIs; storage is `browser.storage.local`), but cheap to add declaring no data collection.

## Outside Xcode (App Store Connect)
- Paid Apple Developer Program membership, App ID + app record in App Store Connect
- Privacy policy URL (required for all apps), support URL
- Screenshots (Mac, e.g. 2880×1800), description, keywords, age rating
- App Privacy questionnaire → "Data Not Collected"
- Archive with Release config, Distribute → App Store Connect

## Verification
- Product → Archive, then Validate App in Organizer — must pass with no errors.
- Run app, confirm icon shows in Dock/Finder and extension toggles in Safari Settings.
