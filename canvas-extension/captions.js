// The classroom UI publishes merged paragraphs, not the raw sentence-level transcript.
// Read only the visible "语音" panel. No authentication, page storage or media requests.
const lectureText = (() => {
  function seconds(clock) {
    const p = String(clock).trim().split(':');
    if (
      p.length < 2 ||
      p.length > 3 ||
      !p.every((v, i) => (i === 0 ? /^\d{1,3}$/.test(v) : /^[0-5]\d$/.test(v)))
    )
      return null;
    return p.reduce((n, v) => n * 60 + Number(v), 0);
  }
  function time(s) {
    return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
      .map((n) => String(n).padStart(2, '0'))
      .join(':');
  }
  function collect({ title, date, selection, period, rows, duration }) {
    const start = date.match(/^(\d{4}-\d{2}-\d{2})\s+(\d\d:\d\d)/);
    const name = title.trim().slice(0, 120);
    if (!name || !start || !selection.includes(start[0]))
      throw Error('课次还在切换。等标题和节次一致后再试。');
    const [, day, clock] = start;
    const label = period.match(/第\s*\d+\s*节/)?.[0].replace(/\s/g, '') || clock.replace(':', '时') + '分';
    if (!rows.length) throw Error('暂时没有课堂文字。请确认本节「语音」已发布。');
    const end = seconds(duration);
    let previous = -1;
    const lines = rows.map(([stamp, raw]) => {
      const stampSec = seconds(stamp);
      const text = raw.replace(/[\r\n]+/g, ' ').trim();
      if (stampSec === null || stampSec < previous || !text || (end && stampSec > end + 5))
        throw Error('时间或段落缺失，请等字幕加载完再收录。');
      previous = stampSec;
      return '[' + time(stampSec) + '] ' + text;
    });
    const first = seconds(rows[0][0]);
    const last = previous;
    const text = lines.join('\n');
    if (text.length > 2000000) throw Error('本节文字过多，请分段整理。');
    const warning = last - first < 120 || !end || first > 420 || end - last > 420 || rows.length < 5;
    return {
      title: name,
      id: day + ' ' + clock,
      name: day + ' ' + label + ' 课堂文字（网页合并段）.txt',
      text,
      info: rows.length + ' 段 · ' + time(first) + ' – ' + time(last) + (warning ? ' · 覆盖待核实' : ''),
    };
  }
  function read(doc) {
    const panel = doc.querySelector('.ai-caption-wrapper');
    if (
      !panel?.getClientRects().length ||
      doc.querySelector('.module-tab .tab-item.active')?.innerText.trim() !== '语音'
    )
      throw Error('请先打开本节「语音」面板。');
    if (panel.querySelector('.search-wrapper input')?.value.trim())
      throw Error('请先清空语音面板的搜索条件，再收录整节文字。');
    const value = (el, selector) => el?.querySelector(selector)?.innerText?.trim() || '';
    const selected = doc.querySelector('.course-list-wrapper .list-item.selected');
    const rows = [...panel.querySelectorAll('.caption-scroll-wrapper .caption-card')].map((el) => [
      value(el, '.time-wrapper'),
      value(el, '.caption-text'),
    ]);
    return collect({
      title: value(doc, 'header .tecl-info .top'),
      date: value(doc, 'header .tecl-info .time'),
      selection: selected?.textContent || '',
      period: value(selected, '.list-item__right-top .title'),
      duration: value(doc, '.control-btn.control-text').split('/').at(-1),
      rows,
    });
  }
  return { read, collect };
})();
