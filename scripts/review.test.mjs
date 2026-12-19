import assert from "node:assert/strict";
import test from "node:test";
import { filterNotes, csvCell, serializeRecovery, parseReviewTime, compareTarget } from "../app/review.mjs";

test("query terms can cross text, speech, category, time and rules", () => {
  const note = {text:"Lift title", sourceCut:"Fine Cut.mp4", category:"caption", timestampSec:3, spokenQuote:"Rain", bikeMethod:{invariantRule:"Margins"}};
  const notes = [note,{text:"Other", category:"audio", timestampSec:4}];
  assert.deepEqual(filterNotes(notes, "  RAIN   lift margin 3 cap ", "", String), [note]);
  assert.deepEqual(filterNotes(notes, "rain", "audio", String), []);
  assert.deepEqual(filterNotes(notes, "fine cut.mp4", "", String), [note]);
  assert.equal(filterNotes(notes, " ", "", String), notes);
});

test("CSV escapes field boundaries and neutralizes formula-like values", () => {
  for (const text of ["=1","  +2","@user","-2","\t3","  ＝2"]) assert.equal(csvCell(text), "'" + text);
  assert.equal(csvCell('a,"b"\nc'), '"a,""b""\nc"');
  assert.equal(csvCell(0), "0");
});

test("recovery drops only snapshots when space runs out, never mutates exports", () => {
  const payload = {notes:[{text:"Hold", marks:[{x:0}], annotatedPng:"a".repeat(400)}]};
  assert.deepEqual(JSON.parse(serializeRecovery(payload, 500).json), payload);
  const compact = serializeRecovery(payload,100);
  assert.equal(compact.partial,true);
  assert.deepEqual(JSON.parse(compact.json).notes[0], {...payload.notes[0],annotatedPng:null});
  assert.equal(serializeRecovery(payload,1).json,null);
  assert.equal(payload.notes[0].annotatedPng.length,400);
});

test("exact jumps accept minutes, hours or seconds and reject misleading partial times", () => {
  for (const stamp of ["5:21.20","00:05:21,2"," 321.2 "]) assert.equal(parseReviewTime(stamp, 322), 321.2);
  assert.equal(parseReviewTime("120:00", 7200), 7200);
  assert.equal(parseReviewTime("0", 1), 0);
  for (const bad of ["0:60","1:00:60","1:60:00","3:0", "33.2s", "-1", "0x10", "1e2", "", "10:00.000001"]) {
    assert.equal(parseReviewTime(bad, 600), null);
  }
  assert.equal(parseReviewTime("1", NaN), null);
});

test("comparison holds at the shorter cut's end and resumes only on playback", () => {
  assert.deepEqual(compareTarget(30, 20, true), {time:20, play:false});
  assert.deepEqual(compareTarget(20, 20, true), {time:20, play:false});
  assert.deepEqual(compareTarget(16.25, 20, true), {time:16.25, play:true});
  assert.deepEqual(compareTarget(16.25, 20, false), {time:16.25, play:false});
  assert.equal(compareTarget(5, NaN, true), null);
});

test("recovery skips a full copy only when frame data cannot fit", () => {
  const payload = {notes:[{text:"one", annotatedPng:"abc"}, {text:'"two"', annotatedPng:"def"}]};
  const full = JSON.stringify(payload);
  const compact = JSON.stringify({notes:payload.notes.map(n => ({...n, annotatedPng:null}))});
  assert.deepEqual(serializeRecovery(payload,full.length),{json:full, partial:false});
  assert.deepEqual(serializeRecovery(payload,full.length-1),{json:compact, partial:true});
  assert.deepEqual(serializeRecovery(payload,compact.length-1),{json:null, partial:true});
  let reads = 0;
  const large = {notes:[{text:"ok", annotatedPng:"abc".repeat(200),
    toJSON() { reads++; return {...this, toJSON:undefined}; }}]};
  assert.deepEqual(serializeRecovery(large,80),{json:'{"notes":[{"text":"ok","annotatedPng":null}]}',partial:true});
  assert.equal(reads,1);
});

import {
  buildBrief, toVibeNote, fromVibeNote, noteNumbers, frameFileName, contactSheetLayout,
  buildZip, crc32, formatSmpte, normalizeTimelineFps, describeMarkPlain, categoryLabel,
  REVIEW_CHECKLIST, CATEGORIES, dataUrlToBytes, safeFileStem, parseNonNegativeNumber,
  frameAtTime, adjustRangeEdge, parseSrtOrTranscript, canLoopRange, shouldWrapLoop,
} from "../app/review.mjs";
import fs from "node:fs";

