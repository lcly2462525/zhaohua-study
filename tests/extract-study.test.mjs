import test from 'node:test';
import assert from 'node:assert/strict';
import { extractStudy } from '../src/lib/extract-study.js';

test('保留来源页，支持中英定义、Markdown 章节和 PDF 分行标题', () => {
  const { concepts } = extractStudy([
    {
      page: 2,
      text: '# 诗歌鉴赏\n## 意象\n月亮在这首诗里寄托了思念。\n## 修辞\n比喻是指借相似的事物说明事理。',
    },
    { page: 5, text: 'Metaphor is a comparison between two things.\nPage 5 of 10' },
    { page: 8, text: '古典诗歌\n音节变化带来不同的阅读节奏。' },
  ]);
  assert.deepEqual(
    concepts.map((c) => [c.title, c.page]),
    [
      ['意象', 2],
      ['比喻', 2],
      ['Metaphor', 5],
      ['古典诗歌', 8],
    ],
  );
  assert.equal(concepts[0].quote, '月亮在这首诗里寄托了思念。');
  for (const c of concepts) assert.ok(c.question.includes(c.title));
});

test('考核线索与日期必须有上下文，缺年或无效日期不推断，矛盾线索分开保留', () => {
  const { assessments, dates } = extractStudy([
    {
      page: 1,
      text: '课堂讨论占 20%，读图练习占 30%，期末论文占 50%。\n期末论文提交截止时间为 2027 年 1 月 6 日。',
    },
    { page: 2, text: 'Final exam\n40%\nDeadline: 2026-12-24\n截止 2027/02/29\n考试 1月5日' },
    { page: 3, text: '2025-12-12\n收益率为 20%。\n报告截止 2028.2.29' },
  ]);
  assert.deepEqual(
    assessments.map((a) => a.page),
    [1, 2],
  );
  assert.equal(assessments[1].text, 'Final exam 40%');
  assert.deepEqual(
    dates.map((d) => d.date),
    ['2027-01-06', '2026-12-24', '2028-02-29'],
  );
});

test('跳过代码、噪声与重复概念，限定单份文件的摘录长度和条数', () => {
  assert.deepEqual(
    extractStudy([
      { page: 1, text: '目 录\n~~~js\n考试截止 2026-12-31\n~~~\nPage 1 of 5\n© 2026 版权所有' },
    ]),
    { concepts: [], assessments: [], dates: [] },
  );
  const chunk = Array.from(
    { length: 60 },
    (_, i) => '主题' + i + '：' + '这是用于测试的原文'.repeat(60),
  ).join('\n');
  const { concepts } = extractStudy([
    { page: 1, text: chunk },
    { page: 2, text: chunk },
  ]);
  assert.equal(concepts.length, 24);
  assert.ok(concepts.every((c) => c.quote.length <= 142 && c.page === 1));
  assert.equal(
    extractStudy([
      { page: 1, text: '风险是指未来结果的不确定性。' },
      { page: 2, text: '风险是指未来结果的不确定性。' },
    ]).concepts.length,
    1,
  );
});

test('无句号的课件正文仍可与小节配对，缺少可靠术语时只做原句回忆', () => {
  const { concepts } = extractStudy([
    { page: 6, text: '## 固定收益\n债券的价格与收益率呈反向变动\n久期是指债券平均收款期限' },
    { page: 7, text: '在一首短诗里，月色能够串联起旅途和故乡两种空间。' },
  ]);
  assert.deepEqual(
    concepts.slice(0, 2).map((c) => c.title),
    ['固定收益', '久期'],
  );
  assert.match(concepts[2].question, /根据原文补全/);
});
