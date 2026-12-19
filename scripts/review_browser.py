"""Optional offline Chrome regression test using only the bundled public sample."""

import csv
import io
import json
import zipfile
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
    console_errors = []
    attempted = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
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
    # The sample waveform decodes from the embedded bytes, with no fetch of a data: URL.
    page.wait_for_function("document.querySelectorAll('div[aria-hidden=true] > span.flex-1').length >= 100")
    button("Human Editor").click()
    page.get_by_text("Preview all open notes").click()
    human = page.locator("pre").inner_text()
    assert "#" not in human and "**" not in human and "(0." not in human, human
    assert "1. 00:01.2 (Motion Graphic)" in human and "note-1-00-01-2.jpg" in human, human
    expect(button("Learning Pass")).to_have_count(0)
    expect(button("Save a rule")).to_have_count(0)
    button("AI Editor").click()
    expect(button("Learning Pass")).to_be_visible()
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
    button("Range").click()
    button("In").click()
    button("Next frame").click()
    settle()
    button("Out").click()
    # Frame readout tracks the timeline frame rate and waveform range handles adjust edges live
    expect(page.get_by_test_id("frame-readout")).to_have_text("f76")
    out_handle = page.get_by_role("slider", name="Range out")
    expect(out_handle).to_be_visible()
    out_handle.press("ArrowRight")
    settle()
    expect(page.get_by_test_id("frame-readout")).to_have_text("f77")
    out_handle.press("ArrowLeft")
    settle()
    expect(page.get_by_test_id("frame-readout")).to_have_text("f76")
    button("Loop").click()
    expect(button("Loop")).to_have_attribute("aria-pressed", "true")
    button("Play").click()
    page.wait_for_timeout(700)
    loop_time = page.locator("video").evaluate("v => v.currentTime")
    assert 2.49 <= loop_time <= 2.56, loop_time
    button("Pause").click()
    button("Loop").click()
    expect(button("Loop")).to_have_attribute("aria-pressed", "false")
    page.keyboard.press("g")
    label("Jump to time").fill("2.533333")
    label("Jump to time").press("Enter")
    settle()
    expect(page.get_by_test_id("frame-readout")).to_have_text("f76")
    # Safe-zone guides cycle cleanly (9:16 -> 16:9 -> off) and light/dark theme switches cleanly
    button("Safe-zone guides: off").click()
    expect(button("Safe-zone guides: 9:16")).to_be_visible()
    button("Safe-zone guides: 9:16").click()
    expect(button("Safe-zone guides: 16:9")).to_be_visible()
    button("Safe-zone guides: 16:9").click()
    expect(button("Safe-zone guides: off")).to_be_visible()
    button("Toggle light and dark theme").click()
    assert page.evaluate("document.documentElement.style.backgroundColor") == "rgb(242, 240, 239)"
    button("Toggle light and dark theme").click()
    assert page.evaluate("document.documentElement.style.backgroundColor") == "rgb(0, 0, 0)"
    button("Pin").click()
    expect(page.get_by_text("Pin · Esc to stop")).to_be_visible()
    page.keyboard.press("Escape")
    expect(button("Pin")).to_have_attribute("aria-pressed", "false")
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

    rows = list(csv.DictReader(io.StringIO(download("Markers (.csv)").decode())))
    assert rows[0]["Note"] == "'=Move title" and rows[1]["Source cut"] == "second.mp4"
    assert b"01:00:02:15 01:00:02:16" in download("Markers (.edl)")
    data = download("Notes with frames (.json)")
    doc = json.loads(data)
    notes = doc["notes"]
    assert doc["format"] == "vibe-note" and doc["version"] == 1 and doc["media"]["name"] == "field-notes.mp4"
    assert len(notes) == 2 and notes[0]["frameImage"].startswith("data:image/jpeg;base64,")
    assert len(notes[0]["frameImage"]) < 400_000
    assert abs(notes[0]["endSec"] - notes[0]["atSec"] - 1 / 30) < 0.00001
    assert abs(notes[0]["markedAtSec"] - notes[0]["endSec"]) < 0.00001
    assert notes[1]["sourceCut"] == "second.mp4"
    plain = json.loads(download("Notes for AI (.json)"))
    assert "frameImage" not in plain["notes"][0] and plain["notes"][0]["marks"][0]["kind"] == "point"
    archive = zipfile.ZipFile(io.BytesIO(download("All frames (.zip)")))
    assert archive.testzip() is None
    names = archive.namelist()
    assert names[0] == "field-notes.vibe-note.json" and names[1].startswith("frames/note-1-") and names[1].endswith(".jpg")
    assert json.loads(archive.read(names[0]))["notes"][0]["frameImage"] == names[1]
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
    for key, shared in (("annotatedPng", "frameImage"), ("timestampSec", "atSec"),
                        ("endTimestampSec", "endSec"), ("markedAtSec", "markedAtSec")):
        assert restored[0][key] == notes[0][shared], key
    assert [m["points"] for m in restored[0]["marks"]] == [m["points"] for m in notes[0]["marks"]]
    button("Clear saved review").click()
    button("Cancel").click()
    assert recovery()["notes"][0]["text"] == notes[0]["text"]
    button("Clear saved review").click()
    button("Clear browser copy").click()
    expect(button("Enable recovery")).to_be_visible()
    assert recovery() is None
    assert len(json.loads(download("Notes with frames (.json)"))["notes"]) == 2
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
    # Traversal media names in imported JSON stay safe inside exported zip archives
    traversal = json.loads(data)
    traversal["media"]["name"] = "../../evil/cut.mp4"
    page.locator('input[accept*="json"]').set_input_files({
        "name": "review.json", "mimeType": "application/json", "buffer": json.dumps(traversal).encode()
    })
    expect(button("Enable recovery")).to_be_visible()
    assert recovery() is None
    safe_zip = zipfile.ZipFile(io.BytesIO(download("All frames (.zip)")))
    assert safe_zip.testzip() is None
    assert safe_zip.namelist()[0] == "cut.vibe-note.json"
    assert all(".." not in name and not name.startswith("/") for name in safe_zip.namelist())
    # Resolved notes stay out of both AI and Human briefs; last-note delete and undo work cleanly
    page.locator('button[title="Mark as resolved"]').first.click()
    page.get_by_text("Preview all open notes").click()
    ai_open = page.locator("pre").inner_text()
    assert "Second cut" in ai_open and "=Move title" not in ai_open, ai_open
    button("Human Editor").click()
    human_open = page.locator("pre").inner_text()
    assert "Second cut" in human_open and "=Move title" not in human_open, human_open
    button("AI Editor").click()
    page.locator('button[title="Delete note"]').last.click()
    page.locator('button[title="Delete note"]').first.click()
    button("Undo deletion").click()
    expect(page.get_by_text("=Move title")).to_be_visible()
    assert not attempted and not errors and not console_errors, (attempted, errors, console_errors)


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome", args=["--mute-audio"])
        try:
            exercise(browser.new_page(offline=True, service_workers="block"))
        finally:
            browser.close()
    print("Offline video review, comparison, exports and recovery passed.")
