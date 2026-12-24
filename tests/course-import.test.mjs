import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  copyFiles,
  compareCatalog,
  indexSelected,
  webLink,
  canIndex,
  linkedMetadata,
} from '../src/lib/index-course.js';
import { demoCourse } from '../src/lib/demo-courses.js';
import { learningItems, reviewPlan, courseTree } from '../src/lib/course-review.js';
import { treeLayout } from '../src/lib/tree-layout.js';

test('本机副本按内容去重，同名新内容独立保留，空文件和不受支持的类型拒绝', async () => {
  const first = new File(['note one'], 'notes.md');
  const second = new File(['note two'], 'notes.md');
  const { books, duplicates } = await copyFiles(
    [],
    [first, new File(['note one'], 'duplicate.txt'), second],
  );
  assert.equal(duplicates, 1);
  assert.equal(books.length, 2);
  assert.notEqual(books[0].label, books[1].label);
  assert.equal(await books[0].file.text(), 'note one');
  await assert.rejects(copyFiles(books, [new File([], 'blank.txt')]));
  await assert.rejects(copyFiles(books, [new File(['binary'], 'clip.mp4')]));
  assert.equal(books.length, 2);
});

test('只有勾选的本机文本被分析，禁止外链协议和含凭据的链接', async () => {
  const books = ['笔记.md', '课件.txt'].map((label, i) => ({
    id: String(i),
    format: i ? 'txt' : 'md',
    label,
    content: '公共物品是指消费上无法排除他人使用的物品。',
  }));
  const indexed = await indexSelected({ books }, new Set(['1']));
  assert.equal(indexed.books[0].index, undefined);
  assert.ok(indexed.books[1].index.concepts.length);
  assert.ok(!canIndex({ ...books[1], locked: true }));
  assert.equal(webLink('https://example.com/doc'), 'https://example.com/doc');
  for (const href of ['javascript:alert(0)', 'data:text/html,no', 'https://u:p@example.com', 'abc'])
    assert.throws(() => webLink(href));
});

test('只读文件夹只扫描元数据，文件变动时移除旧索引，取消不改原值', async () => {
  const file = {
    size: 900,
    lastModified: 100,
    text() {
      throw Error('不应读取正文');
    },
  };
  const root = { getFileHandle: async () => ({ getFile: async () => file }) };
  const [book] = await linkedMetadata(root, [{ id: 'a.md', format: 'md', label: 'a.md' }]);
  const old = { books: [{ ...book, index: { hash: 'first' } }, { id: 'gone' }] };
  const same = compareCatalog(old, { books: [book] });
  assert.equal(same.course.books[0].index.hash, 'first');
  assert.equal(same.removed.length, 1);
  const changed = compareCatalog(old, { books: [{ ...book, size: 950 }] });
  assert.equal(changed.changed.length, 1);
  assert.equal(changed.course.books[0].index, undefined);
  assert.equal(old.books[0].index.hash, 'first');
});

test('增量更新保留已确认信息和知识点标识，展开导图的每个叶子可定位到资料', async () => {
  const source = demoCourse('demo-art');
  const indexed = await indexSelected(source, new Set(source.books.map((b) => b.id)));
  const previous = { ...indexed, target: '2027-01-02', title: '自定名称' };
  const diff = compareCatalog(previous, demoCourse('demo-art', 2));
  assert.equal(diff.added.length, 1);
  assert.equal(diff.changed.length, 0);
  const { course } = diff;
  assert.equal(course.title, '自定名称');
  assert.equal(course.target, '2027-01-02');
  const items = learningItems(course.books);
  assert.equal(items[0].id, learningItems(previous.books)[0].id);
  const nodes = courseTree(course, items);
  const expanded = treeLayout(nodes, 'course', new Set(nodes.keys()));
  assert.equal(expanded.nodes.length, nodes.size);
  assert.equal(expanded.edges.length, nodes.size - 1);
  for (const { node } of expanded.nodes)
    if (!node.children.length) assert.ok(course.books.includes(node.book));
});

test('自评订正后不再安排，目标过近时不丢弃未排入的项目，无考试只列清单', () => {
  const items = ['a', 'b', 'c', 'd'].map((id) => ({ id }));
  const marks = new Map([
    ['a', 'done'],
    ['c', 'again'],
  ]);
  const start = '2026-12-24';
  const { rows, overflow } = reviewPlan(items, marks, start, '2026-12-25', 25);
  assert.equal(rows[0].item.id, 'c');
  assert.equal(rows[0].date, start);
  assert.equal(overflow, 2);
  marks.set('c', 'done');
  assert.deepEqual(
    reviewPlan(items, marks, start, '').rows.map((x) => x.item.id),
    ['b', 'd'],
  );
});

test('取消整理不产生半份新目录，读取失败单独标记', async () => {
  const course = { books: [{ id: 'broken', format: 'txt' }] };
  const c = new AbortController();
  c.abort();
  await assert.rejects(indexSelected(course, new Set(['broken']), { signal: c.signal }), {
    name: 'AbortError',
  });
  const updated = await indexSelected(course, new Set(['broken']));
  assert.ok(updated.books[0].indexError);
  assert.ok(!course.books[0].indexError);
});

import { readRecords, recordAnswer, updateDraft } from '../src/lib/review-records.js';
test('旧版自评迁移，切题不丢草稿，三次订正独立记录，完成后不挤占当天剩余时间', () => {
  let records = readRecords([
    ['a', 'again'],
    ['b', 'done'],
  ]);
  records = updateDraft(records, 'a', '我的理解', true);
  records = updateDraft(records, 'c', '另一个回答', false);
  assert.equal(records.get('a').draft.answer, '我的理解');
  for (let i = 0; i < 4; i++)
    records = recordAnswer(records, 'a', i === 3 ? 'done' : 'again', String(i), '2026-12-24');
  assert.equal(records.get('a').status, 'done');
  assert.deepEqual(
    records.get('a').attempts.map((x) => x.answer),
    ['3', '2', '1'],
  );
  assert.equal(records.get('c').draft.answer, '另一个回答');
  const { rows, overflow } = reviewPlan(
    [{ id: 'c' }, { id: 'd' }],
    new Map(),
    '2026-12-24',
    '2026-12-26',
    25,
    1,
  );
  assert.equal(rows[0].date, '2026-12-25');
  assert.equal(overflow, 1);
});
