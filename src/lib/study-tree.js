import { limit, readable } from './mounts.js';

export function studyTree(books) {
  const branches = new Map();
  for (const book of books) {
    const folder = String(book.sourcePath || book.id).split('/').slice(0, -1).join(' / ');
    const topic = folder || book.category;
    if (!branches.has(topic)) branches.set(topic, []);
    branches.get(topic).push(book);
  }
  return Array.from(branches, ([topic, items]) => ({ topic, items }));
}

export function reviewQueue(books, marks) {
  return books
    .filter((b) => !b.locked && !(b.size > limit) && readable.includes(b.format))
    .sort((a, b) => rank(a) - rank(b));
  function rank(b) {
    return marks.get(b.id) === 'again' ? 0 : marks.get(b.id) === 'done' ? 2 : 1;
  }
}

export function promptFor(book) {
  if (book.category === '作业与练习' || book.category === '往年卷')
    return '选一道题，先说出已知条件和解题步骤。哪一步最容易出错？';
  if (book.category === '课堂文字' || book.category === '课堂笔记')
    return '老师举了什么例子？它支持了哪个观点？';
  return '这份资料的核心观点是什么？请用自己的例子解释，再找一处原文核对。';
}
