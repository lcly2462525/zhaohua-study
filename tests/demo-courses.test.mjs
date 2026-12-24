import test from 'node:test';
import assert from 'node:assert/strict';
import { extractStudy } from '../src/lib/extract-study.js';
import { demoChoices, demoCourse } from '../src/lib/demo-courses.js';

test('模拟课表只导入所选课程，更新仅追加一份资料', () => {
  assert.equal(new Set(demoChoices.map((c) => c.id)).size, 2);
  for (const choice of demoChoices) {
    const original = demoCourse(choice.id);
    const updated = demoCourse(choice.id, 2);
    assert.equal(original.title, choice.title);
    assert.equal(original.demo, true);
    assert.equal(original.books.length, choice.count);
    assert.equal(updated.books.length, original.books.length + 1);
    assert.deepEqual(updated.books.slice(0, -1), original.books);
    assert.equal(new Set(updated.books.map((b) => b.id)).size, updated.books.length);
    assert.ok(
      original.books.every(
        (b) => b.format === 'md' && b.content.startsWith('# ') && b.content.includes('## '),
      ),
    );
    assert.match(original.books[0].content, /占 \d+%/);
    assert.match(original.books[0].content, /截止时间/);
    original.books[0].content = '';
    assert.deepEqual(demoCourse(choice.id, 2), updated);
  }
  assert.throws(() => demoCourse('finance'));
  assert.throws(() => demoCourse('demo-art', 3));
});

test('模拟课件经本地正文分析后均可回查，考核与日期来自大纲', () => {
  for (const choice of demoChoices) {
    const results = demoCourse(choice.id, 2).books.map((book) => {
      const result = extractStudy([{ page: 1, text: book.content }]);
      assert.ok(result.concepts.length > 0);
      for (const point of result.concepts) assert.ok(book.content.includes(point.quote));
      return result;
    });
    assert.equal(results[0].assessments.length, 1);
    assert.equal(results[0].dates.length, 1);
    assert.ok(results.slice(1).every((r) => !r.dates.length && !r.assessments.length));
  }
});
