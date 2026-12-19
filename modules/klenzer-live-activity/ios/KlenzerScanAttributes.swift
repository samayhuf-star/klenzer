import ActivityKit
import Foundation

/// Shared by the app (via the KlenzerLiveActivity module) and the widget extension.
/// The type name and Codable shape must stay identical in both copies.
@available(iOS 16.1, *)
public struct KlenzerScanAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    public var progress: Double   // 0...1
    public var gbFound: Double
    public var phase: String      // reading | measuring | comparing | done

    public init(progress: Double, gbFound: Double, phase: String) {
      self.progress = progress
      self.gbFound = gbFound
      self.phase = phase
    }
  }

  public var startedAt: Date
  public init(startedAt: Date) { self.startedAt = startedAt }
}
