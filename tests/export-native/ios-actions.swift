#if targetEnvironment(simulator)
// Only the isolated UI-test host installs these buttons. Send UIKit's
// adjustable actions to the native view, without calling the JS responder.
@MainActor
private func installDownloadChecks(in window: UIWindow?) {
  guard let window, ProcessInfo.processInfo.arguments.contains("-DownloadChecks") else { return }
  func adjustable(_ view: UIView) -> UIView? {
    if view.isAccessibilityElement && view.accessibilityTraits.contains(.adjustable) {
      return view
    }
    for child in view.subviews {
      if let found = adjustable(child) { return found }
    }
    return nil
  }
  for (i, name) in ["increment", "decrement"].enumerated() {
    let button = UIButton(type: .system)
    button.frame = CGRect(x: 15 + CGFloat(i) * 140, y: window.bounds.height - 82, width: 135, height: 42)
    button.accessibilityIdentifier = "ax-" + name
    button.setTitle(name, for: .normal)
    button.addAction(UIAction { [weak window] _ in
      guard let window, let tile = adjustable(window) else { return }
      if name == "increment" { tile.accessibilityIncrement() }
      else { tile.accessibilityDecrement() }
    }, for: .touchUpInside)
    window.addSubview(button)
  }
}
#endif
