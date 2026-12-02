//
//  SafariWebExtensionHandler.swift
//  Shared (Extension)
//
//  Created by Eric Jacobsen on 11/25/26.
//

import SafariServices

// Required as the extension's NSExtensionPrincipalClass. The extension does all of its
// work in JavaScript and never calls browser.runtime.sendNativeMessage, so any request
// that does arrive is simply completed with no response.
class SafariWebExtensionHandler: NSObject, NSExtensionRequestHandling {

    func beginRequest(with context: NSExtensionContext) {
        context.completeRequest(returningItems: nil, completionHandler: nil)
    }

}
