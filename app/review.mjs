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
    const source = [note.text, note.spokenQuote, note.category, formatTime(note.timestampSec),
      note.bikeMethod?.invariantRule].join(" ").toLowerCase();
    return words.every(word => source.includes(word));
  });
}

export function serializeRecovery(payload, limit) {
  const json = JSON.stringify(payload);
  if (json.length <= limit) return {json, partial: false};
  const notes = payload.notes.map(note => ({...note, annotatedPng: null}));
  const compact = JSON.stringify({...payload, notes});
  return {json: compact.length <= limit ? compact : null, partial: true};
}
