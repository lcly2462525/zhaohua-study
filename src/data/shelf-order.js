const tones = {
  '课件': 0, '课堂笔记': 1, '课堂文字': 2, '作业与练习': 3,
  '往年卷': 4, '教材': 5, '外部参考': 6, '其他': 7
};

// Shanghai dates from the reviewed Canvas file/assignment metadata and classroom records.
const catalogDates = {
  'canvas-file-13873773':'2026-09-15', 'canvas-file-13873774':'2026-09-15',
  'canvas-file-13920204':'2026-09-22', 'canvas-file-13969832':'2026-09-29',
  'canvas-file-14023919':'2026-10-10', 'canvas-file-14051147':'2026-10-13',
  'canvas-file-14116659':'2026-10-20', 'canvas-file-14187426':'2026-10-27',
  'canvas-file-14253945':'2026-11-03', 'canvas-file-14324703':'2026-11-10',
  'canvas-file-14386696':'2026-11-17', 'canvas-file-14386701':'2026-11-17',
  'canvas-file-14186515':'2026-10-27', 'canvas-file-14309601':'2026-11-09',
  'canvas-file-14309602':'2026-11-09', 'canvas-assignment-435875':'2026-10-27',
  'canvas-assignment-438617':'2026-11-09', 'classroom-task-blog-intro':'2026-09-22',
  'classroom-task-ai-gui':'2026-09-29', 'classroom-task-agent-team':'2026-10-10',
  'classroom-task-requirements-elicitation':'2026-10-20', 'classroom-task-semester-project':'2026-10-20'
};
const shanghai = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Shanghai'});

export function shelfTone(category) { return tones[category] ?? tones['其他']; }

export function shelfDate(item) {
  for (const value of [item.date, item.updatedAt, item.createdAt, item.importedAt]) {
    if (typeof value !== 'string') continue;
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
    if (Number.isFinite(Date.parse(value))) return shanghai.format(new Date(value));
  }
  return catalogDates[item.id] || /^(\d{4}-\d{2}-\d{2})\b/.exec(item.title || item.label || '')?.[1] || '';
}
export function newestFirst(a,b) { return shelfDate(b).localeCompare(shelfDate(a)); }
