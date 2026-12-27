import XCTest

@MainActor
final class Smoke: XCTestCase {
  private let app = XCUIApplication()

  private func open(_ path: String, locale: String = "en") {
    continueAfterFailure = false
    app.launchEnvironment["EXAMPLE"] = "\(locale)/lab/\(path)"
    app.launch()
  }

  private func snapshot(_ name: String) {
    let file = XCTAttachment(screenshot: app.screenshot())
    file.name = name
    file.lifetime = .keepAlways
    add(file)
  }

  private func drag(_ item: XCUIElement, _ dx: CGFloat, _ dy: CGFloat) {
    let center = item.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
    center.press(forDuration: 0.15, thenDragTo: center.withOffset(CGVector(dx: dx, dy: dy)))
  }

  func testLocalPerformance() throws {
    continueAfterFailure = false
    app.launchEnvironment["EXAMPLE"] = "en/performance/#local"
    app.launch()
    let start = app.buttons["Run test"]
    XCTAssertTrue(start.wait(for: \.isHittable, toEqual: true, timeout: 12))
    XCTAssertTrue(start.wait(for: \.isEnabled, toEqual: true, timeout: 5))
    start.tap()
    app.buttons["Stop test"].tap()
    XCTAssertTrue(app.staticTexts["Test stopped."].waitForExistence(timeout: 3))
    snapshot("local-stopped")
    start.tap()
    XCTAssertTrue(app.buttons["Run again"].waitForExistence(timeout: 15))
    XCTAssertTrue(app.staticTexts["Test complete"].exists)
    snapshot("local-complete")
    // WKWebView exposes this HTML table as a group, separate from the same-named heading.
    let results = app.otherElements.matching(identifier: "Test this device")
      .containing(.staticText, identifier: "Maximum error").firstMatch
    let rows = try results.snapshot().children.map { row in
      row.children.map { cell in cell.children.map(\.label).joined(separator: " ") }
    }
    XCTAssertEqual(rows.count, 7)
    XCTAssertEqual(rows[0], ["Metric", "Pointer Events", "Better Drag"])
    for column in 1...2 {
      let values = try rows.dropFirst().map { row in
        XCTAssertEqual(row.count, 3)
        return try XCTUnwrap(Double(row[column]))
      }
      XCTAssertTrue(values.allSatisfy { $0.isFinite && $0 >= 0 })
      XCTAssertEqual(values[0], 60)
      XCTAssertGreaterThanOrEqual(values[2], values[1])
      XCTAssertGreaterThan(values[3], 0)
      XCTAssertGreaterThanOrEqual(values[4], values[3])
      XCTAssertEqual(values[5], 0)
    }
    app.swipeUp(velocity: .slow)
    snapshot("local-results")
  }

  func testFreeDrag() {
    open("free/")
    let grip = app.buttons["Move grip"]
    XCTAssertTrue(grip.waitForExistence(timeout: 12))
    let parameters = app.buttons["Parameters"]
    let anchor = parameters.frame.midY
    snapshot("free-start")
    let start = grip.frame
    drag(grip, 76, -38)
    snapshot("free-end")
    let end = grip.frame
    print("Free drag \(start) → \(end)")
    XCTAssertEqual(end.midX - start.midX, 76, accuracy: 2)
    XCTAssertEqual(end.midY - start.midY, -38, accuracy: 2)
    XCTAssertEqual(parameters.frame.midY, anchor, accuracy: 1)

    let blank = app.coordinate(withNormalizedOffset: .zero)
      .withOffset(CGVector(dx: start.midX - 90, dy: start.midY))
    blank.press(forDuration: 0.1, thenDragTo: blank.withOffset(CGVector(dx: 0, dy: -90)),
                withVelocity: .slow, thenHoldForDuration: 0.35)
    snapshot("free-scroll")
    let scroll = anchor - parameters.frame.midY
    print("Scroll \(scroll), grip \(grip.frame)")
    XCTAssertGreaterThan(scroll, 40)
    XCTAssertEqual(grip.frame.midY - end.midY, -scroll, accuracy: 2)
    XCTAssertEqual(grip.frame.midX, end.midX, accuracy: 1)
  }

