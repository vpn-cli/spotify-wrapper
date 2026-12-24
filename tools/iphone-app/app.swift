// Shows a page as an installed web app does: full screen, without Safari's bars. Only for pictures in Apple's simulator.
// simctl launch <phone> fm.punkrose.pictures <address> [button to press, as a CSS selector]...
import UIKit
import WebKit

final class Page: UIViewController {
  private var web: WKWebView!
  private var colour: NSKeyValueObservation?
  override var preferredStatusBarStyle: UIStatusBarStyle { .darkContent }

  override func viewDidLoad() {
    super.viewDidLoad()
    let words = Array(CommandLine.arguments.dropFirst())
    guard let first = words.first, let address = URL(string: first),
          let file = Bundle.main.url(forResource: "page", withExtension: "js"), let script = try? String(contentsOf: file, encoding: .utf8),
          let list = try? JSONEncoder().encode(Array(words.dropFirst())), let steps = String(data: list, encoding: .utf8) else { fatalError("No address, or no page.js") }

    let setup = WKWebViewConfiguration()
    setup.allowsInlineMediaPlayback = true
    setup.userContentController.addUserScript(WKUserScript(source: script.replacingOccurrences(of: "__STEPS__", with: steps), injectionTime: .atDocumentStart, forMainFrameOnly: true))
    web = WKWebView(frame: .zero, configuration: setup)
    web.scrollView.contentInsetAdjustmentBehavior = .never
    web.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(web)
    // The status bar stands above the page, on the page's own colour. The wallpaper of the widget page goes under it.
    let isWallpaper = first.contains("only")
    NSLayoutConstraint.activate([
      web.topAnchor.constraint(equalTo: isWallpaper ? view.topAnchor : view.safeAreaLayoutGuide.topAnchor),
      web.bottomAnchor.constraint(equalTo: view.bottomAnchor),
      web.leadingAnchor.constraint(equalTo: view.leadingAnchor),
      web.trailingAnchor.constraint(equalTo: view.trailingAnchor),
    ])
    colour = web.observe(\.underPageBackgroundColor, options: [.initial, .new]) { [weak self] web, _ in self?.view.backgroundColor = web.underPageBackgroundColor }
    web.load(URLRequest(url: address))
  }
}

@main
final class App: UIResponder, UIApplicationDelegate {
  var window: UIWindow?
  func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
    window = UIWindow(frame: UIScreen.main.bounds)
    window?.rootViewController = Page()
    window?.makeKeyAndVisible()
    return true
  }
}
