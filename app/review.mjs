export function csvCell(value) {
  let text = String(value ?? "").replace(/\r\n?/g, "\n");
  // Spreadsheet readers can ignore control characters and leading whitespace.
  if (/^[\s\u0000-\u001f]*[=+\-@＝＋－＠]|^[\t\n]/u.test(text)) text = "'" + text;
  return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

export function filterNotes(notes, query, category, formatTime) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length && !category) return notes;
  return notes.filter(note => {
    if (category && note.category !== category) return false;
    const source = [note.text, note.spokenQuote, note.category, note.sourceCut, formatTime(note.timestampSec),
      note.bikeMethod?.invariantRule].join(" ").toLowerCase();
    return words.every(word => source.includes(word));
  });
}

export function serializeRecovery(payload, limit) {
  // JSON cannot make a PNG string shorter. Avoid copying frames we must discard.
  let frameChars = 0;
  for (const note of payload.notes) {
    frameChars += note.annotatedPng?.length ?? 0;
    if (frameChars > limit) break;
  }
  if (frameChars <= limit) {
    const json = JSON.stringify(payload);
    if (json.length <= limit) return {json, partial: false};
  }
  const notes = payload.notes.map(note => ({...note, annotatedPng: null}));
  const compact = JSON.stringify({...payload, notes});
  return {json: compact.length <= limit ? compact : null, partial: true};
}

// Accept elapsed seconds or an editor's MM:SS / HH:MM:SS time, never a partial parse.
export function parseReviewTime(value, duration) {
  if (!Number.isFinite(duration) || duration <= 0) return null;
  const stamp = String(value).trim().replace(",", ".");
  if (!/^\d+(?::[0-5]\d){0,2}(?:\.\d{1,6})?$/.test(stamp)) return null;
  const time = stamp.split(":").reduce((total, part) => total * 60 + Number(part), 0);
  return time <= duration ? time : null;
}

// The second cut can be shorter. Once it ends, leave it still until the reviewer seeks back.
export function compareTarget(time, duration, playing) {
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(time)) return null;
  return {time: Math.min(duration, Math.max(0, time)), play: playing && time < duration};
}
