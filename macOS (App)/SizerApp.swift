//
//  SizerApp.swift
//  macOS (App)
//
//  Created by Eric Jacobsen on 11/25/26.
//

import SwiftUI

@main
struct SizerApp: App {
    var body: some Scene {
        // A single `Window` (not a `WindowGroup`), so the app quits when it's closed.
        Window("Sizer for Safari", id: "main") {
            ContentView()
        }
        .windowResizability(.contentSize)
        .restorationBehavior(.disabled)
    }
}
