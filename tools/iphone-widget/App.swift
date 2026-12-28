// The app around the widget. As in Scriptable, "Run" shows the menu of the script. Each start also draws the widgets again.
import SwiftUI
import WidgetKit

@main
struct CopyApp: App {
  var body: some Scene { WindowGroup { Screen() } }
}

struct Screen: View {
  @State private var menu: Menu?
  @State private var answer: ((Int) -> Void)?
  @State private var shown: (name: String, drawn: Drawn)?
  @State private var fault = ""
  @Environment(\.scenePhase) private var phase

  var body: some View {
    VStack(spacing: 24) {
      if let shown {
        let size = Self.sizes[shown.name] ?? CGSize(width: 338, height: 354)
        let family = Self.families[shown.name] ?? "large"
        Face(drawn: shown.drawn, isInline: false, family: family) { id in act(id, family: family, name: shown.name) }
          .frame(width: size.width, height: size.height).background { shown.drawn.ground }.clipShape(RoundedRectangle(cornerRadius: 24))
      }
      Button("Run the script") { run() }.buttonStyle(.borderedProminent)
      Text(fault).foregroundStyle(.red)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(Color(red: 0.59, green: 0.63, blue: 0.81))
    .onChange(of: phase, initial: true) { if phase == .active { WidgetCenter.shared.reloadAllTimelines() } }
    .confirmationDialog(menu?.title ?? "", isPresented: Binding(get: { menu != nil }, set: { if !$0 { menu = nil } }), titleVisibility: .visible) {
      ForEach(Array((menu?.names ?? []).enumerated()), id: \.offset) { item in Button(item.element) { answer?(item.offset) } }
      Button(menu?.cancel ?? "Cancel", role: .cancel) { answer?(-1) }
    } message: { Text(menu?.message ?? "") }
  }
  private static let sizes = ["Small": CGSize(width: 158, height: 158), "Medium": CGSize(width: 338, height: 158), "AccessoryCircular": CGSize(width: 76, height: 76), "AccessoryRectangular": CGSize(width: 172, height: 76)]
  private static let families = ["Small": "small", "Medium": "medium", "Large": "large", "AccessoryCircular": "accessoryCircular", "AccessoryRectangular": "accessoryRectangular"]

  private func act(_ id: String, family: String, name: String) {
    Task {
      let tap = await Host.run(family: family, action: id)
      if let message = tap.fault { fault = message; return }
      let drawn = await Host.run(family: family)
      shown = (name, drawn)
      fault = drawn.fault ?? ""
    }
  }

  private func run() {
    Task {
      let drawn = await Host.run(family: nil, asks: { menu, answer in Task { @MainActor in (self.menu, self.answer) = (menu, answer) } },
                                 shows: { name, drawn in Task { @MainActor in shown = (name, drawn) } })
      fault = drawn.fault ?? ""
    }
  }
}
