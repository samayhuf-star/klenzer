import SwiftUI
import WidgetKit

private let appGroup = "group.com.krosz.klenzer.shared"
private let teal = Color(red: 0.20, green: 0.83, blue: 0.75)

struct StorageEntry: TimelineEntry {
  let date: Date
  let usedPercent: Double   // 0...100
  let reclaimableGB: Double
  let totalGB: Double
}

struct StorageProvider: TimelineProvider {
  private func load() -> StorageEntry {
    let d = UserDefaults(suiteName: appGroup)
    return StorageEntry(
      date: Date(),
      usedPercent: d?.double(forKey: "usedPercent") ?? 0,
      reclaimableGB: d?.double(forKey: "reclaimableGB") ?? 0,
      totalGB: d?.double(forKey: "totalGB") ?? 0
    )
  }
  func placeholder(in context: Context) -> StorageEntry {
    StorageEntry(date: Date(), usedPercent: 72, reclaimableGB: 6.4, totalGB: 128)
  }
  func getSnapshot(in context: Context, completion: @escaping (StorageEntry) -> Void) {
    completion(context.isPreview ? placeholder(in: context) : load())
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<StorageEntry>) -> Void) {
    completion(Timeline(entries: [load()], policy: .after(Date().addingTimeInterval(30 * 60))))
  }
}

private struct CleanNowLink: View {
  var body: some View {
    Link(destination: URL(string: "klenzer://smart-clean")!) {
      Text("Clean Now")
        .font(.caption.bold())
        .padding(.horizontal, 12).padding(.vertical, 6)
        .background(teal).foregroundColor(.black)
        .clipShape(Capsule())
    }
  }
}

private struct StorageView: View {
  @Environment(\.widgetFamily) var family
  let entry: StorageEntry

  var ring: some View {
    ZStack {
      Circle().stroke(Color.white.opacity(0.15), lineWidth: 8)
      Circle().trim(from: 0, to: CGFloat(min(max(entry.usedPercent, 0), 100) / 100))
        .stroke(teal, style: StrokeStyle(lineWidth: 8, lineCap: .round))
        .rotationEffect(.degrees(-90))
      Text("\(Int(entry.usedPercent.rounded()))%").font(.headline).monospacedDigit().foregroundColor(.white)
    }
  }

  var reclaim: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(entry.reclaimableGB > 0 ? String(format: "%.1f GB", entry.reclaimableGB) : "--")
        .font(.title3.bold()).monospacedDigit().foregroundColor(.white)
      Text("reclaimable").font(.caption2).foregroundColor(.white.opacity(0.7))
    }
  }

  var body: some View {
    if family == .systemMedium {
      HStack(spacing: 16) {
        ring.frame(width: 80, height: 80)
        VStack(alignment: .leading, spacing: 8) {
          Text("Storage used").font(.caption).foregroundColor(.white.opacity(0.7))
          reclaim
          CleanNowLink()
        }
        Spacer(minLength: 0)
      }
    } else {
      VStack(spacing: 6) {
        ring.frame(width: 56, height: 56)
        reclaim
        CleanNowLink()
      }
    }
  }
}

private extension View {
  @ViewBuilder func klenzerBackground() -> some View {
    if #available(iOS 17.0, *) {
      self.containerBackground(Color(red: 0.03, green: 0.04, blue: 0.09), for: .widget)
    } else {
      self.padding().background(Color(red: 0.03, green: 0.04, blue: 0.09))
    }
  }
}

struct KlenzerStorageWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "KlenzerStorageWidget", provider: StorageProvider()) { entry in
      StorageView(entry: entry).klenzerBackground()
    }
    .configurationDisplayName("Storage")
    .description("See your storage and jump straight into a clean.")
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}
