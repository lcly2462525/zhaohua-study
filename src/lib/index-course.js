import { inspectTranscript } from './transcripts.js';
import { extractStudy } from './extract-study.js';
import { canvas, describe, limit, localFile, sourceFile } from './mounts.js';

export const sourceName = (c) =>
  c.demo
    ? '模拟校园'
    : c.root
      ? '本机文件夹'
      : c.source
        ? 'Canvas'
        : c.fromLectures
          ? '课堂文字'
          : c.canvasWebId || c.fromCanvasFiles
            ? 'Canvas 文件'
            : '手动创建';
export const canIndex = (b) => !b.locked && !(b.size > limit) && ['pdf', 'md', 'txt'].includes(b.format);
export const defaultOrder = (a, b) => Number(b.category === '课程大纲') - Number(a.category === '课程大纲');
export const categoriesOf = (books) => [...new Set(books.map((b) => b.category))];
export function webLink(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw Error('请输入包含 https:// 或 http:// 的完整网址。');
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password)
    throw Error('请使用不含登录信息的 HTTP 或 HTTPS 链接。');
  return url.href;
}

export async function readSource(course, book, token, signal) {
  if (book.locked || book.size > limit) throw Error('当前资料无法读取。');
  if (book.file) {
    if (['docx', 'pptx'].includes(book.format)) return { needsPdf: true };
    if (book.format === 'pdf') return book.file.slice(0, book.file.size, 'application/pdf');
    return { content: await book.file.text() };
  }
  if (typeof book.content === 'string') return { content: book.content };
  if (course.root) return localFile(course.root, book);
  if (course.source) return canvas(token, course.source + '/' + book.id, signal);
  throw Error('未找到原件。');
}

// A linked folder stores metadata, not the file body. File handles are resolved only during refresh or reading.
export async function linkedMetadata(root, entries) {
  const result = [];
  for (const book of entries) {
    const { lastModified, size } = await sourceFile(root, book);
    result.push({ ...book, size, updatedAt: new Date(lastModified).toISOString() });
  }
  return result;
}
export async function digest(data) {
  const bytes = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(bytes), (x) => x.toString(16).padStart(2, '0')).join('');
}

export async function copyFiles(existing, files) {
  const known = new Set(existing.map((b) => b.digest).filter(Boolean));
  const next = [...existing];
  let duplicates = 0;
  for (const file of files) {
    const format = file.name.split('.').pop().toLowerCase();
    if (!['pdf', 'md', 'txt', 'docx', 'pptx'].includes(format) || !file.size || file.size > limit)
      throw Error(file.name + ' 无法导入。请选非空的 PDF、Markdown、TXT、DOCX 或 PPTX，每份不超过 25 MB。');
    const hash = await digest(await file.arrayBuffer());
    if (known.has(hash)) {
      duplicates++;
      continue;
    }
    known.add(hash);
    const label = next.some((b) => b.label === file.name)
      ? file.name.replace(/(\.[^.]+)$/, ' · ' + hash.slice(0, 6) + '$1')
      : file.name;
    const transcript = await inspectTranscript(file);
    const book = describe({
      id: 'copy-' + hash,
      label,
      file,
      sourcePath: file.sourcePath || file.name,
      format,
      size: file.size,
      digest: hash,
      updatedAt: new Date(file.lastModified).toISOString(),
    });
    next.push(transcript ? { ...book, category: '课堂文字', transcript } : book);
  }
  return { books: next, duplicates };
}

function unchanged(a, b) {
  return (
    a.label === b.label &&
    a.format === b.format &&
    a.locked === b.locked &&
    a.size === b.size &&
    a.updatedAt === b.updatedAt &&
    a.content === b.content &&
    a.digest === b.digest &&
    a.href === b.href
  );
}

export function compareCatalog(before, after) {
  const old = new Map((before?.books || []).map((b) => [b.id, b]));
  const added = [],
    changed = [];
  const books = after.books.map((book) => {
    const prior = old.get(book.id);
    old.delete(book.id);
    if (!prior) {
      added.push(book);
      return book;
    }
    if (unchanged(prior, book)) return prior;
    changed.push(book);
    return { ...book, category: prior.category, index: undefined, indexError: undefined };
  });
  return {
    added,
    changed,
    removed: [...old.values()],
    course: {
      ...before,
      ...after,
      books,
      title: before?.title || after.title,
      categories: categoriesOf(books),
    },
  };
}

async function extractPdf(data, signal) {
  const [pdf, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdf.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdf.getDocument({ data, isEvalSupported: false, stopAtErrors: true });
  // PDF.js rejects password-protected files without a password callback. Keep the original readable.
  const pages = [];
  const cancel = () => {
    void task.destroy();
  };
  signal?.addEventListener('abort', cancel, { once: true });
  try {
    const doc = await task.promise;
    const total = doc.numPages;
    let length = 0;
    for (let page = 1; page <= Math.min(total, 150) && length < 600000; page++) {
      signal?.throwIfAborted();
      const p = await doc.getPage(page);
      const content = await p.getTextContent();
      const text = content.items.map((i) => (i.str || '') + (i.hasEOL ? '\n' : '')).join('');
      length += text.length;
      pages.push({ page, text });
      p.cleanup();
    }
    return { pages, total };
  } finally {
    signal?.removeEventListener('abort', cancel);
    await task.destroy();
  }
}

export async function indexSource(course, book, token, signal) {
  const value = await readSource(course, book, token, signal);
  signal?.throwIfAborted();
  const data = value instanceof Blob ? await value.arrayBuffer() : new TextEncoder().encode(value.content);
  const hash = await digest(data);
  if (book.index?.hash === hash) return { ...book, indexError: undefined };
  const { pages, total } =
    value instanceof Blob
      ? await extractPdf(data, signal)
      : { pages: [{ page: 1, text: value.content.slice(0, 600000) }], total: 1 };
  const partial = pages.length < total || Boolean(value.content?.length > 600000);
  const analysis = extractStudy(pages);
  const empty = !pages.some((p) => p.text.trim());
  return {
    ...book,
    pages: value instanceof Blob ? total : undefined,
    indexError: undefined,
    index: { ...analysis, hash, partial, processed: pages.length, empty },
  };
}

export async function indexSelected(course, selection, { token, signal, progress } = {}) {
  const books = [];
  let count = 0;
  for (const book of course.books) {
    if (!selection.has(book.id) || !canIndex(book)) {
      books.push(book);
      continue;
    }
    signal?.throwIfAborted();
    progress?.(++count, book.label);
    try {
      books.push(await indexSource(course, book, token, signal));
    } catch (e) {
      signal?.throwIfAborted();
      books.push({
        ...book,
        indexError: '未能提取，请核对权限或原件格式。' + (book.index ? ' 当前显示上次摘录。' : ''),
      });
    }
  }
  signal?.throwIfAborted();
  return { ...course, books };
}
