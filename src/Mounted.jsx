import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, RefreshCw, Trash2 } from 'lucide-react';
import { Button } from './components/ui/button';
import { AccountLink, useAccount } from './account';
import { CourseContext } from './courses';
import { identity, keyFor, mounts } from './lib/mounts';
import { sourceName } from './lib/index-course';
import { librarySuffix, readLibraryFilters } from './lib/library-filters';
import { MountedStudy } from './MountedStudy';
import { CourseList, DemoImport, ImportCourse, prepareCourse } from './ImportCourse';
import CanvasImport from './CanvasImport';
import Reader from './MountedReader';
import './mount.css';

const tabs = {
  overview: '课程总览',
  library: '课程资料',
  map: '思维导图',
  practice: '练习自检',
  plan: '复习安排',
};
function Shelf({ course, detail, params, LibraryView, save, edit }) {
  const cache = useRef(null);
  const [layout, setLayout] = useState('books');
  useEffect(() => {
    cache.current = null;
  }, [course.revision]);
  const { group, query } = readLibraryFilters(params, course.categories);
  const base = '#mount/' + course.id;
  const owner = identity(useAccount().session);
  const search = new URLSearchParams(params);
  const requested = search.get('view');
  const view = Object.hasOwn(tabs, requested) ? requested : detail || params ? 'library' : 'overview';
  const libraryUrl = (g, q) => base + (librarySuffix(g, q) || '?view=library');
  const back = view === 'library' ? libraryUrl(group, query) : base + '?' + params;
  const book = detail ? course.books.find((b) => encodeURIComponent(b.id) === detail) : null;
  const quote = book?.index?.concepts[Number(search.get('concept') ?? -1)]?.quote;
  function filters(g, q) {
    window.history.replaceState(null, '', libraryUrl(g, q));
    window.dispatchEvent(new Event('library-filters'));
  }
  return (
    <CourseContext.Provider value={course}>
      {!detail && (
        <nav aria-label="课程功能" className="mounted-tabs">
          {Object.entries(tabs).map(([key, label]) => (
            <a key={key} href={base + '?view=' + key} aria-current={key === view ? 'page' : undefined}>
              {label}
            </a>
          ))}
        </nav>
      )}
      {detail ? (
        <Reader
          cache={cache}
          key={detail}
          {...{ course, book, back, quote }}
          page={Number(search.get('page'))}
          backLabel={'返回' + (view === 'library' && group !== '全部' ? group : tabs[view])}
        />
      ) : view === 'library' ? (
        <LibraryView
          {...{ group, query, layout, setLayout }}
          saved={[]}
          mounted
          setGroup={(g) => filters(g, query)}
          setQuery={(q) => filters(group, q)}
        />
      ) : (
        <MountedStudy
          {...{ course, base, view, params, edit, save }}
          storageKey={keyFor(owner, course.id, 'checks')}
        />
      )}
    </CourseContext.Provider>
  );
}

