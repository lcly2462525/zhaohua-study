import { parseTimedLines, clockLabel, timeSections } from './time-lines.js';

// One file per original session. Two sentences may start in the same second.
export async function inspectTranscript(file) {
  if (!/\.txt$/i.test(file.name) || file.size > 2 * 1024 * 1024) return null;
  const lines = parseTimedLines(await file.text());
  if (!lines) return null;
  const parts = timeSections(lines).length;
  const day = file.name.match(/\d{4}-\d{2}-\d{2}/)?.[0] || '未标日期';
  const period = file.name.match(/第\s*\d+\s*节/)?.[0] || '';
  const title = file.name.match(/^\d{4}-\d\d-\d\d_(.+?)\s+\d{4}-\d\d-\d\d\b/)?.[1] || '';
  const first = lines[0].seconds;
  const last = lines.at(-1).seconds;
  const merged = file.name.includes('网页合并段');
  return {
    day,
    period,
    title,
    merged,
    parts,
    count: lines.length,
    first,
    last,
    range: parts > 1 ? parts + ' 段独立时间轴' : clockLabel(first) + ' – ' + clockLabel(last),
    caution: parts > 1 || first > 420 || last - first < 120 || lines.length < 5,
  };
}

export function transcriptDays(rows) {
  const days = new Map();
  for (const row of rows) {
    const day = row.info.day;
    if (!days.has(day)) days.set(day, []);
    days.get(day).push(row);
  }
  return [...days]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, items]) => ({
      day,
      items: items.sort(
        (a, b) =>
          a.info.period.localeCompare(b.info.period, 'zh-CN', { numeric: true }) ||
          a.file.name.localeCompare(b.file.name, 'zh-CN', { numeric: true }),
      ),
    }));
}
