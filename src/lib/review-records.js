import { dateInShanghai } from '../data/study.js';

// Older course folders stored [fileId, status] pairs. Keep the original status on upgrade.
export function readRecords(value) {
  if (!Array.isArray(value)) return new Map();
  const records = new Map();
  for (const row of value) {
    if (!Array.isArray(row) || row.length !== 2) continue;
    const [id, data] = row;
    if (typeof id !== 'string') continue;
    if (['again', 'done'].includes(data)) records.set(id, { status: data });
    else if (data && typeof data === 'object') records.set(id, data);
  }
  return records;
}

export function recordAnswer(records, id, status, answer, today = dateInShanghai()) {
  const record = records.get(id) || {};
  const attempts = [{ status, answer, date: today }, ...(record.attempts || [])].slice(0, 3);
  return new Map(records).set(id, { status, attempts });
}

export function updateDraft(records, id, answer, revealed) {
  return new Map(records).set(id, { ...records.get(id), draft: { answer, revealed } });
}
