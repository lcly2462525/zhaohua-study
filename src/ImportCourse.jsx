import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronRight,
  FolderOpen,
  GraduationCap,
  NotebookPen,
  School,
  MessagesSquare,
} from 'lucide-react';
import { Button } from './components/ui/button';
import ReadingSelect from './components/ui/reading-select';
import { canvas, describe, localCanvas, scan } from './lib/mounts';
import {
  canIndex,
  categoriesOf,
  compareCatalog,
  copyFiles,
  defaultOrder,
  indexSelected,
  linkedMetadata,
  sourceName,
  webLink,
} from './lib/index-course';
import { demoCourse } from './lib/demo-courses';
import DemoConnect from './DemoConnect';

const groups = [
  '课程大纲',
  '课件',
  '课堂笔记',
  '课堂文字',
  '作业与练习',
  '往年卷',
  '教材',
  '外部参考',
  '其他',
];
function SourceOption({ icon: Icon, title, hint, ...props }) {
  return (
    <button type="button" className="source-option" {...props}>
      <Icon strokeWidth={1.45} />
      <span>
        <strong>{title}</strong>
        <small>{hint}</small>
      </span>
      <ChevronRight size={16} />
    </button>
  );
}

export function CourseList({ list, onImport, session, library }) {
  const [choices, setChoices] = useState(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function chooseCanvas() {
    setBusy(true);
    setError('');
    try {
      setChoices(await canvas(session.token));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-title">
        <div>
          <p>{session?.username || '访客'} · 当前浏览器</p>
          <h1>我的课程</h1>
        </div>
      </div>
      {list.map((c) => (
        <a key={c.id} className="source-option course-entry" href={'#mount/' + c.id}>
          <BookOpen />
          <span>
            <strong>{c.title}</strong>
            <small>
              {sourceName(c)} · {c.books.length} 份资料{c.target ? ' · ' + c.target : ''}
            </small>
          </span>
          <ChevronRight size={16} />
        </a>
      ))}
      <section className="mount-options">
        <h2>添加课程</h2>
        <p>课程与学习记录保存在此浏览器，访客与登录账号各自独立。清除站点数据会移除本机记录。</p>
        <SourceOption
          icon={School}
          title="从 Canvas 导入"
          hint="在交大 Canvas 勾选课件，或导入下载的 ZIP。无需绑定校园账号"
          onClick={() => {
            location.hash = 'mount?canvas=1';
          }}
        />
        <SourceOption
          icon={MessagesSquare}
          title="导入课堂文字"
          hint="从课堂实录收录语音文字，或按日期选择 Course Buddy 的整学期归档"
          onClick={() => {
            location.hash = 'mount?captions=1';
          }}
        />
        {window.showDirectoryPicker && (
          <SourceOption
            icon={FolderOpen}
            title="关联课程文件夹"
            hint="原件留在原处，支持子目录和增量更新"
            onClick={() => onImport('folder')}
          />
        )}
        <SourceOption
          icon={NotebookPen}
          title="手动创建课程"
          hint="选择文件、ZIP，或直接添加笔记和链接"
          onClick={() => onImport('manual')}
        />
        {localCanvas && library && (
          <SourceOption
            icon={School}
            title={busy ? '正在查询…' : '本机直连 Canvas'}
            hint="使用本机已有的只读授权，先获取文件目录"
            disabled={busy}
            onClick={chooseCanvas}
          />
        )}
        {error && <p role="alert">{error}</p>}
        {choices?.map((c) => (
          <button className="source-option" key={c.id} onClick={() => onImport('canvas', c)}>
            <BookOpen />
            {c.title}
            <ChevronRight />
          </button>
        ))}
        {choices?.length === 0 && <p>没有可导入的在修课程。</p>}
        <SourceOption
          icon={GraduationCap}
          title="体验模拟授权"
          hint="使用虚构身份和示例课程，无需输入学校账号"
          onClick={() => onImport('demo')}
        />
        {localCanvas && !library && (
          <p>
            本机直连仅向书库所有者开放，访客可使用上方「从 Canvas 导入」。
            {!session && (
              <a className="more" href="#account/login">
                登录夜读 →
              </a>
            )}
          </p>
        )}
        {!window.showDirectoryPicker && <p>当前浏览器可手动添加文件。关联文件夹请用桌面 Chrome 或 Edge。</p>}
      </section>
    </>
  );
}

export async function prepareCourse(mode, list, existing, choice, token) {
  let course = existing;
  if (mode === 'folder') {
    const root = await window.showDirectoryPicker({ mode: 'read' });
    for (const c of list) if (c.root && (await root.isSameEntry(c.root))) course = c;
    course = { ...course, root, id: course?.id || crypto.randomUUID(), title: course?.title || root.name };
  } else if (mode === 'canvas') {
    course = { id: 'canvas-' + choice.id, title: choice.title, source: choice.id };
  } else if (mode === 'manual') return { id: crypto.randomUUID(), title: '', books: [] };
  if (course.demo) return demoCourse(course.id, 2);
  if (course.root) {
    const books = await scan(course.root);
    course = { ...course, books: await linkedMetadata(course.root, books) };
  } else if (course.source) {
    course = { ...course, books: (await canvas(token, course.source)).map(describe) };
  }
  if (!course.books.length && (course.root || course.source))
    throw Error('未找到可导入资料。原有目录已保留。');
  return course;
}

function ManualSources({ course, update, working, run, workingDraft }) {
  const [note, setNote] = useState(''),
    [label, setLabel] = useState(''),
    [url, setUrl] = useState('');
  useEffect(() => {
    workingDraft.current = !!(note.trim() || url.trim());
  }, [note, url, workingDraft]);
  const [message, setMessage] = useState('');
  async function add(files) {
    const { files: expanded, skipped } = await (await import('./lib/zip-import')).unpackFiles(files);
    const { books, duplicates } = await copyFiles(course.books, expanded);
    update(books);
    setMessage(
      '新增 ' +
        (books.length - course.books.length) +
        ' 份，跳过 ' +
        duplicates +
        ' 份重复文件。' +
        (skipped ? '另有 ' + skipped + ' 份格式或大小不支持。' : ''),
    );
  }
  function append() {
    const link = url.trim();
    const data = link
      ? { href: webLink(link), format: 'link', category: '外部参考' }
      : { content: note.trim(), format: 'md', category: '课堂笔记' };
    const book = {
      id: crypto.randomUUID(),
      label: label.trim() || (link ? new URL(link).hostname : '课堂笔记'),
      ...data,
    };
    update([...course.books, book]);
    setNote('');
    setLabel('');
    setUrl('');
  }
  return (
    <section className="manual-input">
      <label className="field">
        在当前浏览器保存文件副本
        <input
          type="file"
          multiple
          accept=".txt,.md,.pdf,.docx,.pptx,.zip"
          disabled={working}
          onChange={(e) => {
            const files = [...e.target.files];
            e.target.value = '';
            run(() => add(files));
          }}
        />
      </label>
      <small>支持 ZIP、PDF、MD、TXT 和 DOCX、PPTX 原件。单份 25 MB，每批 100 MB。重复内容自动跳过。</small>
      {message && <p role="status">{message}</p>}
      <details>
        <summary>写笔记或收录链接</summary>
        <input
          aria-label="资料名称"
          placeholder="资料名称"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <textarea
          aria-label="笔记正文"
          placeholder="粘贴课堂笔记，支持 Markdown"
          disabled={!!url}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <input
          aria-label="资料链接"
          type="url"
          placeholder="或粘贴 https:// 链接"
          disabled={!!note}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <Button
          variant="outline"
          disabled={working || !(note.trim() || url.trim())}
          onClick={() => run(append)}
        >
          加入目录
        </Button>
      </details>
    </section>
  );
}

export function ImportCourse({ draft, previous, onSave, onCancel, token }) {
  const diff = React.useMemo(() => compareCatalog(previous, draft), [previous, draft]);
  const [course, setCourse] = useState(diff.course);
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [progress, setProgress] = useState('');
  const [selected, setSelected] = useState(
    () =>
      new Set(
        course.source
          ? []
          : course.books
              .filter((b) => canIndex(b) && !b.index)
              .sort(defaultOrder)
              .slice(0, 12)
              .map((b) => b.id),
      ),
  );
  const controller = useRef(),
    workingDraft = useRef(false);
  useEffect(() => () => controller.current?.abort(), []);
  async function run(fn) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      if (e.name !== 'AbortError') setError(e.message);
    } finally {
      setBusy(false);
      setProgress('');
    }
  }
  function update(books) {
    setCourse({ ...course, books });
    const ids = new Set(course.books.map((b) => b.id));
    setSelected(
      new Set([
        ...selected,
        ...books
          .filter((b) => !ids.has(b.id) && canIndex(b))
          .slice(0, Math.max(0, 12 - selected.size))
          .map((b) => b.id),
      ]),
    );
  }
  function editGroup(id, category) {
    setCourse({ ...course, books: course.books.map((b) => (b.id === id ? { ...b, category } : b)) });
  }
  async function save() {
    if (workingDraft.current) throw Error('笔记或链接尚未加入目录，请先点击「加入目录」。');
    if (!course.title.trim()) throw Error('请填写课程名称。');
    const task = new AbortController();
    controller.current = task;
    const result = await indexSelected(course, selected, {
      token,
      signal: task.signal,
      progress: (n, label) => setProgress(n + ' / ' + selected.size + '　' + label),
    });
    if (!task.signal.aborted)
      await onSave({ ...result, title: course.title.trim(), categories: categoriesOf(result.books) });
  }
  const manual = !course.root && !course.source && !course.demo;
  const eligible = course.books.filter(canIndex);
  const priorIds = new Set(previous?.books.map((b) => b.id));
  const changes = new Set(diff.changed.map((b) => b.id));
  return (
    <section className="import-course">
      <div className="page-title">
        <div>
          <p>{sourceName(course)} · 仅此浏览器</p>
          <h1>{previous ? '更新课程' : '确认导入'}</h1>
        </div>
      </div>
      <fieldset disabled={busy}>
        <label className="field">
          课程名称
          <input
            value={course.title}
            maxLength={120}
            placeholder={course.fromCanvasFiles ? '请输入 Canvas 课程名称，例如 数理金融' : '例如 西方艺术史'}
            onChange={(e) => setCourse({ ...course, title: e.target.value })}
          />
        </label>
        {manual && (
          <ManualSources
            course={course}
            workingDraft={workingDraft}
            update={update}
            run={run}
            working={busy}
          />
        )}
        {previous && !manual && (
          <p>
            新增 {diff.added.length} 份 · 变化 {diff.changed.length} 份 · 移出 {diff.removed.length} 份
          </p>
        )}
        {diff.removed.length > 0 && (
          <details>
            <summary>查看将移出的资料</summary>
            {diff.removed.map((b) => (
              <p key={b.id}>{b.label}</p>
            ))}
          </details>
        )}
        {!!course.books.length && (
          <>
            <h2>资料目录 · {course.books.length}</h2>
            <p>
              {course.source ? '只下载勾选的文件进行分析。' : '勾选要分析的文件，首次默认最多 12 份。'}
              夜读在浏览器提取知识点和考核线索，保存短摘录。未勾选的原有索引会保留。
            </p>
            <div className="mount-actions">
              <span>分析 {selected.size} 份</span>
              <button onClick={() => setSelected(new Set(eligible.map((b) => b.id)))}>全选可分析</button>
              <button onClick={() => setSelected(new Set())}>{manual ? '取消全选' : '只导入目录'}</button>
            </div>
            <div className="import-list">
              {course.books.map((b) => (
                <div className="import-row" key={b.id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={selected.has(b.id)}
                      disabled={!canIndex(b)}
                      onChange={(e) => {
                        const ids = new Set(selected);
                        if (e.target.checked) ids.add(b.id);
                        else ids.delete(b.id);
                        setSelected(ids);
                      }}
                    />
                    <span>
                      {b.label}
                      <small>
                        {b.locked
                          ? '待开放'
                          : !canIndex(b)
                            ? b.file
                              ? b.format.toUpperCase() + ' · 可下载原件'
                              : '仅收录目录'
                            : b.index
                              ? '已分析'
                              : b.format.toUpperCase()}
                        {changes.has(b.id) ? ' · 有变化' : previous && !priorIds.has(b.id) ? ' · 新增' : ''}
                        {String(b.sourcePath || b.id).includes('/') &&
                          ' · ' + (b.sourcePath || b.id).split('/').slice(0, -1).join(' / ')}
                      </small>
                    </span>
                  </label>
                  <ReadingSelect
                    value={b.category}
                    onValueChange={(c) => editGroup(b.id, c)}
                    label={'分类 ' + b.label}
                    options={[...new Set([...groups, b.category])].map((x) => [x, x])}
                  />
                  {manual && (
                    <button
                      className="remove-source"
                      aria-label={'移除 ' + b.label}
                      onClick={() => {
                        update(course.books.filter((x) => x !== b));
                        const next = new Set(selected);
                        next.delete(b.id);
                        setSelected(next);
                      }}
                    >
                      移除
                    </button>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="import-footer">
        {busy ? (
          <>
            <span role="status">{progress || '正在整理文件…'}</span>
            {progress && (
              <Button variant="outline" onClick={() => controller.current?.abort()}>
                停止分析
              </Button>
            )}
          </>
        ) : (
          <>
            <Button variant="outline" onClick={onCancel}>
              取消
            </Button>
            <Button onClick={() => run(save)}>
              {previous
                ? '保存更新'
                : !course.books.length
                  ? '创建课程'
                  : selected.size
                    ? '整理并导入'
                    : '确认导入'}
            </Button>
          </>
        )}
      </div>
    </section>
  );
}

export function DemoImport({ list, onCancel, onPreview }) {
  return (
    <DemoConnect
      onCancel={onCancel}
      onImport={(course) => {
        const prev = list.find((c) => c.id === course.id);
        const selected = prev?.version === 2 ? demoCourse(course.id, 2) : course;
        onPreview({ ...selected, disconnected: false });
      }}
    />
  );
}
