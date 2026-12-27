// Runs punkrose-widget.js as the app Scriptable does: in Apple's JavaScriptCore, with Apple's drawing, files and network.
// host.js gives the script Scriptable's names. This file does the work behind them. Only for Apple's simulator.
import JavaScriptCore
import UIKit

struct Tone: Codable { let hex: String, alpha: Double }
struct Tones: Codable { let light: Tone, dark: Tone }
struct Shade: Codable { let colours: [Tones], places: [Double] }
struct Press: Codable { let title: String?, id: String }
struct Node: Codable {
  let kind: String, kids: [Node], isVertical: Bool, align: String, side: String?
  let spacing: Double, padding: [Double]?, width: Double?, height: Double?, length: Double?
  let corner: Double, colour: Tones?, gradient: Shade?, picture: Int?, edge: Double, edgeColour: Tones?, url: String?, action: Press?
  let text: String?, time: Double?, textSize: Double?, weight: String?, ink: Tones?, lines: Int?, smallest: Double
  let image: Int?, symbol: String?, symbolSize: Double?
  var words: [String] { (text.map { [$0] } ?? []) + kids.flatMap(\.words) }
}
struct Sheet: Codable { let tree: Node, refreshAt: Double?, hasSoftBackground: Bool, isClear: Bool }
struct Menu: Codable { let title: String, message: String, names: [String], cancel: String? }

/** What the script made. */
struct Drawn {
  var sheet: Sheet?, pictures: [Int: UIImage] = [:], fault: String?
  var seconds = 0.0, megabytes = 0.0
}

final class Host {
  private struct Step: Codable { let name: String, numbers: [Double], colour: Tone?, path: [Part]?, image: Int? }
  private struct Part: Codable { let name: String, numbers: [Double] }
  private struct Plan: Codable { let width: Double, height: Double, isOpaque: Bool, isSharp: Bool, steps: [Step] }
  private struct Call: Codable { let url: String, method: String, headers: [String: String], body: String?, seconds: Double, kind: String }
  private struct Start: Codable { let family: String?, parameter: String?, screen: [Double], action: String? }

  private let queue = DispatchQueue(label: "script")
  private let network = URLSession(configuration: .ephemeral)
  private let screen: CGSize, scale: CGFloat, family: String?, action: String?
  private let asks: ((Menu, @escaping (Int) -> Void) -> Void)?, shows: ((String, Drawn) -> Void)?
  private var context: JSContext!
  private var pictures: [Int: UIImage] = [:]
  private var timers: [Int: DispatchWorkItem] = [:]
  private var made = Drawn(), lastNumber = 0, onEnd: ((Drawn) -> Void)?
  private let begin = Date()

  private init(family: String?, action: String?, screen: CGSize, scale: CGFloat, asks: ((Menu, @escaping (Int) -> Void) -> Void)?, shows: ((String, Drawn) -> Void)?) {
    (self.family, self.action, self.screen, self.scale, self.asks, self.shows) = (family, action, screen, scale, asks, shows)
  }

  /** One run of the script. `family` is nil in the app itself, where the script shows its menu. */
  static func run(family: String?, action: String? = nil, asks: ((Menu, @escaping (Int) -> Void) -> Void)? = nil, shows: ((String, Drawn) -> Void)? = nil) async -> Drawn {
    let (size, scale) = await MainActor.run { (UIScreen.main.bounds.size, UIScreen.main.scale) }
    let host = Host(family: family, action: action, screen: size, scale: scale, asks: asks, shows: shows)
    return await withCheckedContinuation { ready in host.queue.async { host.start { ready.resume(returning: $0) } } }
  }

