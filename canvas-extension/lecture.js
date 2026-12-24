(() => {
  if (
    location.origin !== 'https://v.sjtu.edu.cn' ||
    location.pathname !== '/jy-application-resourcemanage-ui/'
  )
    return;
  const root = document.createElement('div');
  const ui = root.attachShadow({ mode: 'closed' });
  ui.innerHTML =
    '<style>' +
    ':host{all:initial;position:fixed;right:22px;bottom:72px;z-index:99999;font:14px/1.6 -apple-system,"PingFang SC",sans-serif;color:#e8ede9}' +
    'button{font:inherit;cursor:pointer;color:#d9e5dc;background:#272f2b;border:0;border-radius:18px;padding:6px 12px}button:hover{filter:brightness(1.15)}button:disabled{opacity:.45;cursor:default}' +
    '#open{float:right;background:#18211d;box-shadow:0 2px 18px #0003}section{padding:18px;width:min(342px,75vw);background:#161b19;border-radius:16px;box-shadow:0 12px 38px #0004;margin-bottom:10px}' +
    'header,footer,li{display:flex;align-items:center;justify-content:space-between;gap:8px}strong{font-size:16px}p,small{color:#b0bdb4;margin:10px 0;display:block}small{font-size:12px;margin:3px 0}' +
    'ol{margin:8px 0;padding:0;max-height:34vh;overflow:auto}li{border-top:1px solid #303b33;padding:8px 0;overflow-wrap:anywhere}#send{color:#18211d;background:#d6e6d9}#msg{color:#e6d5b4}</style>' +
    '<section hidden><header><strong>夜读 · 课堂文字</strong><button id="close" aria-label="收起">收起</button></header>' +
    '<p>收录本节「语音」中的带时间文字。可以切换节次继续添加，刷新本页会清空暂存。</p>' +
    '<footer><button id="add">收录本节</button><button id="more">切换节次</button></footer>' +
    '<ol></ol><p role="status" id="msg"></p><small>网页合并段 · 时间为每段起点，首尾不代表完整覆盖。请核对后再保存。</small>' +
    '<footer><small id="count"></small><button id="send" disabled>送到夜读</button></footer></section>' +
    '<button id="open">课堂文字 → 夜读</button>';
  document.body.append(root);
  const el = (s) => ui.querySelector(s);
  const queue = new Map();
  let busy = false;
  function visible() {
    root.style.display = /^#\/play-center(?:[/?]|$)/.test(location.hash) ? 'block' : 'none';
  }
  visible();
  window.addEventListener('hashchange', visible);
  function tab(name) {
    return [...document.querySelectorAll('.module-tab .tab-item')].find((t) => t.innerText.trim() === name);
  }
  const message = (t) => {
    el('#msg').textContent = t;
  };
  function render() {
    el('#count').textContent = '已暂存 ' + queue.size + ' 节';
    el('#open').textContent = queue.size ? '课堂文字 · ' + queue.size + ' 节' : '课堂文字 → 夜读';
    el('#send').disabled = busy || queue.size === 0;
    el('#add').disabled = busy;
    el('#more').disabled = busy;
    el('ol').replaceChildren(
      ...[...queue.values()].map((item) => {
        const li = document.createElement('li'),
          main = document.createElement('div'),
          sub = document.createElement('small'),
          remove = document.createElement('button');
        main.textContent = item.name.split(' 课堂文字')[0];
        sub.textContent = item.info;
        main.append(sub);
        remove.textContent = '移除';
        remove.disabled = busy;
        remove.onclick = (e) => {
          if (!e.isTrusted || busy) return;
          queue.delete(item.id);
          message('');
          render();
        };
        li.append(main, remove);
        return li;
      }),
    );
  }
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  async function add() {
    busy = true;
    render();
    message('正在核对时间与文字…');
    try {
      const voice = tab('语音');
      if (!voice) throw Error('请先打开一节有语音的课堂实录。');
      if (!voice.classList.contains('active')) voice.click();
      await wait(450);
      const item = lectureText.read(document);
      await wait(450);
      const next = lectureText.read(document);
      if (item.id !== next.id || item.title !== next.title || item.text !== next.text)
        throw Error('本节仍在加载，请稍后重新收录。');
      if (queue.size && queue.values().next().value.title !== item.title)
        throw Error('课程不同，请先送出已选节次。');
      const old = queue.get(item.id);
      if (!old && queue.size >= 30) throw Error('每批最多 30 节，请先发送这一批。');
      if (old && old.text !== item.text) throw Error('这节课的文字有变化。请核对后先移除旧版再收录。');
      if ([...queue.values()].some((entry) => entry.id !== item.id && entry.text === item.text))
        throw Error('与上一节文字完全相同，请确认已切换成功。');
      queue.set(item.id, item);
      message(old ? '本节已在列表中。' : item.title + ' · 可继续切换节次，或直接送到夜读。');
    } catch (e) {
      message(e.message);
    } finally {
      busy = false;
      render();
    }
  }
  el('#open').onclick = (e) => {
    if (!e.isTrusted) return;
    el('section').hidden = !el('section').hidden;
    if (!busy && !el('section').hidden) render();
  };
  el('#close').onclick = () => {
    el('section').hidden = true;
  };
  el('#add').onclick = (e) => {
    if (e.isTrusted && !busy) return add();
  };
  el('#more').onclick = (e) => {
    if (!e.isTrusted || busy) return;
    tab('节次')?.click();
    el('section').hidden = true;
  };
  el('#send').onclick = async (e) => {
    if (!e.isTrusted || busy || !queue.size) return;
    const ordered = [...queue.values()].sort((a, b) => a.id.localeCompare(b.id));
    const files = ordered.map((item) => ({
      name: item.name,
      file: new Blob([item.text], { type: 'text/plain' }),
    }));
    busy = true;
    render();
    message('请保留此页，正在打开夜读…');
    try {
      // Classroom pages identify the course by name. Never infer a Canvas ID from the player URL.
      await sendToNight({ course: null, title: ordered[0].title, files }, (ok) => {
        busy = false;
        if (ok) queue.clear();
        message(ok ? '已送出，请在夜读核对并保存。' : '传送过期，原有选择已保留。');
        render();
      });
    } catch {
      busy = false;
      message('无法打开夜读，原有选择已保留。');
      render();
    }
  };
})();
