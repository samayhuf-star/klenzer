import SwiftUI
import WidgetKit

@main
struct KlenzerWidgetsBundle: WidgetBundle {
  var body: some Widget {
    KlenzerStorageWidget()
    if #available(iOS 16.1, *) {
      KlenzerScanLiveActivity()
    }
  }
}
