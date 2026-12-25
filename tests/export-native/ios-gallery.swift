import XCTest

@MainActor
final class DownloadChecks: XCTestCase {
  private func launch(actions: Bool = false) -> XCUIApplication {
    let app = XCUIApplication()
    if actions { app.launchArguments.append("-DownloadChecks") }
    app.launch()
    XCTAssertTrue(app.buttons["select-free"].waitForExistence(timeout: 12))
    return app
  }

  private func open(_ app: XCUIApplication, _ id: String, _ title: String) {
    app.buttons["select-" + id].tap()
    XCTAssertTrue(app.staticTexts[title].waitForExistence(timeout: 3), title)
  }

  private func handle(_ app: XCUIApplication, _ label: String) throws -> XCUIElement {
    let matches = app.descendants(matching: .any)
      .matching(NSPredicate(format: "label == %@",label)).allElementsBoundByIndex
    return try XCTUnwrap(matches.first { abs($0.frame.width - 78) < 3 && abs($0.frame.height - 78) < 3 }, label)
  }

  private func keep(_ app: XCUIApplication, _ name: String) {
    let file = XCTAttachment(screenshot: app.screenshot())
    file.name = name
    file.lifetime = .keepAlways
    add(file)
  }

  func testDragScreens() throws {
    let app = launch()
    let screens = [
      ("free","Free drag"), ("controlled","Control modes"), ("axis","Direction lock"),
      ("snap","Snap to grid"), ("inertia","Inertia"), ("bounce","Elastic edges"),
      ("multi","Multiple contacts")
    ]
    for (id,title) in screens {
      open(app,id,title)
      let tile = try handle(app,id == "multi" ? title + " A" : title)
      let peer = id == "multi" ? try handle(app,title + " B") : nil
      let peerStart = peer?.frame
      let start = tile.frame
      let from = tile.coordinate(withNormalizedOffset:CGVector(dx:0.5,dy:0.5))
      from.press(forDuration:0.18, thenDragTo:from.withOffset(CGVector(dx:76,dy:38)))
      if ["snap", "inertia", "bounce"].contains(id) {
        RunLoop.current.run(until: Date(timeIntervalSinceNow: 1.25))
      }
      let end = tile.frame
      let dx = end.minX - start.minX, dy = end.minY - start.minY
      print("Download drag \(id) dx=\(dx) dy=\(dy)")
      XCTAssertGreaterThan(dx,45,id)
      if id == "axis" { XCTAssertEqual(dy,0,accuracy:1) }
      else { XCTAssertGreaterThan(dy,18,id) }
      if id == "snap" {
        XCTAssertEqual(dx,80,accuracy:1)
        XCTAssertEqual(dy,40,accuracy:1)
      }
      if let peer, let expected = peerStart {
        XCTAssertEqual(peer.frame,expected)
        let touch = peer.coordinate(withNormalizedOffset: CGVector(dx:0.5,dy:0.5))
        touch.press(forDuration:0.18, thenDragTo:touch.withOffset(CGVector(dx:-25,dy:-50)))
        XCTAssertEqual(peer.frame.minY - expected.minY,-50,accuracy:2)
        XCTAssertEqual(tile.frame,end)
      }
      keep(app,id)
    }
  }

  func testAdjustable() throws {
    let app = launch(actions:true)
    for (id,title,step) in [("free","Free drag",10.0),("controlled","Control modes",10.0),("snap","Snap to grid",40.0)] {
      open(app,id,title)
      let tile = try handle(app,title)
      let x = tile.frame.minX
      app.buttons["ax-increment"].tap()
      let advanced = tile.frame.minX
      XCTAssertEqual(advanced - x,step,accuracy:1)
      app.buttons["ax-decrement"].tap()
      XCTAssertEqual(tile.frame.minX,x,accuracy:1)
      print("Download adjustable \(id) increment=\(advanced-x) restored=\(tile.frame.minX-x)")
    }
  }

  func testRecognition() {
    let app = launch()
    open(app,"recognizers","Gesture rules")
    let point = app.coordinate(withNormalizedOffset:CGVector(dx:0.5,dy:0.65))
    let messages = app.staticTexts
    point.tap()
    XCTAssertTrue(messages.matching(NSPredicate(format:"label BEGINSWITH 'tap · end'")).firstMatch.waitForExistence(timeout: 3))
    point.press(forDuration:0.9)
    XCTAssertTrue(messages.matching(NSPredicate(format:"label BEGINSWITH 'longPress · end'")).firstMatch.waitForExistence(timeout: 3))
    keep(app,"recognizers")
  }

  func testTransform() {
    let app = launch()
    open(app,"transform","Pinch and rotate")
    keep(app,"transform-before")
    app.pinch(withScale:1.7,velocity:2)
    keep(app,"transform-pinch")
    app.rotate(.pi/4,withVelocity:1.5)
    keep(app,"transform-rotate")
  }
}