  private func checkHandoff(_ mode: String, first: CGFloat) {
    open("nested/?distance=90&handoff=\(mode)")
    let panel = app.staticTexts["Panel"]
    let row = app.staticTexts["Content 03"]
    XCTAssertTrue(panel.waitForExistence(timeout: 12))
    let initialPanel = panel.frame.midY, initialRow = row.frame.midY
    drag(panel, 0, -130)
    snapshot("\(mode)-panel")
    let panelY = panel.frame.midY
    let content = initialRow - row.frame.midY - (initialPanel - panelY)
    print("Nested \(mode), panel \(initialPanel - panelY), content \(content)")
    XCTAssertEqual(initialPanel - panelY, 90, accuracy: 2)
    XCTAssertEqual(content, first, accuracy: 2)
    XCTAssertTrue(app.staticTexts["Panel 90  ·  Content \(Int(first))"].exists)
    if mode == "discrete" {
      drag(panel, 0, -25)
      snapshot("discrete-content")
      XCTAssertEqual(panel.frame.midY, panelY, accuracy: 1)
      XCTAssertEqual(initialRow - row.frame.midY - 90, 25, accuracy: 2)
      XCTAssertTrue(app.staticTexts["Panel 90  ·  Content 25"].exists)
    }
  }

  func testDiscreteHandoff() { checkHandoff("discrete", first: 0) }
  func testContinuousHandoff() { checkHandoff("continuous", first: 40) }

  func testPinch() throws {
    open("transform/?maxScale=1.5")
    let start = app.staticTexts["100%   /   0°"]
    XCTAssertTrue(start.waitForExistence(timeout: 12))
    snapshot("transform-start")
    let stage = app.otherElements["Drag to move. Pinch or scroll to zoom."]
    stage.pinch(withScale: 2, velocity: 2)
    snapshot("transform-pinch")
    let readout = app.staticTexts.matching(NSPredicate(format: "label CONTAINS '°'")).firstMatch
    print("Gesture pinch \(readout.label)")
    let degrees = { (text: String) in
      Int(text.filter { !$0.isWhitespace }.dropLast().split(separator: "/").last ?? "")
    }
    let afterPinch = try XCTUnwrap(degrees(readout.label))
    XCTAssertTrue(readout.label.hasPrefix("150%"))
    stage.rotate(.pi / 4, withVelocity: 1.5)
    snapshot("transform-turn")
    print("Gesture turn \(readout.label)")
    let afterTurn = try XCTUnwrap(degrees(readout.label))
    XCTAssertGreaterThan(afterTurn - afterPinch, 20)
  }

  func testEnglishControls() {
    checkControls("en", hint: "Drag to move. Pinch to zoom.",
                  labels: ["Zoom out", "Zoom in", "Rotate left", "Rotate right", "Reset view"])
  }

  func testChineseControls() {
    checkControls("zh-CN", hint: "单指拖动，双指缩放。", labels: ["缩小", "放大", "向左旋转", "向右旋转", "还原视图"])
  }

  private func checkControls(_ locale: String, hint: String, labels: [String]) {
    open("transform/", locale: locale)
    XCTAssertTrue(app.staticTexts[hint].waitForExistence(timeout: 12))
    for label in labels {
      XCTAssertTrue(app.buttons[label].wait(for: \.isHittable, toEqual: true, timeout: 5), label)
    }
    snapshot("\(locale)-controls")
    for (button, angle) in [(2, -15), (4, 0), (3, 15), (4, 0)] {
      app.buttons[labels[button]].tap()
      XCTAssertTrue(app.staticTexts["100%   /   \(angle)°"].waitForExistence(timeout: 3))
    }
  }

  func testBoardGrip() {
    checkBoardGrip("en", source: "Pulse", destination: "Prism", hint: "Drag the six dots", moved: "Moved")
  }

  func testChineseBoardGrip() {
    checkBoardGrip("zh-CN", source: "脉冲", destination: "棱镜", hint: "拖动六点手柄", moved: "已移动")
  }

  private func checkBoardGrip(_ locale: String, source: String, destination name: String,
                              hint: String, moved: String) {
    open("board/?gripOnly=true", locale: locale)
    let card = app.otherElements[source]
    let target = app.otherElements[name]
    XCTAssertTrue(card.waitForExistence(timeout: 12))
    let tip = app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", hint))
    XCTAssertTrue(tip.firstMatch.wait(for: \.isHittable, toEqual: true, timeout: 5))
    let start = card.frame
    let destination = target.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.6))
    snapshot("\(locale)-board-start")
    let body = card.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
    body.press(forDuration: 0.15, thenDragTo: destination)
    XCTAssertEqual(card.frame, start)

    // The grip is hidden from accessibility. Touch its 44 pt region on the left edge.
    let grip = card.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0.5))
      .withOffset(CGVector(dx: 20, dy: 0))
    grip.press(forDuration: 0.15, thenDragTo: destination)
    print("Board grip \(start) → \(card.frame)")
    snapshot("\(locale)-board-end")
    XCTAssertEqual(card.frame.midX, target.frame.midX, accuracy: 2)
    XCTAssertGreaterThan(card.frame.midX - start.midX, 120)
    XCTAssertTrue(app.staticTexts[moved].exists)
  }
}
