import { promptFor, reviewQueue, studyTree } from './study-tree.js';
import { buildPlan } from '../data/study.js';

export function learningItems(books) {
  return reviewQueue(books, new Map()).flatMap((book) => {
    const concepts = book.index?.concepts;
    if (!concepts?.length)
      return [{ id: book.id, book, title: book.label, question: promptFor(book), index: -1 }];
    return concepts.map((c, index) => ({
      ...c,
      index,
      book,
      id: JSON.stringify([book.id, book.index.hash, c.page, c.title]),
    }));
  });
}

export function courseTree(course, items) {
  const nodes = new Map();
  function add(id, name, parent, tone, extra = {}) {
    const node = { id, name, parent, tone, children: [], ...extra };
    nodes.set(id, node);
    nodes.get(parent)?.children.push(id);
    return node;
  }
  add('course', course.title, null, 'sage');
  const points = new Map();
  for (const item of items) {
    if (!points.has(item.book.id)) points.set(item.book.id, []);
    points.get(item.book.id).push(item);
  }
  studyTree(course.books).forEach(({ topic, items: books }, i) => {
    const group = add('group:' + topic, topic, 'course', ['sage', 'blue', 'amber'][i % 3]);
    for (const book of books) {
      const file = add(
        'file:' + book.id,
        book.label.replace(/\.(md|txt|pdf)$/i, ''),
        group.id,
        group.tone,
        { book },
      );
      for (const item of points.get(book.id) || []) {
        if (item.index === -1) file.item = item;
        else add('point:' + item.id, item.title, file.id, group.tone, { book, item });
      }
    }
  });
  return nodes;
}

export function reviewPlan(items, marks, start, target, minutes = 50, usedToday = 0) {
  const pending = items.filter((item) => marks.get(item.id) !== 'done');
  const misses = Object.fromEntries(
    pending.map((item) => [item.id, marks.get(item.id) === 'again' ? 1 : 0]),
  );
  // Reserve today's used time so completing an item won't refill the same slot.
  const planned = target ? buildPlan(start, target, minutes, misses, pending, usedToday) : [];
  const dates = new Map(planned.map((p) => [p.topic, p.date]));
  const rows = pending
    .sort((a, b) => misses[b.id] - misses[a.id])
    .map((item) => ({ item, date: dates.get(item.id) }));
  return { rows, overflow: target ? rows.length - planned.length : 0 };
}

export function itemParams(item) {
  return { item: item.book.id, concept: item.index, page: item.page || 1 };
}
