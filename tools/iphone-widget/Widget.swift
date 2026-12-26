// The Home Screen and Lock Screen widget. iOS asks for it, the script runs, and SwiftUI shows what it made.
import SwiftUI
import WidgetKit

struct Moment: TimelineEntry { let date: Date, drawn: Drawn }

struct Provider: TimelineProvider {
  static let names: [WidgetFamily: String] = [
    .systemSmall: "small", .systemMedium: "medium", .systemLarge: "large",
    .accessoryCircular: "accessoryCircular", .accessoryRectangular: "accessoryRectangular", .accessoryInline: "accessoryInline",
  ]
  func placeholder(in context: Context) -> Moment { Moment(date: .now, drawn: Drawn()) }
  func getSnapshot(in context: Context, completion: @escaping (Moment) -> Void) {
    Task { completion(Moment(date: .now, drawn: await draw(context))) }
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<Moment>) -> Void) {
    Task {
      let drawn = await draw(context)
      let next = drawn.sheet?.refreshAt.map { Date(timeIntervalSince1970: $0) }
      completion(Timeline(entries: [Moment(date: .now, drawn: drawn)], policy: next.map { .after($0) } ?? .atEnd))
    }
  }

  private func draw(_ context: Context) async -> Drawn {
    let name = Self.names[context.family] ?? "large", drawn = await Host.run(family: name)
    // The test reads this: which words are on the widget, and what the script cost.
    var note = URLRequest(url: URL(string: "http://127.0.0.1:3210/drawn")!, timeoutInterval: 5)
    note.httpMethod = "POST"
    let what: [String: Any] = [
      "family": name, "isPreview": context.isPreview, "words": drawn.sheet?.tree.words ?? [], "fault": drawn.fault ?? "", "width": context.displaySize.width, "height": context.displaySize.height,
      "seconds": (drawn.seconds * 10).rounded() / 10, "megabytes": drawn.megabytes.rounded(), "refreshAt": drawn.sheet?.refreshAt ?? 0,
    ]
    note.httpBody = try? JSONSerialization.data(withJSONObject: what)
    _ = try? await URLSession.shared.data(for: note)
    return drawn
  }
}

struct Shown: View {
  let moment: Moment
  @Environment(\.widgetFamily) private var family
  var body: some View {
    Face(drawn: moment.drawn, isInline: family == .accessoryInline, family: Provider.names[family] ?? "large")
      .widgetURL(moment.drawn.sheet?.tree.url.flatMap(URL.init(string:)))
      .containerBackground(for: .widget) { moment.drawn.ground }
  }
}

@main
struct RunScriptWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "script", provider: Provider()) { Shown(moment: $0) }
      .configurationDisplayName("Run Script")
      .description("Runs the punkrose script.")
      .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryCircular, .accessoryRectangular, .accessoryInline])
      .contentMarginsDisabled()
  }
}
