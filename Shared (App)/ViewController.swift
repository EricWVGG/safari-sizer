//
//  ViewController.swift
//  Shared (App)
//
//  Created by Eric Jacobsen on 11/25/26.
//

import Cocoa
import SafariServices
import WebKit

// The extension's bundle ID is always the app's bundle ID plus ".Extension",
// so derive it rather than hard-coding a second copy that can drift.
let extensionBundleIdentifier = (Bundle.main.bundleIdentifier ?? "com.whiskyvangoghgo.safari-sizer") + ".Extension"

class ViewController: NSViewController, WKNavigationDelegate, WKScriptMessageHandler {

    @IBOutlet var webView: WKWebView!

    override func viewDidLoad() {
        super.viewDidLoad()

        self.webView.navigationDelegate = self

        self.webView.configuration.userContentController.add(self, name: "controller")

        guard let pageURL = Bundle.main.url(forResource: "Main", withExtension: "html"),
              let resourceURL = Bundle.main.resourceURL else {
            return
        }
        self.webView.loadFileURL(pageURL, allowingReadAccessTo: resourceURL)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        webView.evaluateJavaScript("show('mac')")

        SFSafariExtensionManager.getStateOfSafariExtension(withIdentifier: extensionBundleIdentifier) { (state, error) in
            // If the state can't be read, leave the page on its "unknown state" message,
            // which already tells the user where to turn the extension on.
            guard let state = state, error == nil else {
                return
            }

            DispatchQueue.main.async {
                webView.evaluateJavaScript("show('mac', \(state.isEnabled))")
            }
        }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? String, body == "open-preferences" else {
            return
        }

        SFSafariApplication.showPreferencesForExtension(withIdentifier: extensionBundleIdentifier) { error in
            DispatchQueue.main.async {
                if let error {
                    self.showOpenSettingsError(error)
                } else {
                    NSApp.terminate(self)
                }
            }
        }
    }

    private func showOpenSettingsError(_ error: Error) {
        let alert = NSAlert()
        alert.messageText = "Couldn’t open Safari Settings"
        alert.informativeText = "Open Safari, choose Safari > Settings, then turn on Sizer for Safari in the Extensions section.\n\n\(error.localizedDescription)"
        alert.alertStyle = .warning
        alert.addButton(withTitle: "OK")
        if let window = view.window {
            alert.beginSheetModal(for: window)
        } else {
            alert.runModal()
        }
    }

}
