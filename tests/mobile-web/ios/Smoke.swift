import XCTest

@MainActor
final class Smoke: XCTestCase {
  private let app = XCUIApplication()

  private func open(_ path: String) {
    continueAfterFailure = false
    app.launchEnvironment["EXAMPLE"] = path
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

  func testBoardGrip() {
    open("board/?gripOnly=true")
    let card = app.otherElements["Pulse"]
    let target = app.otherElements["Prism"]
    XCTAssertTrue(card.waitForExistence(timeout: 12))
    let tip = app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", "Swipe a title to scroll"))
    XCTAssertTrue(tip.firstMatch.exists)
    let start = card.frame
    let destination = target.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.6))
    snapshot("board-start")
    let body = card.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
    body.press(forDuration: 0.15, thenDragTo: destination)
    XCTAssertEqual(card.frame, start)

    // The grip is hidden from accessibility. Touch its 44 pt region on the left edge.
    let grip = card.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0.5))
      .withOffset(CGVector(dx: 20, dy: 0))
    grip.press(forDuration: 0.15, thenDragTo: destination)
    print("Board grip \(start) → \(card.frame)")
    snapshot("board-end")
    XCTAssertEqual(card.frame.midX, target.frame.midX, accuracy: 2)
    XCTAssertGreaterThan(card.frame.midX - start.midX, 120)
    XCTAssertTrue(app.staticTexts["Moved"].exists)
  }
}