const JPEG = "data:image/jpeg;base64,/9j/AA==";
const sampleNotes = () => [
  {id: "a", timestampSec: 1, category: "cut", text: "Done already", resolved: true, marks: []},
  {id: "b", timestampSec: 2, endTimestampSec: 4.5, markedAtSec: 4.5, category: "motion", text: "Shift the card right",
    marks: [{kind: "circle", color: "#72DFA5", points: [{x: 0.1, y: 0.1}, {x: 0.3, y: 0.3}]}], annotatedPng: JPEG,
    spokenQuote: "the long way"},
  {id: "c", timestampSec: 6, category: "other", text: "Check this", sourceCut: "v2.mp4",
    marks: [{kind: "point", color: "#FFFFFF", points: [{x: 0.9, y: 0.9}]}], annotatedPng: JPEG,
    bikeMethod: {whatFailed: "x", whyItHurts: "y", invariantRule: "Always z"}, promotedToRule: true},
];

test("the human brief is plain text with no Markdown or coordinates", () => {
  const text = buildBrief({mode: "human", notes: sampleNotes(), videoName: "v1.mp4", fps: 30, goal: "Calm", today: "2026-01-01"});
  assert.doesNotMatch(text, /[#*]|\(0\.\d|x=|y=|w=|Root cause|Rule/);
  assert.match(text, /^Notes on v1\.mp4\nGoal: Calm/);
  assert.match(text, /2\. 00:02\.0 to 00:04\.5 \(Motion Graphic\) Shift the card right/);
  assert.match(text, /See frame note-2-00-04-5\.jpg at 00:04\.5 \(circle at the top left\)/);
  assert.match(text, /3\. 00:06\.0 \(General\) Check this\n   On this version: v2\.mp4/);
  assert.doesNotMatch(text, /Done already/);
});

test("note numbers match across the brief, frame names and both modes", () => {
  const notes = sampleNotes();
  const ai = buildBrief({mode: "ai", notes, videoName: "v1.mp4", width: 1080, height: 1920, duration: 9, fps: 29.97, today: "t"});
  assert.match(ai, /Timeline: 29\.97 fps/);
  assert.match(ai, /^2\. \*\*\[00:02\.0 -> 00:04\.5\]/m);
  assert.match(ai, /Frame to send separately: note-2-00-04-5\.jpg/);
  assert.match(ai, /Marks drawn on the frame at 00:04\.5/);
  assert.match(ai, /## Permanent Rules[\s\S]*Always z/);
  assert.equal(noteNumbers(notes).get("c"), 3);
  assert.equal(frameFileName(3, 6, JPEG), "note-3-00-06-0.jpg");
  assert.equal(frameFileName(1, 0, "data:image/png;base64,AA"), "note-1-00-00-0.png");
});

test("plain mark places use words", () => {
  assert.equal(describeMarkPlain({kind: "box", points: [{x: 0.4, y: 0.4}, {x: 0.6, y: 0.6}]}), "box at the center");
  assert.equal(describeMarkPlain({kind: "arrow", points: [{x: 0, y: 0}, {x: 0.9, y: 0.5}]}), "arrow pointing at the middle right");
});

test("vibe-note export follows the shared format and reads back", () => {
  const notes = sampleNotes();
  const doc = toVibeNote({notes, videoName: "v1.mp4", duration: 9.5, width: 1080, height: 1920, fps: 30,
    goal: " Calm ", exportedAt: "2026-01-01T00:00:00Z", frames: "files"});
  const schema = JSON.parse(fs.readFileSync(new URL("../docs/vibe-note.schema.json", import.meta.url)));
  for (const key of schema.required) assert.ok(key in doc, key);
  assert.equal(doc.format, "vibe-note");
  assert.equal(doc.version, 1);
  assert.deepEqual(doc.media, {kind: "video", name: "v1.mp4", durationSec: 9.5, width: 1080, height: 1920, fps: 30});
  assert.equal(doc.goal, "Calm");
  const kinds = schema.$defs.mark.properties.kind.enum;
  for (const note of doc.notes) {
    for (const key of schema.$defs.note.required) assert.ok(key in note, key);
    for (const mark of note.marks) assert.ok(kinds.includes(mark.kind));
  }
  assert.equal(doc.notes[1].frameImage, "frames/note-2-00-04-5.jpg");
  assert.equal(doc.notes[1].endSec, 4.5);
  // The frame is the one on screen when the marks were drawn (4.5 s at 30 fps), counted down, not rounded.
  assert.equal(doc.notes[1].frame, 135);
  assert.equal(doc.notes[2].sourceCut, "v2.mp4");
  assert.equal(toVibeNote({notes: [{id: "p", timestampSec: 1.23, category: "cut", text: "x", marks: []}], fps: 30}).notes[0].frame, 36);
  const compared = toVibeNote({notes, videoName: "v1.mp4", fps: 30,
    compare: {name: "v2.mp4", label: "v2", duration: 8, width: 1080, height: 1920}});
  assert.deepEqual(compared.compare, {kind: "video", name: "v2.mp4", label: "v2", durationSec: 8, width: 1080, height: 1920});
  for (const key of Object.keys(compared.compare)) assert.ok(key in schema.$defs.media.properties, key);
  for (const key of ["sourceCut", "markedAtSec", "rule"]) assert.ok(key in schema.$defs.note.properties, key);
  assert.equal(doc.notes[0].resolved, true);

  const inline = toVibeNote({notes, videoName: "v1.mp4", fps: 30, frames: "inline"});
  const back = fromVibeNote(JSON.parse(JSON.stringify(inline)));
  assert.equal(back.videoName, "v1.mp4");
  assert.equal(back.notes[1].timestampSec, 2);
  assert.equal(back.notes[1].endTimestampSec, 4.5);
  assert.equal(back.notes[1].markedAtSec, 4.5);
  assert.equal(back.notes[1].spokenQuote, "the long way");
  assert.equal(back.notes[1].annotatedPng, JPEG);
  assert.equal(back.notes[2].bikeMethod.invariantRule, "Always z");
  assert.equal(back.notes[2].promotedToRule, true);
  assert.equal(toVibeNote({notes, videoName: "v1.mp4", fps: 30}).notes[1].frameImage, undefined);
});

test("vibe-note reader accepts older names and refuses newer versions", () => {
  const read = fromVibeNote({format: "vibe-note", version: 1, media: {kind: "video"},
    notes: [{id: "x", timestampSec: 3, endTimestampSec: 4, category: "caption", text: "t",
      marks: [{tool: "pin", points: [{x: 0.5, y: 0.5}]}]}]});
  assert.equal(read.notes[0].timestampSec, 3);
  assert.equal(read.notes[0].endTimestampSec, 4);
  assert.equal(read.notes[0].marks[0].kind, "point");
  assert.throws(() => fromVibeNote({format: "vibe-note", version: 2, notes: []}), /version 2/);
  assert.equal(fromVibeNote({notes: []}), null);
});

test("contact sheet tiles follow the frame shape", () => {
  assert.deepEqual(contactSheetLayout(9 / 16, 2), {cols: 2, tileW: 360, imgH: 640});
  assert.equal(contactSheetLayout(9 / 16, 7).cols, 3);
  assert.deepEqual(contactSheetLayout(16 / 9, 3), {cols: 2, tileW: 640, imgH: 360});
  assert.equal(contactSheetLayout(1, 1).cols, 1);
});

test("zip files are stored with correct checksums and a central directory", () => {
  assert.equal(crc32(new TextEncoder().encode("hello")), 0x3610a686);
  const zip = buildZip([{name: "a.txt", data: "hello"}, {name: "frames/b.jpg", data: new Uint8Array([1, 2, 3])}],
    new Date(2026, 0, 2, 3, 4, 6));
  const view = new DataView(zip.buffer);
  assert.equal(view.getUint32(0, true), 0x04034b50);
  const endAt = zip.length - 22;
  assert.equal(view.getUint32(endAt, true), 0x06054b50);
  assert.equal(view.getUint16(endAt + 10, true), 2);
  const centralAt = view.getUint32(endAt + 16, true);
  assert.equal(view.getUint32(centralAt, true), 0x02014b50);
  assert.equal(view.getUint32(centralAt + 16, true), 0x3610a686);
  assert.equal(new TextDecoder().decode(zip.slice(30, 35)), "a.txt");
});

test("timecode labels NTSC rates at their base frame count", () => {
  assert.equal(formatSmpte(2.5, 30), "01:00:02:15");
  assert.equal(formatSmpte(60, 29.97), "01:00:59:28");
  assert.equal(formatSmpte(100, 23.976), "01:01:39:22");
  assert.equal(normalizeTimelineFps("23.976"), 23.976);
  assert.equal(normalizeTimelineFps(12), 30);
});

test("checklist items start notes in known categories, and labels say General", () => {
  const ids = new Set(CATEGORIES.map(c => c.id));
  assert.ok(REVIEW_CHECKLIST.length >= 8 && REVIEW_CHECKLIST.every(item => ids.has(item.category)));
  assert.equal(categoryLabel("other"), "General");
  assert.equal(categoryLabel("unknown"), "General");
  assert.deepEqual([...dataUrlToBytes("data:video/mp4;base64,AAEC")], [0, 1, 2]);
});

test("export stems and zip entry names neutralize traversal and reserved characters", () => {
  assert.equal(safeFileStem("field-notes.mp4"), "field-notes");
  assert.equal(safeFileStem("../../evil/cut.mp4"), "cut");
  assert.equal(safeFileStem("D:\\clips\\..\\my:cut?v2*.mov"), "my-cut-v2");
  assert.equal(safeFileStem("../../.bashrc"), "vibe-feedback");
  assert.equal(safeFileStem(".."), "vibe-feedback");
  assert.equal(safeFileStem(""), "vibe-feedback");
  const zip = buildZip([{name: "../../etc/passwd", data: "x"}, {name: "frames\\..\\ok.jpg", data: new Uint8Array([1])}]);
  const text = new TextDecoder().decode(zip);
  assert.ok(text.includes("etc/passwd") && !text.includes(".."));
  assert.ok(text.includes("frames/ok.jpg"));
});

test("waveform range edge adjustment clamps bounds and keeps at least one frame between In and Out", () => {
  assert.deepEqual(adjustRangeEdge("start", 3.5, 2, 5, 10, 1 / 30), {start: 3.5, end: 5});
  assert.deepEqual(adjustRangeEdge("start", 8, 2, 5, 10, 1 / 30), {start: 4.966667, end: 5});
  assert.deepEqual(adjustRangeEdge("start", -2, 2, 5, 10, 1 / 30), {start: 0, end: 5});
  assert.deepEqual(adjustRangeEdge("end", 1, 2, 5, 10, 1 / 30), {start: 2, end: 2.033333});
  assert.deepEqual(adjustRangeEdge("end", 20, 2, 5, 10, 1 / 30), {start: 2, end: 10});
  assert.equal(frameAtTime(1.2, 30), 36);
  assert.equal(frameAtTime(4.5, 24), 108);
});

test("1-frame ranges can loop at 30 and 60 fps", () => {
  assert.equal(canLoopRange(2.5, 2.5 + 1 / 30, 30), true);
  assert.equal(canLoopRange(2.5, 2.5 + 1 / 60, 60), true);
  assert.equal(canLoopRange(2.5, 2.5, 30), false);
  assert.equal(canLoopRange(null, 2.5, 30), false);
  assert.equal(shouldWrapLoop(2.533333, 2.5, 2.533333, 30), true);
  assert.equal(shouldWrapLoop(2.51, 2.5, 2.533333, 30), false);
  assert.equal(shouldWrapLoop(4.99, 2, 5, 30), true);
  assert.equal(shouldWrapLoop(4.97, 2, 5, 30), false);
});

test("strict timestamp parsing rejects coerced empties and parses HH:MM:SS plain transcripts", () => {
  assert.equal(parseNonNegativeNumber(0), 0);
  assert.equal(parseNonNegativeNumber("12.5"), 12.5);
  for (const bad of ["", "   ", false, [], null, undefined, -1, NaN, Infinity, "abc"]) {
    assert.equal(parseNonNegativeNumber(bad), null);
  }
  const coerced = fromVibeNote({format: "vibe-note", version: 1, media: {kind: "video"},
    notes: [{id: "bad", atSec: "", markedAtSec: "", category: "cut", text: "x", rule: []}]});
  assert.equal(coerced.notes[0].timestampSec, null);
  assert.equal(coerced.notes[0].markedAtSec, null);
  assert.equal(coerced.notes[0].bikeMethod, null);

  const longTranscript = parseSrtOrTranscript("[01:05:12.5] First hour line\n[01:05:18] Next line");
  assert.equal(longTranscript.length, 2);
  assert.equal(longTranscript[0].start, 3912.5);
  assert.equal(longTranscript[0].end, 3918);
  assert.equal(longTranscript[0].text, "First hour line");
  const vtt = parseSrtOrTranscript("WEBVTT\n\n00:01.200 --> 00:03.400\n<b>Hello</b> world");
  assert.equal(vtt.length, 1);
  assert.equal(vtt[0].text, "Hello world");
});
