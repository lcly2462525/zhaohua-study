export function groupFinanceNotes(books) {
  const days = new Map();
  for (const book of books) {
    if (!days.has(book.date)) days.set(book.date, {date: book.date, lessons: [], guides: []});
    const day = days.get(book.date);
    if (book.noteRole === 'day-guide') day.guides.push(book);
    else day.lessons.push(book);
  }
  for (const day of days.values()) day.lessons.sort((a, b) => a.period - b.period);
  return [...days.values()].sort((a, b) => b.date.localeCompare(a.date));
}
