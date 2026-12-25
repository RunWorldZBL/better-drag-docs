import UIKit
import WebKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
  func application(_ application: UIApplication, configurationForConnecting session: UISceneSession,
                   options: UIScene.ConnectionOptions) -> UISceneConfiguration {
    let scene = UISceneConfiguration(name: nil, sessionRole: session.role)
    scene.delegateClass = Browser.self
    return scene
  }
}

final class Browser: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  func scene(_ scene: UIScene, willConnectTo session: UISceneSession,
             options connectionOptions: UIScene.ConnectionOptions) {
    guard let screen = scene as? UIWindowScene,
          let example = ProcessInfo.processInfo.environment["EXAMPLE"],
          let url = URL(string: playground + example) else { return }
    let window = UIWindow(windowScene: screen)
    let root = UIViewController()
    let web = WKWebView()
    root.view = web
    window.rootViewController = root
    self.window = window
    window.makeKeyAndVisible()
    web.load(URLRequest(url: url))
  }
}
