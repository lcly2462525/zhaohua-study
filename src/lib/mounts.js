export const localCanvas = import.meta.env?.DEV && import.meta.env.MODE === 'night';
export const readable = ['pdf', 'txt', 'md', 'docx', 'pptx'];
export const limit = 25 * 1024 * 1024;
export const identity = (session) =>
  session?.username ? 'user.' + encodeURIComponent(session.username) : 'guest';
export const keyFor = (owner, course, key) => 'v2.' + JSON.stringify([owner, course, key]);

export function describe(file) {
  const label = file.label;
  const category = /大纲|课程说明|课程介绍|syllabus|course outline/i.test(label)
    ? '课程大纲'
    : /试卷|往年卷|真题|past paper/i.test(label)
      ? '往年卷'
      : /教材|教科书|textbook/i.test(label)
        ? '教材'
        : /作业|练习|assignment|homework/i.test(label)
          ? '作业与练习'
          : /笔记|note/i.test(label)
            ? '课堂笔记'
            : /字幕|转录|课堂文字|transcript|^\d{4}-\d\d-\d\d_.+第\d+节\.txt$/i.test(label)
              ? '课堂文字'
              : '课件';
  return { ...file, category };
}

export async function canvas(token, path = '', signal) {
  if (!localCanvas || !token) throw Error('请在本机登录书库后再连接 Canvas。');
  const r = await fetch('/_night/' + path, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token },
    signal,
    cache: 'no-store',
    redirect: 'error',
  });
  if (!r.ok) throw Error(await r.text());
  return r.headers.get('Content-Type') === 'application/pdf' ? r.blob() : r.json();
}

// Linked files stay at the source. Only explicit copies, personal notes and study excerpts live here.
export function mounts(owner, transform) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('night.catalog', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('catalog');
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(Error('请关闭其他夜读标签页后重试。'));
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction('catalog', transform ? 'readwrite' : 'readonly');
      const store = tx.objectStore('catalog'),
        read = store.get(owner);
      let result, failure;
      read.onsuccess = () => {
        const previous = read.result || [];
        try {
          result = transform ? transform(previous) : previous;
          if (transform) store.put(result, owner);
        } catch (e) {
          failure = e;
          tx.abort();
        }
      };
      tx.oncomplete = () => {
        db.close();
        resolve(result);
      };
      tx.onabort = () => {
        db.close();
        reject(
          failure ||
            (tx.error?.name === 'QuotaExceededError'
              ? Error('浏览器空间不足，请改用关联文件夹。')
              : Error('浏览器无法保存目录')),
        );
      };
    };
  });
}

export async function scan(root) {
  if ((await root.requestPermission({ mode: 'read' })) !== 'granted') throw Error('请允许读取所选文件夹。');
  const books = [];
  async function visit(dir, prefix) {
    for await (const [name, entry] of dir.entries()) {
      if (name.startsWith('.') || name.startsWith('~$')) continue;
      if (entry.kind === 'directory') {
        await visit(entry, prefix + name + '/');
        continue;
      }
      const format = name.split('.').pop().toLowerCase();
      if (['txt', 'pdf', 'md'].includes(format))
        books.push(describe({ id: prefix + name, label: name, format }));
    }
  }
  await visit(root, '');
  return books.sort((a, b) => a.id.localeCompare(b.id, 'zh-CN', { numeric: true }));
}

export async function sourceFile(root, book) {
  let dir = root;
  const parts = book.id.split('/'),
    name = parts.pop();
  for (const part of parts) dir = await dir.getDirectoryHandle(part);
  const handle = await dir.getFileHandle(name);
  return handle.getFile();
}

export async function localFile(root, book) {
  const file = await sourceFile(root, book);
  if (file.size > limit) throw Error('文件超过 25 MB，请使用本机阅读器打开。');
  return book.format === 'pdf' ? file : { content: await file.text() };
}
