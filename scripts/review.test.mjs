import assert from "node:assert/strict";
import test from "node:test";
import { filterNotes, csvCell, serializeRecovery } from "../app/review.mjs";

test("query terms can cross text, speech, category, time and rules", () => {
  const note = {text:"Lift title", category:"caption", timestampSec:3, spokenQuote:"Rain", bikeMethod:{invariantRule:"Margins"}};
  const notes = [note,{text:"Other", category:"audio", timestampSec:4}];
  assert.deepEqual(filterNotes(notes, "  RAIN   lift margin 3 cap ", "", String), [note]);
  assert.deepEqual(filterNotes(notes, "rain", "audio", String), []);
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
