"""Optional offline Chrome regression test using only the bundled public sample."""

import csv
import io
import json
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


APP = Path(__file__).resolve().parents[1] / "app"
MOVIE = APP / "field-notes.mp4"
RECOVERY = "vibe-feedback-session"


def exercise(page):
    page.set_default_timeout(5000)
    def button(name):
        return page.get_by_role("button", name=name, exact=True)

    def label(name):
        return page.get_by_label(name, exact=True)

    def download(item):
        button("Export").click()
        with page.expect_download() as result:
            page.get_by_text(item, exact=True).click()
        return result.value.path().read_bytes()

    def recovery():
        return page.evaluate("key => JSON.parse(localStorage.getItem(key))", RECOVERY)

    def settle():
        page.wait_for_function("""[...document.querySelectorAll("video")]
            .every(v => v.readyState >= 2 && !v.seeking)""")

    errors = []
    attempted = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda r: attempted.append(r.url) if r.url.startswith("http") else None)
    page.add_init_script("""window.micStarts = 0;
        window.SpeechRecognition = class {
          start() { window.micStarts++; }
          stop() {}
        };""")
    page.goto((APP / "index.html").as_uri())
    label("Save notes and marked frames in this browser").uncheck()
    button("Try sample").click()
    expect(page.locator('img[alt^="Annotated"]')).to_have_count(2)
    for width in (320, 390, 768, 1024, 1280):
        page.set_viewport_size({"width": width, "height": 720})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        expect(button("Add note")).to_be_in_viewport(ratio=1)
    label("Search notes").fill("title cover")
    label("Search notes").press("Enter")
    page.wait_for_function('document.querySelector("video").currentTime === 4.5')
    button("Exit sample").click()
    expect(label("Save notes and marked frames in this browser")).not_to_be_checked()
    label("Save notes and marked frames in this browser").check()
    assert recovery() is None

    label("Open video").set_input_files(MOVIE)
    expect(page.locator("video")).to_have_count(1)
    settle()
    for key in ("Meta+v", "Control+v", "Meta+c", "Control+c"):
        page.keyboard.press(key)
    assert page.evaluate("window.micStarts") == 0
    expect(button("Circle")).to_have_attribute("aria-pressed", "false")
    button("Play").click()
    page.wait_for_function('document.querySelector("video").currentTime > 0.05')
    label("New note").focus()
    assert page.locator("video").evaluate("v => v.paused")
    label("New note").blur()
    page.keyboard.press("g")
    expect(label("Jump to time")).to_be_focused()
    label("Jump to time").fill("00:02.5")
    label("Jump to time").press("Enter")
    settle()
    button("In").click()
    button("Next frame").click()
    settle()
    button("Out").click()
    button("Pin").click()
    page.locator("canvas").click()
    frozen = page.locator("video").evaluate("v => v.currentTime")
    button("Next frame").click()
    assert page.locator("video").evaluate("v => v.currentTime") == frozen
    label("New note").fill("=Move title")
    label("New note").press("Control+Enter")
    expect(label("New note")).to_have_value("")

    label("Compare with another video").set_input_files({
        "name": "second.mp4", "mimeType": "video/mp4", "buffer": MOVIE.read_bytes()
    })
    expect(page.locator("video")).to_have_count(2)
    settle()
    page.evaluate('window.second = document.querySelectorAll("video")[1]')
    slider = page.get_by_role("slider", name="Comparison split")
    slider.press("ArrowLeft")
    expect(slider).to_have_attribute("aria-valuenow", "48")
    button("Side").click()
    button("v2").click()
    assert page.evaluate('window.second === document.querySelectorAll("video")[1]')
    label("Jump to time").fill("4")
    label("Jump to time").press("Enter")
    settle()
    label("New note").fill("Second cut")
    button("Add note").click()
    label("Search notes").fill("Second cut")
    label("Search notes").press("Enter")
    expect(button("v2")).to_have_attribute("aria-pressed", "true")

    rows = list(csv.DictReader(io.StringIO(download("Open markers (.csv)").decode())))
    assert rows[0]["Note"] == "'=Move title" and rows[1]["Source cut"] == "second.mp4"
    assert b"01:00:02:15 01:00:02:16" in download("Open markers (.edl)")
    data = download("All notes + frames (.json)")
    notes = json.loads(data)["notes"]
    assert len(notes) == 2 and notes[0]["annotatedPng"].startswith("data:image/png;base64,")
    assert abs(notes[0]["endTimestampSec"] - notes[0]["timestampSec"] - 1 / 30) < 0.00001
    assert notes[1]["sourceCut"] == "second.mp4"
    label("Replace video").set_input_files({
        "name": "broken.mp4", "mimeType": "video/mp4", "buffer": b"invalid"
    })
    button("Keep notes and replace").click()
    expect(page.get_by_text("Replacement could not play.", exact=False)).to_be_visible()
    expect(page.locator("video")).to_have_count(2)
    assert recovery()["notes"][1]["text"] == "Second cut"

    page.reload()
    page.locator('input[accept*="json"]').set_input_files({
        "name": "review.json", "mimeType": "application/json", "buffer": data
    })
    expect(button("Replace saved review")).to_be_visible()
    button("Replace saved review").click()
    expect(button("Replace saved review")).to_have_count(0)
    restored = recovery()["notes"]
    for key in ("marks", "annotatedPng", "timestampSec", "endTimestampSec"):
        assert restored[0][key] == notes[0][key]
    button("Clear saved review").click()
    button("Cancel").click()
    assert recovery()["notes"][0]["text"] == notes[0]["text"]
    button("Clear saved review").click()
    button("Clear browser copy").click()
    expect(button("Enable recovery")).to_be_visible()
    assert recovery() is None
    assert len(json.loads(download("All notes + frames (.json)"))["notes"]) == 2
    button("Enable recovery").click()
    expect(button("Clear saved review")).to_be_visible()
    assert recovery()["notes"][0]["text"] == notes[0]["text"]

    page.reload()
    button("Clear saved review").click()
    page.evaluate("key => localStorage.setItem(key, JSON.stringify({notes: [{text:'another tab'}]}))", RECOVERY)
    button("Clear browser copy").click()
    assert recovery()["notes"][0]["text"] == "another tab"
    page.reload()
    button("Clear saved review").click()
    button("Clear browser copy").click()
    assert recovery() is None
    page.reload()
    label("Save notes and marked frames in this browser").uncheck()
    page.locator('input[accept*="json"]').set_input_files({
        "name": "review.json", "mimeType": "application/json", "buffer": data
    })
    expect(button("Enable recovery")).to_be_visible()
    assert recovery() is None
    assert not attempted and not errors, (attempted, errors)


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome", args=["--mute-audio"])
        try:
            exercise(browser.new_page(offline=True, service_workers="block"))
        finally:
            browser.close()
    print("Offline video review, comparison, exports and recovery passed.")
