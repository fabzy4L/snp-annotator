const RS = /^rs\d+$/;

// First column of each line, trimmed and lower-cased. A first line that
// isn't an rsID is treated as a header. Empty lines are skipped.
export function parseRsids(text) {
  const lines = String(text).replace(/^﻿/, '').split(/\r?\n/);
  const seen = new Set();
  const ids = [];
  const invalid = [];
  let first = true;
  for (const line of lines) {
    if (line.trim() === '') continue;
    let cell = line.split(',')[0].trim().replace(/^"|"$/g, '').trim().toLowerCase();
    if (first) {
      first = false;
      if (!RS.test(cell)) continue; // header
    }
    if (RS.test(cell)) {
      if (!seen.has(cell)) { seen.add(cell); ids.push(cell); }
    } else {
      invalid.push(cell);
    }
  }
  return { ids, invalid };
}