export default function Mounted({ hash, LibraryView }) {
  const { session, library } = useAccount(),
    owner = identity(session);
  const [list, setList] = useState(null),
    [pending, setPending] = useState(false),
    [error, setError] = useState('');
  const [draft, setDraft] = useState(null);
  const [notice, setNotice] = useState('');
  const [path, params = ''] = hash.split('?'),
    [, id, detail] = path.split('/');
  const receive = new URLSearchParams(params).get('receive');
  const importing = !id && (hash === 'mount?canvas=1' || hash === 'mount?captions=1' || receive !== null);
  const course = list?.find((c) => c.id === id);
  const current = useRef(hash);
  current.current = hash;
  useEffect(() => {
    mounts(owner)
      .then(setList)
      .catch(() => setError('无法读取本机目录，请允许浏览器存储。'));
    return () => {
      current.current = null;
    };
  }, [owner]);
  useEffect(() => {
    setError('');
    setDraft(hash === 'mount?demo=1' ? 'demo' : null);
  }, [hash]);
  function preview(next, message = '') {
    setNotice(message);
    setError('');
    setDraft(next);
    window.scrollTo(0, 0);
  }
  async function start(mode, choice) {
    if (pending) return;
    if (mode === 'demo') {
      location.hash = 'mount?demo=1';
      return;
    }
    setPending(true);
    setError('');
    try {
      const next = await prepareCourse(mode, list, course, choice, session?.token);
      if (current.current === hash) preview(next);
    } catch (e) {
      if (e.name !== 'AbortError') setError(e.message || '无法读取，已保留旧目录。');
    } finally {
      setPending(false);
    }
  }
  async function save(item) {
    const next = {
      ...item,
      updated: new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }),
      revision: crypto.randomUUID(),
    };
    delete next.itemHref;
    const data = await mounts(owner, (all) => {
      const existing = all.find((c) => c.id === item.id);
      const loaded = list.find((c) => c.id === item.id);
      if (Boolean(existing) !== Boolean(loaded) || existing?.revision !== loaded?.revision)
        throw Error('另一页面已更新此课程，请刷新后再试。');
      return [next, ...all.filter((c) => c.id !== item.id)];
    });
    setList(data);
  }
  async function finish(item) {
    await save(item);
    if (current.current !== hash) return;
    preview(null);
    if (importing || hash === 'mount?demo=1') location.replace('#mount/' + item.id);
    else location.hash = 'mount/' + item.id;
  }
  async function remove() {
    if (!confirm('移除《' + course.title + '》及本机自评、笔记和文件副本？外部原件不会被删除。')) return;
    try {
      setList(await mounts(owner, (all) => all.filter((c) => c.id !== id)));
      try {
        const key = keyFor(owner, id, 'checks');
        localStorage.removeItem(key);
      } catch {}
      location.hash = 'mount';
    } catch {
      setError('未能移除，请刷新后重试。');
    }
  }
  const adapted = React.useMemo(
    () => course && { ...course, itemHref: (b) => '#mount/' + id + '/' + encodeURIComponent(b.id) },
    [course, id],
  );
  const edit = () => start(course?.disconnected ? 'demo' : 'edit');
  function cancel() {
    if (importing || hash === 'mount?demo=1') location.replace('#mount');
    preview(null);
  }
  async function disconnect() {
    try {
      await save({ ...course, disconnected: true });
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <main className="mount-shell">
      <header>
        {draft ? (
          <button className="more" onClick={cancel}>
            <ArrowLeft size={16} />
            取消并返回
          </button>
        ) : (
          <a className="more" href={id || importing ? '#mount' : '#home'}>
            <ArrowLeft size={16} />
            {id || importing ? '我的课程' : '首页'}
          </a>
        )}
        <AccountLink />
      </header>
      {error && <p role="alert">{error}</p>}
      {draft && notice && <p role="status">{notice}</p>}
      {pending && <p role="status">正在读取目录，原件仍在原处…</p>}
      {!list ? null : draft === 'demo' ? (
        <DemoImport list={list} onPreview={preview} onCancel={cancel} />
      ) : draft ? (
        <ImportCourse
          draft={draft}
          previous={list.find((c) => c.id === draft.id)}
          onCancel={cancel}
          onSave={finish}
          token={session?.token}
        />
      ) : importing ? (
        <CanvasImport
          key={hash}
          lectures={hash === 'mount?captions=1'}
          ticket={receive}
          list={list}
          onPreview={preview}
        />
      ) : id && !course ? (
        <p>
          当前身份下找不到这门课。
          <a className="more" href="#mount">
            返回我的课程
          </a>
        </p>
      ) : course ? (
        <>
          {!detail && (
            <div className="mount-actions">
              <span>
                {sourceName(course)} · {course.updated}
              </span>
              {course.demo && (
                <button className="more" onClick={course.disconnected ? () => start('demo') : disconnect}>
                  {course.disconnected ? '重新授权' : '断开模拟连接'}
                </button>
              )}
              {!course.disconnected && (
                <Button variant="ghost" disabled={pending} onClick={edit}>
                  <RefreshCw />
                  {course.demo
                    ? course.version === 2
                      ? '管理资料'
                      : '模拟更新'
                    : course.source || course.root
                      ? '更新目录'
                      : '添加或管理资料'}
                </Button>
              )}
              <Button
                variant="ghost"
                disabled={pending}
                title="移除这门课"
                aria-label="移除课程"
                onClick={remove}
              >
                <Trash2 />
              </Button>
            </div>
          )}
          <Shelf key={id} course={adapted} {...{ detail, params, LibraryView, save, edit }} />
        </>
      ) : (
        <CourseList {...{ list, session, library }} onImport={start} />
      )}
    </main>
  );
}
