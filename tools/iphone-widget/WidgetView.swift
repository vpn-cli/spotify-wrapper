// Shows the tree of the script with SwiftUI, by the words of Scriptable's documentation.
import AppIntents
import SwiftUI
import WidgetKit

/** A tap on a stack with setAction(): iOS runs the script again, without opening an app. */
struct RunAgain: AppIntent {
  static var title: LocalizedStringResource = "Run the script again"
  @Parameter(title: "Action") var id: String
  @Parameter(title: "Family") var family: String
  init() {}
  init(id: String, family: String) { self.id = id; self.family = family }
  func perform() async throws -> some IntentResult {
    _ = await Host.run(family: family, action: id)
    return .result()
  }
}

struct NodeView: View {
  let node: Node, pictures: [Int: UIImage], isInVertical: Bool
  var family: String = "large", onAction: ((String) -> Void)? = nil
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    switch node.kind {
    case "spacer": spacer
    case "text", "date": words
    case "image": picture
    default: stack
    }
  }

  private func paint(_ tones: Tones?) -> Color? { tones?.colour(scheme) }

  @ViewBuilder private var spacer: some View {
    if let length = node.length { Color.clear.frame(width: isInVertical ? 0 : length, height: isInVertical ? length : 0) } else { Spacer(minLength: 0) }
  }

  private var words: some View {
    let weight: Font.Weight = node.weight == "bold" ? .bold : node.weight == "semibold" ? .semibold : .medium
    // A date is only used as a timer, and iOS moves it by itself.
    let text = node.time.map { Text(Date(timeIntervalSince1970: $0), style: .timer) } ?? Text(verbatim: node.text ?? "")
    return text
      .font(node.textSize.map { Font.system(size: $0, weight: weight, design: .rounded) })
      .foregroundStyle(paint(node.ink) ?? .primary)
      .lineLimit(node.lines)
      .minimumScaleFactor(node.smallest)
      .multilineTextAlignment(node.side == "center" ? .center : node.side == "right" ? .trailing : .leading) // a Button would centre it
  }

  /** Scriptable takes 0 for "as big as it needs". */
  private func room(_ side: Double?) -> CGFloat? { side.flatMap { $0 > 0 ? CGFloat($0) : nil } }

  @ViewBuilder private var picture: some View {
    if node.side == "center" { HStack(spacing: 0) { Spacer(minLength: 0); onePicture; Spacer(minLength: 0) } } else { onePicture }
  }
  @ViewBuilder private var onePicture: some View {
    if let name = node.symbol, let symbol = UIImage(systemName: name, withConfiguration: UIImage.SymbolConfiguration(font: .systemFont(ofSize: node.symbolSize ?? 17, weight: .bold))) {
      Image(uiImage: symbol).renderingMode(.template).resizable().aspectRatio(contentMode: .fit).frame(width: room(node.width), height: room(node.height)).foregroundStyle(paint(node.ink) ?? .primary)
    } else if let id = node.image, let image = pictures[id] {
      Image(uiImage: image).resizable().aspectRatio(contentMode: .fit).frame(width: room(node.width), height: room(node.height))
    }
  }

  // ── Stacks ──
  @ViewBuilder private var stack: some View {
    if let action = node.action {
      if let onAction {
        Button { onAction(action.id) } label: { box }.buttonStyle(.plain).accessibilityLabel(action.title ?? "")
      } else {
        Button(intent: RunAgain(id: action.id, family: family)) { box }.buttonStyle(.plain).accessibilityLabel(action.title ?? "")
      }
    } else if let url = node.url.flatMap(URL.init(string:)) {
      Link(destination: url) { box }
    } else { box }
  }
  private var box: some View {
    let p = node.padding ?? [0, 0, 0, 0], round = RoundedRectangle(cornerRadius: node.corner, style: .circular)
    return row
      .padding(EdgeInsets(top: p[0], leading: p[1], bottom: p[2], trailing: p[3]))
      .frame(width: room(node.width), height: room(node.height))
      .background { Ground(node: node, pictures: pictures) }
      .modifier(Cut(shape: round, isOn: node.corner > 0))
      .overlay { if node.edge > 0 { round.strokeBorder(paint(node.edgeColour) ?? .black, lineWidth: node.edge) } }
  }
  @ViewBuilder private var row: some View {
    if node.isVertical { VStack(alignment: .leading, spacing: node.spacing) { kids } }
    else { HStack(alignment: node.align == "center" ? .center : node.align == "bottom" ? .bottom : .top, spacing: node.spacing) { kids } }
  }
  private var kids: some View {
    ForEach(Array(node.kids.enumerated()), id: \.offset) { NodeView(node: $0.element, pictures: pictures, isInVertical: node.isVertical, family: family, onAction: onAction) }
  }
  private struct Cut: ViewModifier {
    let shape: RoundedRectangle, isOn: Bool
    func body(content: Content) -> some View { if isOn { content.clipShape(shape) } else { content } }
  }
}

/** A whole widget. The colours behind it belong to iOS, so they stand apart. */
struct Face: View {
  let drawn: Drawn, isInline: Bool
  var family: String = "large", onAction: ((String) -> Void)? = nil
  var body: some View {
    if let fault = drawn.fault { Text(verbatim: fault).font(.caption2).foregroundStyle(.red) }
    else if let sheet = drawn.sheet {
      let p = sheet.tree.padding ?? [0, 0, 0, 0]
      let kids = ForEach(Array(sheet.tree.kids.enumerated()), id: \.offset) { NodeView(node: $0.element, pictures: drawn.pictures, isInVertical: true, family: family, onAction: onAction) }
      if isInline {
        Label { Text(verbatim: sheet.tree.words.first ?? "") } icon: { if let name = sheet.tree.kids.compactMap(\.symbol).first { Image(systemName: name) } }
      } else {
        ZStack {
          if sheet.hasSoftBackground { AccessoryWidgetBackground() }
          VStack(alignment: .leading, spacing: sheet.tree.spacing) { kids }
            .padding(EdgeInsets(top: p[0], leading: p[1], bottom: p[2], trailing: p[3]))
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        }
      }
    }
  }
}
/** What lies behind a stack or a widget: a picture, a shade or one colour. */
struct Ground: View {
  let node: Node, pictures: [Int: UIImage]
  @Environment(\.colorScheme) private var scheme
  var body: some View {
    if let id = node.picture, let image = pictures[id] { Image(uiImage: image).resizable() }
    else if let shade = node.gradient {
      LinearGradient(stops: zip(shade.colours, shade.places).map { Gradient.Stop(color: $0.colour(scheme), location: $1) }, startPoint: .top, endPoint: .bottom)
    } else if let colour = node.colour { colour.colour(scheme) }
  }
}
extension Drawn {
  @ViewBuilder var ground: some View { if let sheet, !sheet.isClear { Ground(node: sheet.tree, pictures: pictures) } }
}
extension Tones {
  func colour(_ scheme: ColorScheme) -> Color { Color(uiColor: UIColor(scheme == .dark ? dark : light)) }
}
