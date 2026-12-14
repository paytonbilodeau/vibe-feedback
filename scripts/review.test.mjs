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
