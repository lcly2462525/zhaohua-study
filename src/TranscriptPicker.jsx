import React from 'react';
import { transcriptDays } from './lib/transcripts';

export default function TranscriptPicker({ rows, selected, setSelected, disabled }) {
  const days = transcriptDays(rows);
  function toggle(items, enabled) {
    const next = new Set(selected);
    for (const item of items) {
      if (enabled) next.add(item.file);
      else next.delete(item.file);
    }
    setSelected(next);
  }
  return (
    <fieldset className="transcript-picker" disabled={disabled}>
      <div className="mount-actions">
        <span>
          已选 {selected.size} / {rows.length} 份 · {days.length} 组
        </span>
        <button type="button" onClick={() => toggle(rows, true)}>
          全选
        </button>
        <button type="button" onClick={() => toggle(rows, false)}>
          清空选择
        </button>
      </div>
      <div className="transcript-days">
        {days.map(({ day, items }) => {
          const all = items.every((item) => selected.has(item.file));
          return (
            <section key={day}>
              <header>
                <strong>{day}</strong>
                <button type="button" onClick={() => toggle(items, !all)}>
                  {all ? '取消本组' : '选择本组'}
                </button>
              </header>
              {items.map(({ file, info }, n) => (
                <label key={n}>
                  <input
                    type="checkbox"
                    checked={selected.has(file)}
                    onChange={(e) => toggle([{ file }], e.target.checked)}
                  />
                  <span>
                    {info.period && info.day !== '未标日期' ? info.period : file.name}
                    <small>
                      {info.merged ? '网页合并段' : '带时间文字'} · {info.count} 行 · {info.range}
                      {info.caution ? ' · 覆盖待核实' : ''}
                    </small>
                  </span>
                </label>
              ))}
            </section>
          );
        })}
      </div>
      <p>时间范围取自首尾两条文字的起点。平台可能有静音或漏转，导入后仍可核对原文。</p>
    </fieldset>
  );
}
