import ActivityKit
import SwiftUI
import WidgetKit

private let klenzerTeal = Color(red: 0.20, green: 0.83, blue: 0.75)

private func phaseLabel(_ phase: String) -> String {
  switch phase {
  case "reading": return "Reading library"
  case "measuring": return "Analyzing photos"
  case "comparing": return "Finding duplicates"
  case "done": return "Scan complete"
  default: return "Scanning"
  }
}

private func percent(_ p: Double) -> String { "\(Int((min(max(p, 0), 1) * 100).rounded()))%" }
private func gb(_ v: Double) -> String { String(format: "%.1f GB", v) }

@available(iOS 16.1, *)
struct KlenzerScanLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: KlenzerScanAttributes.self) { context in
      // Lock Screen / banner
      VStack(alignment: .leading, spacing: 8) {
        HStack {
          Image(systemName: "sparkles").foregroundColor(klenzerTeal)
          Text("Klenzer").font(.headline)
          Spacer()
          Text(percent(context.state.progress)).font(.headline).monospacedDigit()
        }
        ProgressView(value: min(max(context.state.progress, 0), 1)).tint(klenzerTeal)
        HStack {
          Text(phaseLabel(context.state.phase)).font(.caption).foregroundColor(.secondary)
          Spacer()
          Text("\(gb(context.state.gbFound)) found").font(.caption).monospacedDigit()
        }
      }
      .padding(16)
      .activityBackgroundTint(Color.black.opacity(0.85))
      .activitySystemActionForegroundColor(klenzerTeal)
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          Label(percent(context.state.progress), systemImage: "sparkles")
            .foregroundColor(klenzerTeal).monospacedDigit()
        }
        DynamicIslandExpandedRegion(.trailing) {
          Text(gb(context.state.gbFound)).monospacedDigit()
        }
        DynamicIslandExpandedRegion(.bottom) {
          VStack(spacing: 6) {
            ProgressView(value: min(max(context.state.progress, 0), 1)).tint(klenzerTeal)
            Text(phaseLabel(context.state.phase)).font(.caption).foregroundColor(.secondary)
          }
        }
      } compactLeading: {
        Image(systemName: "sparkles").foregroundColor(klenzerTeal)
      } compactTrailing: {
        Text(percent(context.state.progress)).monospacedDigit().foregroundColor(klenzerTeal)
      } minimal: {
        Image(systemName: "sparkles").foregroundColor(klenzerTeal)
      }
      .widgetURL(URL(string: "klenzer://"))
    }
  }
}
