import React, { useState } from 'react';
import ReadingSelect from './components/ui/reading-select';
import { Button } from './components/ui/button';
import { librarySuffix } from './lib/library-filters';
import { canIndex } from './lib/index-course';

function candidates(books, key) {
  return books.flatMap((book) => (book.index?.[key] || []).map((c) => ({ ...c, book })));
}

function Evidence({ course, items, apply }) {
  return items.map(({ text, page, book, date }, i) => (
    <div key={i} className="evidence">
      <p>{text}</p>
      <a
        href={course.itemHref(book) + '?view=overview&page=' + page}
        target="_blank"
        rel="noopener noreferrer"
      >
        {book.label}
        {book.format === 'pdf' ? ' · 第 ' + page + ' 页' : ''} ↗
      </a>
      <button type="button" onClick={() => apply(date || text)}>
        {date ? '选用 ' + date : '加入考核说明'}
      </button>
    </div>
  ));
}

export function CourseProfile({ course, base, edit, save, items, again, done }) {
  const { title, books, categories } = course;
  const assessments = candidates(books, 'assessments'),
    dates = candidates(books, 'dates');
  const [editing, setEditing] = useState(false);
  const [description, setDescription] = useState(course.grading || '');
  const [target, setTarget] = useState(course.target || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const indexed = books.filter((b) => b.index);
  const issues = books.filter((b) => b.indexError || b.index?.empty || b.index?.partial);
  const eligible = books.filter(canIndex);
  const pending = (!course.grading && assessments.length > 0) || (!course.target && dates.length > 0);
  async function confirm(e) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    if (!values.title.trim()) return setError('请填写课程名称。');
    setBusy(true);
    try {
      await save({
        ...course,
        title: values.title.trim(),
        grading: description.trim(),
        target,
        kind: values.kind,
        minutes: Number(values.minutes),
      });
      setEditing(false);
      setError('');
      window.scrollTo(0, 0);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {course.disconnected && <p role="status">已断开模拟连接。已导入的资料和进度仍保存在本机。</p>}
      <div className="study-intro">
        <div>
          <p>
            {books.length} 份资料　·　{items.filter((i) => i.quote).length} 个知识点
          </p>
          <h1>{title}</h1>
          <div className="study-links">
            <Button asChild>
              <a href={base + '?view=library'}>课程资料</a>
            </Button>
            {items.length > 0 ? (
              <a href={base + '?view=practice'}>开始自检 →</a>
            ) : (
              <button onClick={edit}>添加或分析资料 →</button>
            )}
          </div>
        </div>
        <div className="study-metrics">
          <p>
            {done} / {items.length} 已掌握
          </p>
          <progress max={items.length || 1} value={done} />
          <a href={base + '?view=plan'}>{again ? '待复习 ' + again + ' 项' : '查看复习安排'} →</a>
        </div>
      </div>
      <section className="mount-options">
        <div className="study-heading">
          <h2>考核与目标</h2>
          {!editing && (
            <Button variant="outline" onClick={() => setEditing(true)}>
              {pending ? '核对大纲线索' : '编辑课程'}
            </Button>
          )}
        </div>
        {!editing ? (
          <>
            <p>
              {course.grading || '未填写考核方式'}
              <br />
              {course.target
                ? (course.kind || '复习目标') + '　' + course.target
                : '未设日期，可按自己的节奏复习'}
            </p>
            {pending && (
              <p>
                资料里有 {assessments.length} 条考核线索、{dates.length} 条日期线索，确认后才会采用。
              </p>
            )}
          </>
        ) : (
          <form className="course-form" onSubmit={confirm}>
            <label className="field">
              课程名称
              <input name="title" required maxLength={120} defaultValue={title} />
            </label>
            <label className="field">
              考核说明
              <textarea
                placeholder="例如 课堂讨论 30%，期末论文 70%"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>
            <Evidence
              course={course}
              items={assessments}
              apply={(text) =>
                setDescription((s) => (s.includes(text) ? s : [s, text].filter(Boolean).join('\n')))
              }
            />
            <div className="profile-line">
              <label className="field">
                目标类型
                <ReadingSelect
                  label="目标类型"
                  name="kind"
                  defaultValue={course.kind || '复习目标'}
                  options={['复习目标', '期末考试', '随堂考核', '论文截止', '项目截止'].map((x) => [x, x])}
                />
              </label>
              <label className="field">
                目标日期（可留空）
                <input type="date" value={target} onChange={(e) => setTarget(e.target.value)} />
              </label>
              <label className="field">
                每天可用时间
                <ReadingSelect
                  label="每天可用时间"
                  name="minutes"
                  defaultValue={String(course.minutes || 50)}
                  options={[25, 50, 75, 100].map((x) => [String(x), x + ' 分钟'])}
                />
              </label>
            </div>
            <Evidence course={course} items={dates} apply={setTarget} />
            {error && <p role="alert">{error}</p>}
            <div className="study-links">
              <Button type="submit" disabled={busy}>
                保存课程
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setEditing(false);
                  setDescription(course.grading || '');
                  setTarget(course.target || '');
                }}
              >
                取消
              </Button>
            </div>
          </form>
        )}
      </section>
      <section className="mount-options">
        <div className="study-heading">
          <h2>资料分类</h2>
          <button className="more" onClick={edit}>
            {course.disconnected ? '重新授权' : '管理与分析'} →
          </button>
        </div>
        <p>
          已分析 {indexed.length} / {eligible.length} 份可分析资料。知识点和题目由本机规则提取，请对照原件。
        </p>
        {issues.map((b) => (
          <p key={b.id}>
            <a className="more" href={course.itemHref(b) + '?view=overview'}>
              {b.label} ↗
            </a>
            {'　'}
            {b.indexError ||
              (b.index.empty
                ? '未提取到可用文字，仍可看原件。'
                : b.format === 'pdf'
                  ? '已分析前 ' + b.index.processed + ' 页，共 ' + b.pages + ' 页。'
                  : '仅分析前 60 万字符。')}
          </p>
        ))}
        {categories.map((c) => (
          <a className="review-line" key={c} href={base + librarySuffix(c, '')}>
            {c}
            <span>{books.filter((b) => b.category === c).length} 份 ↗</span>
          </a>
        ))}
      </section>
    </>
  );
}
