//
//  ContentView.swift
//  Shared (App)
//
//  Created by Eric Jacobsen on 11/25/26.
//

import SwiftUI
import SafariServices

// The extension's bundle ID is always the app's bundle ID plus ".Extension",
// so derive it rather than hard-coding a second copy that can drift.
let extensionBundleIdentifier = (Bundle.main.bundleIdentifier ?? "com.whiskyvangoghgo.safari-sizer") + ".Extension"

private let privacyPolicyURL = URL(string: "https://gist.github.com/EricWVGG/0525242997e7c5a87e08aef9733590dd")

/// The container app's only window: tells the user whether the extension is on
/// and sends them to Safari Settings to change it.
struct ContentView: View {
    /// `nil` until the state has been read (or if it can't be read).
    @State private var isExtensionEnabled: Bool?
    @State private var openSettingsErrorMessage: String?

    var body: some View {
        VStack(spacing: 20) {
            Image(nsImage: NSApplication.shared.applicationIconImage)
                .resizable()
                .frame(width: 128, height: 128)
                .accessibilityHidden(true)

            Text("Tap the extension icon to resize your Safari\nwindow to the width of common devices.")
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)

            Text("An outline shows around the size class that is\nclosest (>=) to the current window viewport —\nyellow if larger, green if exactly the same size.")
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)

            Text(statusMessage)
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)

            Button("Quit and Open Safari Settings…") {
                Task { await openSafariSettings() }
            }

            if let privacyPolicyURL {
                Link("Privacy Policy", destination: privacyPolicyURL)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
        }
        .padding(40)
        .frame(width: 425)
        .task {
            // Read the state now, and again whenever the app comes back to the
            // front (e.g. after the user toggles the extension in Safari).
            await refreshExtensionState()
            for await _ in NotificationCenter.default.notifications(named: NSApplication.didBecomeActiveNotification) {
                await refreshExtensionState()
            }
        }
        .alert(
            "Couldn’t open Safari Settings",
            isPresented: Binding(
                get: { openSettingsErrorMessage != nil },
                set: { if !$0 { openSettingsErrorMessage = nil } }
            ),
            presenting: openSettingsErrorMessage
        ) { _ in
            Button("OK") {}
        } message: { errorMessage in
            Text("Open Safari, choose Safari > Settings, then turn on Sizer for Safari in the Extensions section.\n\n\(errorMessage)")
        }
    }

    private var statusMessage: LocalizedStringResource {
        switch isExtensionEnabled {
        case true?:
            "The Sizer for Safari extension is currently on.\nYou can turn it off in the Extensions section of Safari Settings."
        case false?:
            "The Sizer for Safari extension is currently off.\nYou can turn it on in the Extensions section of Safari Settings."
        case nil:
            "You can turn on the Sizer for Safari extension in\nthe Extensions section of Safari Settings."
        }
    }

    private func refreshExtensionState() async {
        // If the state can't be read, fall back to the "unknown state" message,
        // which already tells the user where to turn the extension on.
        do {
            let state = try await SFSafariExtensionManager.stateOfSafariExtension(withIdentifier: extensionBundleIdentifier)
            isExtensionEnabled = state.isEnabled
        } catch {
            isExtensionEnabled = nil
        }
    }

    private func openSafariSettings() async {
        do {
            try await SFSafariApplication.showPreferencesForExtension(withIdentifier: extensionBundleIdentifier)
            NSApplication.shared.terminate(nil)
        } catch {
            openSettingsErrorMessage = error.localizedDescription
        }
    }
}

#Preview {
    ContentView()
}