  private func start(_ onEnd: @escaping (Drawn) -> Void) {
    self.onEnd = onEnd
    context = JSContext()
    context.exceptionHandler = { [weak self] _, error in self?.end("\(error?.toString() ?? "?") \(error?.objectForKeyedSubscript("stack")?.toString() ?? "")") }
    let native = JSValue(newObjectIn: context)!
    context.setObject(native, forKeyedSubscript: "native" as NSString)
    func give(_ name: String, _ block: AnyObject) { native.setObject(block, forKeyedSubscript: name as NSString) }
    let disk = FileManager.default

    let first = Start(family: family, parameter: nil, screen: [screen.width, screen.height], action: action)
    let startText = String(data: try! JSONEncoder().encode(first), encoding: .utf8)!
    give("start", { startText } as @convention(block) () -> String as AnyObject)
    give("log", { print("script:", $0) } as @convention(block) (String) -> Void as AnyObject)

    give("imageSize", { [unowned self] id in let size = pictures[id]?.size ?? .zero; return [size.width, size.height] } as @convention(block) (Int) -> [Double] as AnyObject)
    give("hasSymbol", { UIImage(systemName: $0) != nil } as @convention(block) (String) -> Bool as AnyObject)
    give("draw", { [unowned self] in draw($0) } as @convention(block) (String) -> Int as AnyObject)

    give("cacheFolder", { disk.urls(for: .cachesDirectory, in: .userDomainMask)[0].path } as @convention(block) () -> String as AnyObject)
    give("fileExists", { disk.fileExists(atPath: $0) } as @convention(block) (String) -> Bool as AnyObject)
    give("makeFolder", { try? disk.createDirectory(atPath: $0, withIntermediateDirectories: true) } as @convention(block) (String) -> Void as AnyObject)
    give("readImage", { [unowned self] in keep(UIImage(contentsOfFile: $0)) } as @convention(block) (String) -> Int as AnyObject)
    give("writeImage", { [unowned self] path, id in (try? pictures[id]?.pngData()?.write(to: URL(fileURLWithPath: path), options: .atomic)) != nil } as @convention(block) (String, Int) -> Bool as AnyObject)
    give("readText", { try? String(contentsOfFile: $0, encoding: .utf8) } as @convention(block) (String) -> String? as AnyObject)
    give("writeText", { path, text in (try? text.write(toFile: path, atomically: true, encoding: .utf8)) != nil } as @convention(block) (String, String) -> Bool as AnyObject)
    give("list", { (try? disk.contentsOfDirectory(atPath: $0)) ?? [] } as @convention(block) (String) -> [String] as AnyObject)
    give("changedAt", { ((try? disk.attributesOfItem(atPath: $0)[.modificationDate] as? Date)?.timeIntervalSince1970 ?? 0) * 1000 } as @convention(block) (String) -> Double as AnyObject)
    give("remove", { (try? disk.removeItem(atPath: $0)) != nil } as @convention(block) (String) -> Bool as AnyObject)

    give("load", { [unowned self] in load($0, $1) } as @convention(block) (String, JSValue) -> Void as AnyObject)
    give("startTimer", { [unowned self] milliseconds, call in
      let work = DispatchWorkItem { call.call(withArguments: []) }
      lastNumber += 1
      timers[lastNumber] = work
      queue.asyncAfter(deadline: .now() + milliseconds / 1000, execute: work)
      return lastNumber
    } as @convention(block) (Double, JSValue) -> Int as AnyObject)
    give("stopTimer", { [unowned self] id in timers.removeValue(forKey: id)?.cancel() } as @convention(block) (Int) -> Void as AnyObject)
    give("dateText", { time, format in
      let f = DateFormatter()
      if format.isEmpty { f.dateStyle = .none; f.timeStyle = .short } else { f.dateFormat = format }
      return f.string(from: Date(timeIntervalSince1970: time / 1000))
    } as @convention(block) (Double, String) -> String as AnyObject)

    give("ask", { [unowned self] text, answer in
      guard let asks, let menu = Host.read(Menu.self, text) else { return end("The menu can't show in a widget") }
      asks(menu) { pick in self.queue.async { answer.call(withArguments: [pick]) } }
    } as @convention(block) (String, JSValue) -> Void as AnyObject)
    give("present", { [unowned self] name, text in made.sheet = Host.read(Sheet.self, text); shows?(name, now()) } as @convention(block) (String, String) -> Void as AnyObject)
    give("setWidget", { [unowned self] text in
      made.sheet = Host.read(Sheet.self, text)
      if made.sheet == nil { end("The widget can't be read: \(text.prefix(300))") }
    } as @convention(block) (String) -> Void as AnyObject)
    give("complete", { } as @convention(block) () -> Void as AnyObject)
    give("finished", { [unowned self] in end($0.isEmpty ? nil : $0) } as @convention(block) (String) -> Void as AnyObject)

    context.evaluateScript("globalThis.window = globalThis; globalThis.console = { log: (...a) => native.log(a.join(' ')), error: (...a) => native.log(a.join(' ')) }")
    for name in ["scriptable-names", "host"] { context.evaluateScript(Host.file(name)) }
    // The person's own copy, with the key in it. Scriptable also allows `await` everywhere.
    context.evaluateScript("(async () => {\n\(Host.file("my-script"))\n})().then(() => native.finished(''), (e) => native.finished(`${e} ${e?.stack ?? ''}`))")
  }

  private static func file(_ name: String) -> String {
    guard let url = Bundle.main.url(forResource: name, withExtension: "js"), let text = try? String(contentsOf: url, encoding: .utf8) else { fatalError("No \(name).js in the app") }
    return text
  }
  private static func read<T: Decodable>(_ type: T.Type, _ text: String) -> T? { try? JSONDecoder().decode(type, from: Data(text.utf8)) }

