import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clockLabel, matchingRows, parseTimedLines, quoteRow, timeGroups } from '../src/lib/time-lines.js';

test('课堂时间轴同时接受时分秒和分秒，重复时间及原句均保留', () => {
  const rows = parseTimedLines(
    '\uFEFF[00:01] 第一句\r\n[00:00:01] 第二句\r\n[00:01] 第一句\n[61:10] 课堂文字\n',
  );
  assert.deepEqual(rows, [
    { seconds: 1, text: '第一句' },
    { seconds: 1, text: '第二句' },
    { seconds: 1, text: '第一句' },
    { seconds: 3670, text: '课堂文字' },
  ]);
  assert.equal(clockLabel(rows[3].seconds), '01:01:10');
  assert.deepEqual(matchingRows(rows, '第一'), [0, 2]);
});

test('混合普通文字、缺句、无效时间和空文本一律保留原版阅读', () => {
  for (const text of [
    null,
    '',
    '\n',
    '课堂记录',
    '[00:10] 一句\n课后总结',
    '[00:10] 一句\n[00:11] ',
    '[00:60] 错误',
    '[01:65:10] 错误',
  ]) {
    assert.equal(parseTimedLines(text), null);
  }
});

test('千行来源按五或十分钟分组，跨页摘录定位保留时间，搜索按字面匹配', () => {
  const rows = parseTimedLines(
    Array.from({ length: 3000 }, (_, i) => {
      const text = i === 2489 || i === 2591 ? 'A+B [1] ... <b>保留</b>' : '语句 ' + i;
      return '[' + clockLabel(i) + '] ' + text;
    }).join('\n'),
  );
  assert.equal(rows.length, 3000);
  assert.deepEqual(
    timeGroups(rows, 5).map((x) => x.index),
    [0, 300, 600, 900, 1200, 1500, 1800, 2100, 2400, 2700],
  );
  assert.deepEqual(
    timeGroups(rows, 10).map((x) => x.index),
    [0, 600, 1200, 1800, 2400],
  );
  assert.deepEqual(matchingRows(rows, 'a+b [1]'), [2489, 2591]);
  assert.equal(quoteRow(rows, '[00:43:11] A+B [1]…'), 2591);
  assert.equal(quoteRow(rows, '…<b>保留</b>'), 2489);
  assert.equal(quoteRow(rows, ''), -1);
});
