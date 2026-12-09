import AppKit
import Carbon
import CoreGraphics
import WebKit

enum TestFailure: Error {
    case assertion(String)
}

@MainActor
final class PinyinCheck: NSObject, WKNavigationDelegate {
    private static let inputSourceID = "com.apple.inputmethod.SCIM.ITABC"
    private let originalInputSource = TISCopyCurrentKeyboardInputSource().takeRetainedValue()
    private let window = NSWindow(
        contentRect: NSRect(x: 0, y: 0, width: 1180, height: 760),
        styleMask: [.titled, .closable],
        backing: .buffered,
        defer: false
    )
    private let view: WKWebView

    override init() {
        let config = WKWebViewConfiguration()
        config.userContentController.addUserScript(WKUserScript(
            source: """
            window.ime = { marked: false, updates: 0, delivered: 0, committed: '' };
            for (const name of ['compositionstart', 'compositionupdate', 'compositionend']) {
              document.addEventListener(name, event => {
                if (!event.isTrusted || !event.target.closest?.('.ProseMirror')) return;
                ime.marked = name !== 'compositionend';
                if (name === 'compositionupdate') ime.updates++;
                if (name === 'compositionend') {
                  ime.committed = event.data;
                  ime.endedAt = performance.now();
                }
              }, true);
            }
            window.sampleEditor = () => document.querySelector('.ProseMirror');
            window.probeText = () => document.querySelector('.workspace__translation-probe')?.innerText;
            window.button = label => Array.from(document.querySelectorAll('button'))
              .find(item => !item.disabled && item.textContent.trim() === label);

            // 只观察样机固定延迟的回复时刻，不修改回调或输入事件。
            const schedule = window.setTimeout;
            window.setTimeout = function(callback, delay, ...args) {
              if (delay === 1500 && typeof callback === 'function' && document.querySelector('.workspace__filename')) {
                return schedule.call(window, (...values) => {
                  ime.delivered = performance.now();
                  ime.markedAtDelivery = ime.marked;
                  callback(...values);
                }, delay, ...args);
              }
              return schedule.call(window, callback, delay, ...args);
            };
            """, injectionTime: .atDocumentStart, forMainFrameOnly: true
        ))
        view = WKWebView(frame: CGRect(x: 0, y: 0, width: 1180, height: 760), configuration: config)
        super.init()
    }

    func start(url: URL) {
        window.title = "灯下 Markdown 拼音回归"
        window.contentView = view
        window.center()
        NSApp.activate()
        window.makeKeyAndOrderFront(nil)
        view.navigationDelegate = self
        view.load(URLRequest(url: url))
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        Task {
            let status: Int32
            do {
                try await verify()
                status = EXIT_SUCCESS
            } catch {
                print("FAIL \(error)")
                print((try? await js("JSON.stringify({ime, initialText, text: testParagraph?.textContent, isConnected: testParagraph?.isConnected, active: document.activeElement?.getAttribute('class'), firstParagraph: sampleEditor()?.querySelector('p')?.textContent, content: sampleEditor()?.innerText.slice(0, 120), caret: caretOffset(), insertAt})")) ?? "没有输入法事件记录")
                status = EXIT_FAILURE
            }
            window.orderOut(nil)
            NSApp.deactivate()
            try? await Task.sleep(for: .milliseconds(150))
            let restoration = TISSelectInputSource(originalInputSource)
            try? await Task.sleep(for: .milliseconds(150))
            if restoration != noErr {
                print("无法恢复原输入源 \(restoration)")
                exit(EXIT_FAILURE)
            }
            exit(status)
        }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        print("无法加载测试样例 \(error.localizedDescription)")
        exit(EXIT_FAILURE)
    }

    @discardableResult
    private func js(_ script: String) async throws -> Any? {
        try await view.evaluateJavaScript(script)
    }

    private func expect(_ expression: String) async throws {
        guard try await js(expression) as? Bool == true else {
            throw TestFailure.assertion(expression)
        }
    }

    private func waitFor(_ expression: String) async throws {
        for _ in 0..<35 {
            if try await js(expression) as? Bool == true { return }
            try await Task.sleep(for: .milliseconds(40))
        }
        throw TestFailure.assertion(expression)
    }

    private func press(_ code: Int, flags: CGEventFlags = []) async throws {
        // 按键只派发给本测试进程。WebKit 通过 AppKit 调用真实的系统输入法。
        for down in [true, false] {
            guard let event = CGEvent(
                keyboardEventSource: CGEventSource(stateID: .privateState),
                virtualKey: CGKeyCode(code),
                keyDown: down
            ) else { throw TestFailure.assertion("创建本应用的键盘事件") }
            event.flags = flags
            guard let native = NSEvent(cgEvent: event) else {
                throw TestFailure.assertion("转换本应用的键盘事件")
            }
            NSApp.sendEvent(native)
        }
        try await Task.sleep(for: .milliseconds(50))
    }

    private func typeZhongwen() async throws {
        for code in [kVK_ANSI_Z, kVK_ANSI_H, kVK_ANSI_O, kVK_ANSI_N, kVK_ANSI_G, kVK_ANSI_W, kVK_ANSI_E, kVK_ANSI_N] {
            try await press(code)
        }
        try await waitFor("ime.marked && ime.updates > 0")
    }

