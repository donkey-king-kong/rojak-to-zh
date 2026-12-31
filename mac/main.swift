// Menu bar app for macOS: drops the live site down from a menu bar icon.
// All translating happens on the site; this is only a window onto it (ADR-0013).
import AppKit
import Carbon.HIToolbox
import ServiceManagement
import WebKit

let siteURL = URL(string: "https://rojak-to-zh.vercel.app/")!
let popoverSize = NSSize(width: 440, height: 680)
/// How often an idle page is reloaded while closed, to pick up new versions and the balance.
let refreshEvery: TimeInterval = 10 * 60

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate {
    private let statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
    private let popover = NSPopover()
    private var webView: WKWebView!
    private var hotKey: EventHotKeyRef?
    private var loaded = false

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.mainMenu = editMenu()

        // The default data store is persistent, so the password, words and
        // recent translations are kept between launches.
        webView = WKWebView(frame: NSRect(origin: .zero, size: popoverSize))
        webView.navigationDelegate = self
        webView.uiDelegate = self
        load()

        let controller = NSViewController()
        controller.view = webView
        popover.contentViewController = controller
        popover.contentSize = popoverSize
        popover.behavior = .transient

        if let button = statusItem.button {
            button.image = markImage()
            button.toolTip = "rojak-to-zh"
            button.setAccessibilityLabel("rojak-to-zh")
            button.target = self
            button.action = #selector(clicked)
            button.sendAction(on: [.leftMouseUp, .rightMouseUp])
        }
        registerHotKey()
        Timer.scheduledTimer(withTimeInterval: refreshEvery, repeats: true) { _ in
            MainActor.assumeIsolated { self.refreshIfIdle() }
        }

        // Show where it lives the first time; later launches (login) stay quiet.
        if !UserDefaults.standard.bool(forKey: "launchedBefore") {
            UserDefaults.standard.set(true, forKey: "launchedBefore")
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { self.show() }
        }
    }

    /// Opening the app again (Spotlight, Finder) drops it down.
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows: Bool) -> Bool {
        show()
        return false
    }

    // MARK: Popover

    @objc private func clicked() {
        let event = NSApp.currentEvent
        if event?.type == .rightMouseUp || event?.modifierFlags.contains(.control) == true {
            showMenu()
        } else {
            toggle()
        }
    }

    func toggle() {
        if popover.isShown { popover.performClose(nil) } else { show() }
    }

    private func show() {
        guard let button = statusItem.button, !popover.isShown else { return }
        if !loaded && !webView.isLoading { load() } // It failed before; try again.
        NSApp.activate(ignoringOtherApps: true)
        popover.show(relativeTo: button.bounds, of: button, preferredEdge: .minY)
        // A menu bar popover opens above the input method's suggestion list and
        // hides it. This level is below that list but still above other apps.
        popover.contentViewController?.view.window?.level = .floating
        popover.contentViewController?.view.window?.makeKey()
        focusSource()
    }

    private func focusSource() {
        webView.window?.makeFirstResponder(webView)
        webView.evaluateJavaScript("(document.querySelector('#source') ?? document.querySelector('#password'))?.focus()")
    }

    // MARK: Page

    @objc private func load() {
        webView.load(URLRequest(url: siteURL))
    }

    /// Only while closed, and never over typed text or a result.
    private func refreshIfIdle() {
        guard !popover.isShown else { return }
        let idle = "![...document.querySelectorAll('textarea, input:not([type=radio])')].some((e) => e.value) && !document.querySelector('.result')"
        webView.evaluateJavaScript(idle) { idle, _ in
            if idle as? Bool == true && !self.popover.isShown { self.load() }
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard webView.url?.host == siteURL.host else { return }
        loaded = true
        if popover.isShown { focusSource() }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        // A newer load replaced this one; that is not a failure.
        guard (error as NSError).code != NSURLErrorCancelled else { return }
        loaded = false
        webView.loadHTMLString("""
            <meta name="color-scheme" content="light dark">
            <body style="font:15px -apple-system;display:grid;place-content:center;gap:12px;height:90vh;text-align:center">
            <div>Can't reach rojak-to-zh. Check your connection.</div>
            <a href="\(siteURL.absoluteString)">Try again</a></body>
            """, baseURL: nil)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        load()
    }

    /// Only the site itself opens here; any other link goes to the browser.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url, url.scheme == "https" || url.scheme == "http" else { return .allow }
        if url.host == siteURL.host { return .allow }
        if action.targetFrame?.isMainFrame != false { NSWorkspace.shared.open(url) }
        return .cancel
    }

    // MARK: Right-click menu

    private func showMenu() {
        guard let button = statusItem.button else { return }
        popover.performClose(nil)
        let menu = NSMenu()
        let open = menu.addItem(withTitle: "Open rojak-to-zh", action: #selector(openFromMenu), keyEquivalent: hotKey == nil ? "" : "z")
        open.keyEquivalentModifierMask = [.control, .option]
        menu.addItem(withTitle: "Open in Browser", action: #selector(openInBrowser), keyEquivalent: "")
        menu.addItem(withTitle: "Reload", action: #selector(load), keyEquivalent: "")
        menu.addItem(.separator())
        let login = menu.addItem(withTitle: "Open at Login", action: #selector(toggleLogin), keyEquivalent: "")
        login.state = SMAppService.mainApp.status == .enabled ? .on : .off
        menu.addItem(.separator())
        menu.addItem(withTitle: "Quit", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "")
        for item in menu.items where item.action != #selector(NSApplication.terminate(_:)) { item.target = self }
        menu.popUp(positioning: nil, at: NSPoint(x: 0, y: button.bounds.height + 4), in: button)
    }

    @objc private func openFromMenu() { show() }
    @objc private func openInBrowser() { NSWorkspace.shared.open(siteURL) }

    @objc private func toggleLogin() {
        let service = SMAppService.mainApp
        do {
            if service.status == .enabled { try service.unregister() } else { try service.register() }
        } catch {
            NSApp.activate(ignoringOtherApps: true)
            NSAlert(error: error).runModal()
        }
    }

    // MARK: Control-Option-Z, from any app

    private func registerHotKey() {
        var pressed = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
        InstallEventHandler(GetApplicationEventTarget(), { _, _, _ in
            MainActor.assumeIsolated { (NSApp.delegate as? AppDelegate)?.toggle() }
            return noErr
        }, 1, &pressed, nil, nil)
        let id = EventHotKeyID(signature: 0x524A_5A48, id: 1) // "RJZH"
        // If another app owns the shortcut this stays nil, and the icon still works.
        RegisterEventHotKey(UInt32(kVK_ANSI_Z), UInt32(controlKey | optionKey), id, GetApplicationEventTarget(), 0, &hotKey)
    }

    // MARK: Drawing and menus

    /// 中 from the site's mark. A template image, so it follows the menu bar's colour.
    private func markImage() -> NSImage {
        let image = NSImage(size: NSSize(width: 18, height: 18), flipped: true) { _ in
            let path = NSBezierPath(roundedRect: NSRect(x: 3, y: 5.25, width: 12, height: 6.5), xRadius: 1, yRadius: 1)
            path.move(to: NSPoint(x: 9, y: 2))
            path.line(to: NSPoint(x: 9, y: 16))
            path.lineWidth = 1.6
            path.lineCapStyle = .round
            NSColor.black.setStroke()
            path.stroke()
            return true
        }
        image.isTemplate = true
        return image
    }

    /// Never visible, but without it Cmd+C, Cmd+V and Cmd+A do nothing.
    private func editMenu() -> NSMenu {
        let edit = NSMenu(title: "Edit")
        edit.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
        edit.addItem(withTitle: "Redo", action: Selector(("redo:")), keyEquivalent: "Z")
        edit.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        let item = NSMenuItem()
        item.submenu = edit
        let main = NSMenu()
        main.addItem(NSMenuItem()) // The application menu slot.
        main.addItem(item)
        return main
    }
}

MainActor.assumeIsolated {
    let app = NSApplication.shared
    let delegate = AppDelegate()
    app.delegate = delegate
    app.setActivationPolicy(.accessory) // Menu bar only: no Dock icon.
    withExtendedLifetime(delegate) { app.run() } // The application holds it weakly.
}
