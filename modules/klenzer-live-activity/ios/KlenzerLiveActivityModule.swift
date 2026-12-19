import ExpoModulesCore
import Foundation
#if canImport(ActivityKit)
import ActivityKit
#endif
#if canImport(WidgetKit)
import WidgetKit
#endif

private let appGroup = "group.com.krosz.klenzer.shared"

public class KlenzerLiveActivityModule: Module {
  public func definition() -> ModuleDefinition {
    Name("KlenzerLiveActivity")

    Function("isSupported") { () -> Bool in
      #if canImport(ActivityKit)
      if #available(iOS 16.1, *) { return ActivityAuthorizationInfo().areActivitiesEnabled }
      #endif
      return false
    }

    AsyncFunction("start") { (progress: Double, gbFound: Double, phase: String) -> Bool in
      #if canImport(ActivityKit)
      if #available(iOS 16.1, *) {
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return false }
        for a in Activity<KlenzerScanAttributes>.activities { await a.end(using: nil, dismissalPolicy: .immediate) }
        let state = KlenzerScanAttributes.ContentState(progress: progress, gbFound: gbFound, phase: phase)
        do {
          _ = try Activity<KlenzerScanAttributes>.request(
            attributes: KlenzerScanAttributes(startedAt: Date()), contentState: state, pushType: nil)
          return true
        } catch { return false }
      }
      #endif
      return false
    }

    AsyncFunction("update") { (progress: Double, gbFound: Double, phase: String) in
      #if canImport(ActivityKit)
      if #available(iOS 16.1, *) {
        let state = KlenzerScanAttributes.ContentState(progress: progress, gbFound: gbFound, phase: phase)
        for a in Activity<KlenzerScanAttributes>.activities { await a.update(using: state) }
      }
      #endif
    }

    AsyncFunction("end") { (gbFound: Double) in
      #if canImport(ActivityKit)
      if #available(iOS 16.1, *) {
        let state = KlenzerScanAttributes.ContentState(progress: 1, gbFound: gbFound, phase: "done")
        for a in Activity<KlenzerScanAttributes>.activities {
          await a.end(using: state, dismissalPolicy: .after(Date().addingTimeInterval(8)))
        }
      }
      #endif
    }

    Function("syncWidget") { (usedPercent: Double, reclaimableGB: Double, totalGB: Double) in
      guard let d = UserDefaults(suiteName: appGroup) else { return }
      d.set(usedPercent, forKey: "usedPercent")
      d.set(reclaimableGB, forKey: "reclaimableGB")
      d.set(totalGB, forKey: "totalGB")
      #if canImport(WidgetKit)
      if #available(iOS 14.0, *) { WidgetCenter.shared.reloadAllTimelines() }
      #endif
    }
  }
}