    private func startProbe() async throws {
        try await js("ime.delivered = 0; button('延迟译文测试').click()")
    }

    private func openSample() async throws {
        try await waitFor("!!button('打开样例')")
        try await js("button('打开样例').click()")
        try await waitFor("!!button('查看源码') && !!sampleEditor()?.classList.contains('ProseMirror-focused')")
        try await js("""
            window.testParagraph = sampleEditor().querySelector('p');
            window.initialText = testParagraph.textContent;
            window.insertAt = initialText.indexOf('Edit');
            sampleEditor().focus();
            const range = document.createRange();
            range.setStart(testParagraph.firstChild, insertAt);
            range.collapse(true);
            getSelection().removeAllRanges();
            getSelection().addRange(range);
            window.caretOffset = () => {
              const range = document.createRange();
              range.selectNodeContents(testParagraph);
              range.setEnd(getSelection().anchorNode, getSelection().anchorOffset);
              return range.toString().length;
            };
            void 0;
            """)
        try await expect("insertAt > 0 && caretOffset() === insertAt")
    }

    private func verify() async throws {
        try await openSample()
        let matchingSources = TISCreateInputSourceList(
            [kTISPropertyInputSourceID as String: Self.inputSourceID] as CFDictionary,
            false
        ).takeRetainedValue() as NSArray
        guard let input = matchingSources.firstObject else {
            throw TestFailure.assertion("系统已启用苹果简体拼音")
        }
        let inputSource = input as! TISInputSource
        guard TISSelectInputSource(inputSource) == noErr else {
            throw TestFailure.assertion("选择苹果简体拼音")
        }
        try await Task.sleep(for: .milliseconds(300))
        guard window.isKeyWindow, NSTextInputContext.current?.selectedKeyboardInputSource == Self.inputSourceID else {
            throw TestFailure.assertion("当前测试窗口使用苹果简体拼音")
        }

        try await startProbe()
        try await typeZhongwen()
        try await waitFor("ime.delivered > 0")
        try await expect("ime.marked && ime.markedAtDelivery && probeText() === '等待模拟译文'")
        try await expect("!document.querySelector('.workspace__filename').textContent.includes('未保存')")
        try await press(kVK_Space)
        let committed = "testParagraph.textContent === initialText.slice(0, insertAt) + '中文' + initialText.slice(insertAt)"
        try await waitFor("\(committed) && ime.committed === '中文'")
        try await expect("ime.endedAt >= ime.delivered && ime.endedAt - ime.delivered < 250")
        try await expect("getSelection().isCollapsed && caretOffset() === insertAt + 2 && document.activeElement === sampleEditor()")
        try await waitFor("probeText() === undefined")
        try await press(kVK_ANSI_Z, flags: .maskCommand)
        try await waitFor("testParagraph.textContent === initialText")
        try await expect("getSelection().isCollapsed && caretOffset() === insertAt")
        try await press(kVK_ANSI_Z, flags: [.maskCommand, .maskShift])
        try await waitFor(committed)
        try await expect("getSelection().isCollapsed && caretOffset() === insertAt + 2")
        print("PASS 苹果简体拼音选中「中文」\(try await js("ime.endedAt - ime.delivered") ?? "") 毫秒前返回译文。光标正确，一次撤销和重做通过。")

        try await startProbe()
        try await typeZhongwen()
        let originalTheme = try await js("document.documentElement.dataset.theme") as? String
        let targetTheme = originalTheme == "dark" ? "light" : "dark"
        window.appearance = NSAppearance(named: targetTheme == "dark" ? .darkAqua : .aqua)
        try await waitFor("matchMedia('(prefers-color-scheme: dark)').matches === \(targetTheme == "dark")")
        try await waitFor("ime.delivered > 0")
        try await expect("ime.marked && ime.markedAtDelivery && probeText() === '等待模拟译文'")
        try await expect("document.documentElement.dataset.theme === '\(originalTheme ?? "")'")
        try await press(kVK_Escape)
        try await waitFor("!ime.marked && \(committed) && probeText()?.startsWith('模拟译文 ·')")
        try await waitFor("document.documentElement.dataset.theme === '\(targetTheme)'")
        try await expect("getSelection().isCollapsed && caretOffset() === insertAt + 2")
        try await press(kVK_ANSI_Z, flags: .maskCommand)
        try await waitFor("testParagraph.textContent === initialText")
        print("PASS 取消选词保留已有正文，译文和主题在组合结束后更新。一次撤销仍撤销上一笔正文。")
    }
}

@main
struct Main {
    @MainActor
    static func main() {
        guard CommandLine.arguments.count == 2,
              let url = URL(string: CommandLine.arguments[1]),
              url.scheme == "http",
              ["127.0.0.1", "localhost"].contains(url.host ?? "") else {
            print("用法：pinyin http://127.0.0.1:<port>/")
            exit(EXIT_FAILURE)
        }
        let app = NSApplication.shared
        app.setActivationPolicy(.regular)
        let check = PinyinCheck()
        check.start(url: url)
        app.run()
    }
}
