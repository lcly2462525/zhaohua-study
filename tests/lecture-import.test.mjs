import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFiles, readSource } from '../src/lib/index-course.js';
import { inspectTranscript, transcriptDays } from '../src/lib/transcripts.js';
import { parseTimedLines, timeSections } from '../src/lib/time-lines.js';

test('旧归档时间重新起算，三段原句和同秒内容按文件顺序保留', async () => {
  const text = '[00:00:04] 甲\n[00:05:00] 乙\n[00:00:00] 丙\n[00:00:00] 丁\n[00:45:30] 戊\n[00:01:03] 己';
  const file = new File([text], '2026-09-15_第一讲.txt');
  const { books } = await copyFiles([], [file]);
  assert.equal(books[0].category, '课堂文字');
  assert.equal(books[0].transcript.parts, 3);
  assert.equal(books[0].transcript.count, 6);
  assert.deepEqual(timeSections(parseTimedLines(text)), [0, 2, 5]);
  assert.equal((await readSource({}, books[0])).content, text);
  assert.equal((await copyFiles(books, [file])).duplicates, 1);
});

test('扩展与逐句时间稿按日期和节次排列，保留来源差异，不把普通 TXT 归为课堂文字', async () => {
  const rows = [];
  for (const name of [
    '2026-12-21 第8节 课堂文字（网页合并段）.txt',
    '2026-12-21_课程甲 2026-12-21 12_50 第6节.txt',
    '2026-11-16 第8节 课堂文字（网页合并段）.txt',
  ]) {
    const file = new File(['[00:00:01] 甲\n[00:00:06] 乙'], name);
    rows.push({ file, info: await inspectTranscript(file) });
  }
  assert.equal(rows[0].info.merged, true);
  assert.equal(rows[1].info.title, '课程甲');
  const days = transcriptDays(rows);
  assert.equal(days.length, 2);
  assert.equal(days[0].day, '2026-11-16');
  assert.equal(await inspectTranscript(new File(['文字'], '笔记.txt')), null);
  assert.deepEqual(
    days[1].items.map((i) => i.info.period),
    ['第6节', '第8节'],
  );
});

test('分析不会把时间标签误当作名词，摘要仍能回到对应字幕行', async () => {
  const { indexSource } = await import('../src/lib/index-course.js');
  const { quoteRow } = await import('../src/lib/time-lines.js');
  const text = '[00:00:04] 大家好。\n[00:05:00] 透视是将三维空间描绘在平面上的方法。';
  const { books } = await copyFiles([], [new File([text], '一节课.txt')]);
  const book = await indexSource({}, books[0]);
  assert.equal(book.index.concepts[0].title, '透视');
  assert.equal(quoteRow(parseTimedLines(text), book.index.concepts[0].quote), 1);
});
