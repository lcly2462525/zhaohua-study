(() => {
  const course = /^\/courses\/(\d+)\/files(?:\/|$)/.exec(location.pathname)?.[1];
  if (!course || location.origin !== 'https://oc.sjtu.edu.cn') return;
  const mb = 1024 * 1024;
  const root = document.createElement('div');
  const ui = root.attachShadow({ mode: 'closed' });
  ui.innerHTML =
    '<style>' +
    ':host{all:initial;position:fixed;right:22px;bottom:78px;z-index:99999;font:14px/1.65 -apple-system,"PingFang SC",sans-serif;color:#e5e9e5}' +
    'button{font:inherit;border:0;border-radius:18px;padding:7px 16px;cursor:pointer;background:#1b201d;color:#f4f6f3;box-shadow:0 3px 16px #0002}' +
    'section{max-width:min(330px,78vw);margin:0 0 10px auto;border-radius:15px;padding:16px 18px;background:#171b19;box-shadow:0 12px 35px #0003}' +
    'p{margin:8px 0;color:#c5ccc5}ol{max-height:135px;overflow:auto;padding-left:22px;overflow-wrap:anywhere}' +
    'footer{display:flex;justify-content:flex-end;gap:6px}button:disabled{opacity:.55;cursor:default}footer button:last-child{background:#dde7dc;color:#161c16}' +
    '#open{display:block;margin-left:auto}</style>' +
    '<section hidden><strong>朝花夕拾 · 夜读</strong><p id="tip"></p><ol></ol><p role="status"></p>' +
    '<footer><button>关闭</button><button>送到夜读</button></footer></section><button id="open">导入夜读 ↗</button>';
  document.body.append(root);
  const panel = ui.querySelector('section'),
    tip = ui.querySelector('#tip'),
    list = ui.querySelector('ol');
  const status = ui.querySelector('[role=status]'),
    open = ui.querySelector('#open');
  const [close, send] = ui.querySelectorAll('footer button');
  let selection = [],
    transfer,
    working = false;
  function scan() {
    const found = new Map();
    for (const row of document.querySelectorAll('[role="row"],tr')) {
      if (!row.getClientRects().length) continue;
      const checked =
        row.matches('[aria-selected="true"]') ||
        row.querySelector('input[type=checkbox]:checked,[role=checkbox][aria-checked=true]');
      if (!checked) continue;
      for (const link of row.querySelectorAll('a[href]')) {
        const path = new URL(link.href, location.origin);
        const match = /^\/(?:courses\/(\d+)\/)?files\/(\d+)\/download\/?$/.exec(path.pathname);
        if (
          path.origin !== location.origin ||
          path.username ||
          path.password ||
          !match ||
          (match[1] && match[1] !== course)
        )
          continue;
        const name = [link.innerText, link.title, link.getAttribute('aria-label')]
          .map((v) => v?.trim())
          .find(
            (s) => s && s.length <= 250 && !/[\\/\x00-\x1f]/.test(s) && /\.(pdf|md|txt|docx|pptx)$/i.test(s),
          );
        if (name) found.set(match[2], { name, url: path.origin + path.pathname });
      }
    }
    return [...found.values()];
  }
  function show() {
    selection = scan();
    panel.hidden = false;
    status.textContent = '';
    list.replaceChildren(
      ...selection.map((item) => {
        const li = document.createElement('li');
        li.textContent = item.name;
        return li;
      }),
    );
    send.disabled = !selection.length;
    tip.textContent = selection.length
      ? '将这 ' +
        selection.length +
        ' 份文件复制到同一浏览器的夜读页面。请保留本页，稍后在夜读确认保存。多选时按住 ⌘（Windows 用 Ctrl）。'
      : '请在文件列表勾选 PDF、MD、TXT、PPTX 或 DOCX，再点「导入夜读」。不支持文件夹和视频。多选时按住 ⌘（Windows 用 Ctrl）。';
  }
  open.onclick = (e) => {
    if (e.isTrusted && !working) show();
  };
  close.onclick = () => {
    panel.hidden = true;
  };
  document.addEventListener('change', () => {
    if (!panel.hidden && !working && !transfer) show();
  });
  async function download({ name, url }, remaining) {
    const response = await fetch(url, {
      credentials: 'same-origin',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal: AbortSignal.timeout(45000),
    });
    if (
      !response.ok ||
      !response.body ||
      new URL(response.url).protocol !== 'https:' ||
      /html|json|video|audio/i.test(response.headers.get('content-type') || '')
    )
      throw Error();
    const reader = response.body.getReader(),
      parts = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > Math.min(25 * mb, remaining)) {
        await reader.cancel();
        throw Error();
      }
      parts.push(value);
    }
    const type = /\.pdf$/i.test(name)
      ? 'application/pdf'
      : /\.(txt|md)$/i.test(name)
        ? 'text/plain'
        : 'application/octet-stream';
    const file = new Blob(parts, { type });
    const start = await file.slice(0, 200).text();
    if (
      !size ||
      /^\s*<(?:!doctype|html)/i.test(start) ||
      (/\.pdf$/i.test(name) && !start.startsWith('%PDF-')) ||
      (/\.(docx|pptx)$/i.test(name) && !start.startsWith('PK'))
    )
      throw Error();
    return { name, file };
  }
  function clear(note) {
    transfer = null;
    working = false;
    send.disabled = false;
    open.disabled = false;
    close.disabled = false;
    status.textContent = note;
  }
  send.onclick = async (event) => {
    if (!event.isTrusted || working || !selection.length) return;
    if (JSON.stringify(selection) !== JSON.stringify(scan())) {
      show();
      status.textContent = '选项已更新，请重新确认。';
      return;
    }
    working = true;
    open.disabled = true;
    close.disabled = true;
    send.disabled = true;
    const files = [];
    let remaining = 100 * mb;
    try {
      if (selection.length > 100) throw Error();
      for (const item of selection) {
        status.textContent = '正在读取 ' + (files.length + 1) + ' / ' + selection.length + '　' + item.name;
        const data = await download(item, remaining);
        remaining -= data.file.size;
        files.push(data);
      }
      const title =
        document
          .querySelector(
            '#breadcrumbs a[href$="/courses/' +
              course +
              '"],[aria-label*="面包屑"] a[href$="/courses/' +
              course +
              '"]',
          )
          ?.innerText?.trim() || 'Canvas 课程 ' + course;
      const key = crypto.randomUUID();
      transfer = {
        title: title.replace(/^.*?-\([0-9-]+\)-[A-Za-z]+[0-9A-Za-z]*-\d+-/, '') || title,
        key,
        files,
      };
      status.textContent = '正在打开夜读，请保留此页。';
      if (!(await chrome.runtime.sendMessage({ kind: 'open', key }))?.ok) throw Error();
      setTimeout(() => {
        if (transfer?.key === key) clear('传输已过期，请重新选择。');
      }, 90000);
    } catch {
      clear(
        '未完成导入。请检查下载权限、网络或登录状态。每份最多 25 MB，每批最多 100 MB、100 份。也可下载后使用夜读的 ZIP 导入。',
      );
    }
  };
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (!transfer || sender.id !== chrome.runtime.id || msg.key !== transfer.key) return;
    if (msg.kind === 'meta') {
      reply({
        course,
        title: transfer.title,
        entries: transfer.files.map(({ name, file }) => ({ name, size: file.size, type: file.type })),
      });
    } else if (msg.kind === 'read') {
      const file = transfer.files[msg.index]?.file,
        offset = msg.offset;
      if (!file || !Number.isSafeInteger(offset) || offset < 0 || offset >= file.size) return;
      file
        .slice(offset, offset + 384 * 1024)
        .arrayBuffer()
        .then((buffer) => {
          const bytes = new Uint8Array(buffer);
          let data = '';
          for (let i = 0; i < bytes.length; i += 16384)
            data += String.fromCharCode(...bytes.subarray(i, i + 16384));
          reply({ data: btoa(data) });
        })
        .catch(() => reply({ error: true }));
      return true;
    } else if (msg.kind === 'finish') {
      clear('已送至夜读，请在新标签页确认导入。');
      reply({ ok: true });
    }
  });
})();
