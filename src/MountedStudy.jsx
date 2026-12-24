import React, { useCallback, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { CourseProfile } from './CourseProfile';
import ReadingCanvas from './ReadingCanvas';
import { treeLayout } from './lib/tree-layout';
import { courseTree, itemParams, learningItems, reviewPlan } from './lib/course-review';
import { dateInShanghai } from './data/study';
import { readRecords, recordAnswer, updateDraft } from './lib/review-records';
import { Button } from './components/ui/button';

function studyHref(base, view, item) {
  return base + '?' + new URLSearchParams({ view, ...itemParams(item) });
}
function Source({ course, view, item, book = item.book }) {
  const query = new URLSearchParams({ view, ...(item ? itemParams(item) : { item: book.id }) });
  return (
    <a className="school-source" href={course.itemHref(book) + '?' + query}>
      {book.label}
      {item?.page && book.format === 'pdf' ? ' · 第 ' + item.page + ' 页' : ''} ↗
    </a>
  );
}

function CourseMap({ course, items, base, selected, params }) {
  const nodes = useMemo(() => courseTree(course, items), [course, items]);
  const initial = selected?.index >= 0 ? 'point:' + selected.id : 'file:' + params.get('item');
  const [focus, setFocus] = useState(nodes.has(initial) ? initial : 'course');
  const branches = useMemo(
    () => [...nodes.values()].filter((n) => n.children.length).map((n) => n.id),
    [nodes],
  );
  const [open, setOpen] = useState(
    () =>
      new Set(nodes.size <= 28 && !nodes.has(initial) && window.innerWidth > 760 ? branches : ['course']),
  );
  const [query, setQuery] = useState('');
  const active = nodes.get(focus) || nodes.get('course');
  const expanded = useMemo(() => {
    const next = new Set(open);
    for (let n = active; n?.parent; n = nodes.get(n.parent)) next.add(n.parent);
    return next;
  }, [active, open, nodes]);
  const layout = useCallback((s) => treeLayout(nodes, 'course', s), [nodes]);
  function select(node) {
    setQuery('');
    const next = new Set(expanded);
    if (focus === node.id && next.has(node.id)) next.delete(node.id);
    else next.add(node.id);
    setOpen(next);
    setFocus(node.id);
  }
  const matches = query.trim()
    ? [...nodes.values()]
        .filter((n) =>
          (n.name + ' ' + (n.item?.quote || '')).toLowerCase().includes(query.trim().toLowerCase()),
        )
        .slice(0, 12)
    : [];
  return (
    <section className="km rt-map">
      <div className="km-head">
        <div className="map-options">
          <button
            className="more"
            onClick={() => {
              setFocus('course');
              setOpen(new Set(['course']));
              setQuery('');
            }}
          >
            仅看分支
          </button>
          {nodes.size <= 300 && (
            <button
              className="more"
              onClick={() => {
                setFocus('course');
                setOpen(new Set(branches));
                setQuery('');
              }}
            >
              展开全课
            </button>
          )}
        </div>
        <div className="km-search">
          <label>
            <Search size={15} />
            <input
              type="search"
              aria-label="搜索导图"
              placeholder="搜索分支、概念或摘录"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          {query && (
            <div className="km-results">
              {matches.length ? (
                matches.map((n) => (
                  <button key={n.id} onClick={() => select(n)}>
                    {n.name}
                  </button>
                ))
              ) : (
                <p>没有匹配的节点</p>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="km-grid">
        <section className="km-board">
          <ReadingCanvas
            {...{ active, expanded, layout }}
            onSelect={select}
            fitWhole={focus === 'course' && open.size > 1}
          />
        </section>
        <aside className="km-inspector linked-inspector" key={active.id}>
          {active.parent && (
            <button className="more" onClick={() => select(nodes.get(active.parent))}>
              ← {nodes.get(active.parent).name}
            </button>
          )}
          <h2>{active.name}</h2>
          {active.item?.quote ? (
            <blockquote>{active.item.quote}</blockquote>
          ) : active.book && !active.children.length ? (
            <p>这里只显示文件名，暂无可提取的知识点。</p>
          ) : null}
          {active.book && <Source course={course} item={active.item} book={active.book} view="map" />}
          {active.item && (
            <a className="more" href={studyHref(base, 'practice', active.item)}>
              练习这一项 →
            </a>
          )}
          {active.children.map((id) => (
            <button className="review-line" key={id} onClick={() => select(nodes.get(id))}>
              {nodes.get(id).name}
              <span>→</span>
            </button>
          ))}
        </aside>
      </div>
    </section>
  );
}

function PracticeItem({ course, item, base, record, mark, storeDraft }) {
  const [revealed, setRevealed] = useState(record?.draft?.revealed || false);
  const [answer, setAnswer] = useState(record?.draft?.answer || '');
  const [warning, setWarning] = useState('');
  function draft(next, show) {
    setAnswer(next);
    setRevealed(show);
    try {
      storeDraft(item.id, next, show);
      setWarning('');
    } catch {
      setWarning('无法保存草稿，请在离开前复制答案。');
    }
  }
  return (
    <div className="self-check">
      <p>
        {item.quote ? '原文自检' : '资料自评 · 通用问题'}　/　{item.book.label}
      </p>
      <h2>{item.question}</h2>
      <textarea
        aria-label="我的回答"
        value={answer}
        maxLength={2000}
        placeholder="先试着回忆，也可以口述后直接核对。"
        onChange={(e) => draft(e.target.value, revealed)}
      />
      {warning && <p role="alert">{warning}</p>}
      {!!record?.attempts?.length && (
        <details className="answer-log">
          <summary>最近的自评记录（{record.attempts.length}）</summary>
          {record.attempts.map((a, i) => (
            <div key={i}>
              <small>
                {a.date} · {a.status === 'done' ? '已掌握' : '待复习'}
              </small>
              <p>{a.answer || '口头作答'}</p>
            </div>
          ))}
        </details>
      )}
      {!revealed ? (
        <Button variant="outline" onClick={() => draft(answer, true)}>
          查看依据
        </Button>
      ) : (
        <>
          {item.quote ? (
            <blockquote className="source-quote">{item.quote}</blockquote>
          ) : (
            <p>这份资料没有可用摘录。请打开原件，按自己的理解自评。</p>
          )}
          <div className="study-links">
            <Source course={course} item={item} view="practice" />
            <a className="more" href={studyHref(base, 'map', item)}>
              在导图中定位 →
            </a>
          </div>
          <div className="study-links">
            <Button variant="outline" onClick={() => mark(item, 'again', answer)}>
              再复习 · 加入安排
            </Button>
            <Button onClick={() => mark(item, 'done', answer)}>已掌握</Button>
          </div>
        </>
      )}
    </div>
  );
}

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
export function MountedStudy({ course, base, view, params, storageKey, edit, save }) {
  const [records, setRecords] = useState(() => readRecords(read(storageKey)));
  const marks = new Map([...records].filter(([, r]) => r.status).map(([id, r]) => [id, r.status]));
  function persist(next) {
    localStorage.setItem(storageKey, JSON.stringify([...next]));
    setRecords(next);
  }
  function storeDraft(id, answer, revealed) {
    persist(updateDraft(readRecords(read(storageKey)), id, answer, revealed));
  }
  const [warning, setWarning] = useState('');
  const items = useMemo(() => learningItems(course.books), [course.books]);
  const search = new URLSearchParams(params);
  const selected = items.find(
    (i) => i.book.id === search.get('item') && i.index === Number(search.get('concept') ?? -1),
  );
  const again = items.filter((i) => marks.get(i.id) === 'again').length;
  const done = items.filter((i) => marks.get(i.id) === 'done').length;
  const active =
    selected ||
    items.find((i) => records.get(i.id)?.draft) ||
    items.find((i) => !marks.has(i.id)) ||
    items.find((i) => marks.get(i.id) === 'again');
  function mark(item, value, answer) {
    const next = recordAnswer(readRecords(read(storageKey)), item.id, value, answer);
    try {
      persist(next);
    } catch {
      setWarning('自评保存失败，请检查浏览器存储空间。');
      return;
    }
    setWarning('');
    const target = items.find((i) => !next.get(i.id)?.status);
    location.replace(target ? studyHref(base, 'practice', target) : base + '?view=plan');
  }
  const today = dateInShanghai();
  const usedToday = items.filter((i) => records.get(i.id)?.attempts?.[0]?.date === today).length;
  const { rows, overflow } = reviewPlan(items, marks, today, course.target, course.minutes, usedToday);
  return (
    <section className="mounted-study">
      {view !== 'overview' && (
        <div className="study-heading">
          <h1>{course.title}</h1>
          <span>
            已掌握 {done} / {items.length}
          </span>
        </div>
      )}
      {view === 'overview' ? (
        <CourseProfile {...{ course, base, edit, save, items, again, done }} />
      ) : !course.books.length ? (
        <Button onClick={edit}>添加第一份资料</Button>
      ) : view === 'map' ? (
        <CourseMap {...{ course, items, base, selected, params: search }} />
      ) : !items.length ? (
        <p>还没有适合自检的资料，请导入可阅读的课程文件。</p>
      ) : view === 'practice' ? (
        <>
          {active ? (
            <PracticeItem
              key={active.id}
              {...{ course, item: active, base, mark }}
              record={records.get(active.id)}
              storeDraft={storeDraft}
            />
          ) : (
            <p>本轮已完成。选择下方任一项可以重练。</p>
          )}
          {warning && <p role="alert">{warning}</p>}
          <div className="study-heading">
            <h2>全部练习</h2>
            <a className="more" href={base + '?view=plan'}>
              待复习 {again} 项 →
            </a>
          </div>
          {items.map((i) => (
            <a
              className="review-line"
              key={i.id}
              href={studyHref(base, 'practice', i)}
              aria-current={active === i ? 'step' : undefined}
            >
              {i.title}
              <span>
                {marks.get(i.id) === 'again' ? '待复习' : marks.get(i.id) === 'done' ? '已掌握' : '未练习'}
              </span>
            </a>
          ))}
        </>
      ) : (
        <>
          <div className="study-heading">
            <h2>{course.target ? '复习日程' : '复习清单'}</h2>
            <a className="more" href={base}>
              修改目标 →
            </a>
          </div>
          <p>
            {course.target
              ? '从今天起按每天 ' +
                course.minutes +
                ' 分钟、每项 25 分钟排到 ' +
                course.target +
                ' 前一天。'
              : '未设置目标日，按需复习。'}
            待复习项优先，已掌握的项目自动移出。今天已练习 {usedToday} 项。
          </p>
          {overflow > 0 && <p role="status">有 {overflow} 项未排入日程，可调整目标日期或每天的时间。</p>}
          {rows.map(({ item, date }) => (
            <a className="review-line" key={item.id} href={studyHref(base, 'practice', item)}>
              <div>
                <small>
                  {date === today ? '今天' : date || '未排期'}{' · '}
                  {marks.get(item.id) === 'again' ? '待复习' : '未练习'}
                </small>
                {item.title}
              </div>
              <span>练习 →</span>
            </a>
          ))}
          {!rows.length && (
            <p>
              全部已掌握。
              <a className="more" href={base + '?view=practice'}>
                挑一题重练 →
              </a>
            </p>
          )}
        </>
      )}
    </section>
  );
}