  private func now() -> Drawn {
    made.pictures = pictures
    made.seconds = Date().timeIntervalSince(begin)
    return made
  }
  private func end(_ fault: String?) {
    guard let onEnd else { return }
    self.onEnd = nil
    made.fault = fault
    timers.values.forEach { $0.cancel() }
    network.invalidateAndCancel()
    onEnd(now())
  }

  // ── Pictures ──
  private func keep(_ image: UIImage?) -> Int {
    guard let image else { return 0 }
    lastNumber += 1
    pictures[lastNumber] = image
    made.megabytes = max(made.megabytes, Host.memory())
    return lastNumber
  }
  /** What iOS counts for this process, in MB. A real widget is stopped at about 30. */
  private static func memory() -> Double {
    var info = task_vm_info_data_t(), count = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<natural_t>.size)
    let answer = withUnsafeMutablePointer(to: &info) { $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count) } }
    return answer == KERN_SUCCESS ? Double(info.phys_footprint) / 1_048_576 : 0
  }

  private func draw(_ text: String) -> Int {
    guard let plan = Host.read(Plan.self, text) else { return 0 }
    let format = UIGraphicsImageRendererFormat()
    (format.scale, format.opaque, format.preferredRange) = (plan.isSharp ? scale : 1, plan.isOpaque, .standard)
    return keep(UIGraphicsImageRenderer(size: CGSize(width: plan.width, height: plan.height), format: format).image { renderer in
      let c = renderer.cgContext
      for step in plan.steps {
        let n = step.numbers.map { CGFloat($0) }
        func rect() -> CGRect { CGRect(x: n[0], y: n[1], width: n[2], height: n[3]) }
        switch step.name {
        case "fillColour": c.setFillColor(UIColor(step.colour!).cgColor)
        case "strokeColour": c.setStrokeColor(UIColor(step.colour!).cgColor)
        case "lineWidth": c.setLineWidth(n[0])
        case "fillEllipse": c.fillEllipse(in: rect())
        case "strokeEllipse": c.strokeEllipse(in: rect())
        case "fillRect": c.fill(rect())
        case "path": c.addPath(path(step.path!))
        case "fillPath": c.fillPath()
        case "strokePath": c.strokePath()
        case "image":
          let place = rect()
          c.saveGState()
          c.translateBy(x: place.midX, y: place.midY)
          c.rotate(by: n[4] * .pi / 180)
          pictures[step.image!]?.draw(in: CGRect(x: -place.width / 2, y: -place.height / 2, width: place.width, height: place.height))
          c.restoreGState()
        default: end("The copy can't draw \(step.name)")
        }
      }
    })
  }
  private func path(_ parts: [Part]) -> CGPath {
    let path = CGMutablePath()
    for part in parts {
      let n = part.numbers.map { CGFloat($0) }
      func at(_ i: Int) -> CGPoint { CGPoint(x: n[i], y: n[i + 1]) }
      func rect() -> CGRect { CGRect(x: n[0], y: n[1], width: n[2], height: n[3]) }
      switch part.name {
      case "move": path.move(to: at(0))
      case "line": path.addLine(to: at(0))
      case "lines": path.addLines(between: stride(from: 0, to: n.count, by: 2).map(at))
      case "rect": path.addRect(rect())
      case "ellipse": path.addEllipse(in: rect())
      case "rounded": path.addRoundedRect(in: rect(), cornerWidth: min(n[4], n[2] / 2), cornerHeight: min(n[5], n[3] / 2))
      case "quad": path.addQuadCurve(to: at(0), control: at(2))
      case "curve": path.addCurve(to: at(0), control1: at(2), control2: at(4))
      default: path.closeSubpath()
      }
    }
    return path
  }

  // ── Network ──
  private func load(_ text: String, _ answer: JSValue) {
    guard let call = Host.read(Call.self, text), let url = URL(string: call.url) else { return end("No address: \(text)") }
    var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: call.seconds)
    request.httpMethod = call.method
    if let body = call.body { request.httpBody = Data(body.utf8) }
    call.headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
    network.dataTask(with: request) { [weak self] data, response, error in
      self?.queue.async {
        guard let self, self.onEnd != nil else { return } // the script has ended
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if let error { answer.call(withArguments: [error.localizedDescription, status, NSNull()]); return }
        let data = data ?? Data()
        if call.kind == "image" { answer.call(withArguments: [NSNull(), status, self.keep(UIImage(data: data))]) }
        else { answer.call(withArguments: [NSNull(), status, String(decoding: data, as: UTF8.self)]) }
      }
    }.resume()
  }
}

extension UIColor {
  convenience init(_ tone: Tone) {
    let n = Int(tone.hex.dropFirst(), radix: 16) ?? 0
    self.init(red: CGFloat(n >> 16 & 255) / 255, green: CGFloat(n >> 8 & 255) / 255, blue: CGFloat(n & 255) / 255, alpha: tone.alpha)
  }
}
