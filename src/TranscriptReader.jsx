import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import {
  clockLabel,
  matchingRows,
  parseTimedLines,
  quoteRow,
  timeGroups,
  timeSections,
} from './lib/time-lines';
import './transcript-reader.css';

const count = 100;

function Highlight({ text, query }) {
  if (!query) return text;
  const literal = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text
    .split(new RegExp('(' + literal + ')', 'gi'))
    .map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));
}

function Timeline({ lines, quote }) {
  const initial = useMemo(() => quoteRow(lines, quote), [lines, quote]);
  const [cursor, setCursor] = useState(Math.max(0, initial));
  const [query, setQuery] = useState('');
  const [minutes, setMinutes] = useState(5);
  const sections = useMemo(() => timeSections(lines), [lines]);
  const part = sections.findLastIndex((start) => start <= cursor);
  const offset = sections[part];
  const groups = useMemo(
    () => timeGroups(lines.slice(offset, sections[part + 1]), minutes),
    [lines, minutes, sections, part, offset],
  );
  const matches = useMemo(() => matchingRows(lines, query), [lines, query]);
  const index = matches.indexOf(cursor);
  const first = Math.floor(cursor / count) * count;
  const end = Math.min(first + count, lines.length);
  const current = useRef(null);
  const jump = useRef(initial >= 0);
  const needle = query.trim();

  function go(i) {
    if (i === cursor) current.current?.scrollIntoView({ block: 'center' });
    else {
      jump.current = true;
      setCursor(i);
    }
  }
  useEffect(() => {
    if (jump.current) current.current?.scrollIntoView({ block: 'center' });
    jump.current = false;
  }, [cursor]);
  function move(step) {
    if (!matches.length) return;
    const next =
      step > 0
        ? (matches.find((i) => i > cursor) ?? matches[0])
        : (matches.findLast((i) => i < cursor) ?? matches.at(-1));
    go(next);
  }

  return (
    <section aria-label="课堂文字时间轴" className="timeline-reader">
      <div className="timeline-tools">
        <div className="timeline-search">
          <label>
            <Search size={16} />
            <input
              type="search"
              aria-label="搜索课堂文字"
              placeholder="搜索课堂文字"
              value={query}
              maxLength={180}
              onChange={(event) => {
                const next = event.target.value;
                setQuery(next);
                const found = matchingRows(lines, next);
                if (found.length) go(found[0]);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) move(e.shiftKey ? -1 : 1);
              }}
            />
          </label>
          <span aria-live="polite">
            {needle
              ? matches.length
                ? (index >= 0 ? index + 1 + ' / ' : '') + matches.length + ' 行'
                : '未找到'
              : lines.length + ' 行'}
          </span>
          <button aria-label="上一个匹配行" disabled={!matches.length} onClick={() => move(-1)}>
            <ChevronLeft size={17} />
          </button>
          <button aria-label="下一个匹配行" disabled={!matches.length} onClick={() => move(1)}>
            <ChevronRight size={17} />
          </button>
        </div>
        {sections.length > 1 && (
          <div className="timeline-seek">
            <small>原稿时间重新起算</small>
            <nav aria-label="选择时间段">
              {sections.map((start, i) => (
                <button key={start} aria-pressed={part === i} onClick={() => go(start)}>
                  第 {i + 1} 段
                </button>
              ))}
            </nav>
          </div>
        )}
        <div className="timeline-seek">
          {[5, 10].map((n) => (
            <button key={n} aria-pressed={n === minutes} onClick={() => setMinutes(n)}>
              {n} 分钟
            </button>
          ))}
          <nav aria-label="按时间跳转">
            {groups.map((g) => (
              <button
                key={g.start}
                aria-current={
                  Math.floor(lines[cursor].seconds / (60 * minutes)) * 60 * minutes === g.start
                    ? 'time'
                    : undefined
                }
                onClick={() => go(g.index + offset)}
              >
                {clockLabel(g.start)}
              </button>
            ))}
          </nav>
        </div>
      </div>
      <div className="timeline-page">
        <button disabled={!first} onClick={() => go(first - count)}>
          上一页
        </button>
        <span>
          第 {first + 1}–{end} 行 · 共 {lines.length} 行
        </span>
        <button disabled={end === lines.length} onClick={() => go(end)}>
          下一页
        </button>
      </div>
      <ol start={first + 1}>
        {lines.slice(first, end).map(({ seconds, text }, i) => {
          const active = first + i === cursor;
          return (
            <li key={first + i} aria-current={active ? 'true' : undefined} ref={active ? current : null}>
              <span>
                {sections.length > 1 && sections.includes(first + i) && (
                  <small>
                    第 {sections.indexOf(first + i) + 1} 段<br />
                  </small>
                )}
                {clockLabel(seconds)}
              </span>
              <div>
                <Highlight text={text} query={needle} />
              </div>
            </li>
          );
        })}
      </ol>
      {lines.length > count && (
        <div className="timeline-page">
          <button disabled={!first} onClick={() => go(first - count)}>
            上一页
          </button>
          <span>
            {end} / {lines.length} 行
          </span>
          <button disabled={end === lines.length} onClick={() => go(end)}>
            下一页
          </button>
        </div>
      )}
    </section>
  );
}

export default function TranscriptReader({ content, quote }) {
  const lines = useMemo(() => parseTimedLines(content), [content]);
  return lines ? (
    <Timeline key={quote} lines={lines} quote={quote} />
  ) : (
    <div className="mount-text">{content}</div>
  );
}
