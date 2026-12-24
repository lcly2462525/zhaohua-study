const prefix = /^\[(?:(\d{2}):)?(\d{2}):([0-5]\d)\]/;

// Parse an entire source or fall back to the plain reader. Positions, not timecodes,
// identify rows because two different sentences can start in the same second.
export function parseTimedLines(text) {
  if (typeof text !== 'string') return null;
  const lines = [];
  for (const raw of text.split(/\r\n?|\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const match = prefix.exec(line);
    if (!match || (match[1] !== undefined && Number(match[2]) > 59)) return null;
    const body = line.slice(match[0].length).trimStart();
    if (!body) return null;
    const seconds = Number(match[1] || 0) * 3600 + Number(match[2]) * 60 + Number(match[3]);
    lines.push({ seconds, text: body });
  }
  return lines.length ? lines : null;
}

export function clockLabel(seconds) {
  const parts = [Math.floor(seconds / 60) % 60, seconds % 60];
  if (seconds >= 3600) parts.unshift(Math.floor(seconds / 3600));
  return parts.map((x) => String(x).padStart(2, '0')).join(':');
}

export function timeSections(lines) {
  const starts = [0];
  for (let i = 1; i < lines.length; i++) if (lines[i].seconds < lines[i - 1].seconds) starts.push(i);
  return starts;
}

export function timeGroups(lines, minutes) {
  const interval = minutes * 60;
  const groups = new Map();
  lines.forEach(({ seconds }, i) => {
    const start = Math.floor(seconds / interval) * interval;
    if (!groups.has(start)) groups.set(start, i);
  });
  return [...groups].map(([start, index]) => ({ start, index }));
}

export function matchingRows(lines, query) {
  const needle = query.trim().toLowerCase();
  const result = [];
  if (needle)
    lines.forEach(({ text }, i) => {
      if (text.toLowerCase().includes(needle)) result.push(i);
    });
  return result;
}

export function quoteRow(lines, quote) {
  if (!quote) return -1;
  const normalize = (s) => s.replace(/\s+/g, ' ').trim().toLowerCase();
  const value = normalize(quote);
  const stamp = prefix.exec(value);
  const phrase = value.replace(prefix, '').replace(/^…|…$/g, '').trim();
  if (!phrase) return -1;
  const seconds =
    stamp && Number(stamp[1] || 0) * 3600 + (stamp ? Number(stamp[2]) * 60 + Number(stamp[3]) : 0);
  return lines.findIndex(
    (line) => (!stamp || line.seconds === seconds) && normalize(line.text).includes(phrase),
  );
}
