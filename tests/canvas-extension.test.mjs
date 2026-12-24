import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

// Execute the distributed scripts in three independent contexts. None receives real fetch,
// window, chrome, credentials or local storage. All transferable bytes are synthetic.
const [outbox, canvas, bridge, receiver] = await Promise.all(
  ['outbox', 'canvas', 'bridge', 'receive'].map(
    async (name) =>
      new vm.Script(await readFile(new URL('../canvas-extension/' + name + '.js', import.meta.url), 'utf8'), {
        filename: name + '.js',
      }),
  ),
);
const origin = 'https://oc.sjtu.edu.cn';
const home = 'https://lcly2462525.github.io/zhaohua-study/';
const source = {
  id: 'fixture',
  tab: { id: 7 },
  documentId: 'doc7',
  frameId: 0,
  url: origin + '/courses/999/files',
};
const trusted = { isTrusted: true };
const chunk = 384 * 1024;

function row(path, name, { selected = true, visible = true, checked = false } = {}) {
  const link = { href: new URL(path, origin).href, innerText: name, getAttribute: () => null };
  return {
    getClientRects: () => (visible ? [{}] : []),
    matches: () => selected,
    querySelector: () => checked,
    querySelectorAll: () => [link],
  };
}
function dispatch(listener, msg, sender) {
  return new Promise((resolve) => {
    const asyncResponse = listener(structuredClone(msg), sender, (data) => resolve(structuredClone(data)));
    if (asyncResponse !== true) resolve(undefined);
  });
}

function setup(rows, data) {
  const ui = {
    section: { hidden: true },
    '#tip': {},
    ol: {
      replaceChildren(...items) {
        this.items = items;
      },
    },
    '[role=status]': {},
    '#open': {},
    send: {},
    close: {},
  };
  const requests = [],
    relayed = [],
    messages = [],
    opened = [],
    timers = [];
  let background,
    sourceListener,
    onRemove,
    onChange,
    now = 10000;
  const basics = { URL, Blob, File, AbortSignal, atob, btoa, crypto };
  bridge.runInNewContext({
    ...basics,
    Date: { now: () => now },
    chrome: {
      runtime: {
        id: 'fixture',
        onMessage: {
          addListener: (fn) => {
            background = fn;
          },
        },
      },
      tabs: {
        onRemoved: {
          addListener: (fn) => {
            onRemove = fn;
          },
        },
        async create({ url }) {
          opened.push(url);
          return { id: 8 };
        },
        async sendMessage(tab, msg, options) {
          relayed.push({ tab, doc: options.documentId, ...msg });
          return dispatch(sourceListener, msg, { id: 'fixture' });
        },
      },
    },
  });
  const shadow = { querySelector: (s) => ui[s], querySelectorAll: () => [ui.close, ui.send] };
  const ctx = vm.createContext({
    ...basics,
    location: new URL(source.url),
    document: {
      body: { append() {} },
      createElement: () => ({ attachShadow: () => shadow }),
      querySelectorAll: () => rows,
      querySelector: () => ({ innerText: '示例课程' }),
      addEventListener: (name, fn) => {
        if (name === 'change') onChange = fn;
      },
    },
    setTimeout: (fn, ms) => timers.push({ fn, ms }),
    async fetch(url, opts) {
      requests.push({ url, opts });
      const bytes = data.get(url);
      if (!bytes) throw Error('unmapped test fixture');
      return { ok: true, url, body: new Blob([bytes]).stream(), headers: new Headers() };
    },
    chrome: {
      runtime: {
        id: 'fixture',
        onMessage: {
          addListener: (fn) => {
            sourceListener = fn;
          },
        },
        sendMessage: (msg) => dispatch(background, msg, source),
      },
    },
  });

  outbox.runInContext(ctx);
  canvas.runInContext(ctx);
  function target() {
    const sender = { id: 'fixture', tab: { id: 8 }, frameId: 0, url: opened[0] };
    const location = new URL(sender.url);
    const ticket = location.hash.split('=')[1];
    let listener;
    const window = {
      addEventListener: (_, fn) => {
        listener = fn;
      },
      removeEventListener: (_, fn) => {
        if (fn === listener) listener = undefined;
      },
      postMessage: (msg, to) => messages.push({ to, ...msg }),
    };
    receiver.runInNewContext({
      ...basics,
      location,
      window,
      chrome: {
        runtime: {
          sendMessage: (msg) => dispatch(background, msg, sender),
        },
      },
    });
    return {
      ticket,
      send: (msg, overrides = {}) => dispatch(background, { ticket, ...msg }, { ...sender, ...overrides }),
      ready: (overrides = {}) =>
        listener?.({
          source: window,
          origin: location.origin,
          data: { ticket, channel: 'night-ready' },
          ...overrides,
        }),
    };
  }
  return {
    ui,
    requests,
    relayed,
    messages,
    opened,
    rows,
    target,
    onChange,
    onRemove,
    async open() {
      ui['#open'].onclick(trusted);
      await ui.send.onclick(trusted);
    },
    expire() {
      now += 91000;
      for (const timer of timers) timer.fn();
    },
    direct: (msg, id = 'fixture') => dispatch(sourceListener, msg, { id }),
  };
}

function fixture() {
  const chosen = origin + '/courses/999/files/42/download';
  const bytes = new Uint8Array(2 * chunk + 73);
  for (let n = 0; n < bytes.length; n++) bytes[n] = n % 251;
  bytes.set(new TextEncoder().encode('%PDF-1.7'));
  const note = new TextEncoder().encode('中文课堂笔记。');
  const rows = [
    row(chosen + '?token=discard-here#test', '一.pdf'),
    row(chosen, '一.pdf'),
    row('/files/43/download', '二.md', { selected: false, checked: true }),
    row('/files/44/download', '未选.txt', { selected: false }),
    row('/files/45/download', '不可见.txt', { visible: false }),
    row('https://example.invalid/files/46/download', '站外.txt'),
    row('/courses/111/files/47/download', '其他课程.txt'),
    row('/files/48/download', '视频.mp4'),
    row('/files/49/download', '../非文件名.txt'),
    row('/files/50/preview', '预览.txt'),
  ];
  return {
    ...setup(
      rows,
      new Map([
        [chosen, bytes],
        [origin + '/files/43/download', note],
      ]),
    ),
    chosen,
    bytes,
    note,
  };
}

test('导入面板拒绝脚本点击，勾选变化须重新确认，仅下载当前页受支持的同源选择', async () => {
  const f = fixture();
  f.ui['#open'].onclick({ isTrusted: false });
  assert.equal(f.ui.section.hidden, true);
  f.ui['#open'].onclick(trusted);
  assert.deepEqual(
    Array.from(f.ui.ol.items, (li) => li.textContent),
    ['一.pdf', '二.md'],
  );
  await f.ui.send.onclick({ isTrusted: false });
  assert.equal(f.requests.length, 0);
  f.rows.splice(2, 1);
  await f.ui.send.onclick(trusted);
  assert.equal(f.requests.length, 0);
  assert.match(f.ui['[role=status]'].textContent, /重新确认/);
  await f.ui.send.onclick(trusted);
  assert.deepEqual(
    f.requests.map((r) => r.url),
    [f.chosen],
  );
  assert.equal(f.requests[0].opts.credentials, 'same-origin');
  assert.equal(f.requests[0].opts.referrerPolicy, 'no-referrer');
  assert.equal(f.requests[0].opts.cache, 'no-store');
  assert.equal(f.opened.length, 1);
  assert.ok(f.opened[0].startsWith(home + '#mount?receive='));
  assert.ok(!f.opened[0].includes('discard-here'));
});

test('接收页按原文档和票据中转，多片 PDF 与中文笔记逐字节一致，完成后票据失效', async () => {
  const f = fixture();
  await f.open();
  const target = f.target();
  await target.ready({ origin: 'https://example.invalid' });
  await target.ready({ source: {} });
  await target.ready({ data: { ticket: 'wrong', channel: 'night-ready' } });
  assert.equal(f.relayed.length, 0);
  await target.ready();
  const delivered = f.messages.at(-1);
  assert.equal(delivered.kind, 'files');
  assert.equal(delivered.course, '999');
  assert.equal(delivered.title, '示例课程');
  assert.equal(delivered.files.length, 2);
  assert.ok(f.messages.every((m) => m.to === new URL(home).origin && m.ticket === target.ticket));
  assert.deepEqual(
    f.relayed.map((m) => m.kind),
    ['meta', 'read', 'read', 'read', 'read', 'finish'],
  );
  assert.ok(f.relayed.every((m) => m.tab === 7 && m.doc === 'doc7'));
  assert.deepEqual(
    f.relayed.filter((m) => m.kind === 'read').map((m) => [m.index, m.offset]),
    [
      [0, 0],
      [0, chunk],
      [0, 2 * chunk],
      [1, 0],
    ],
  );
  for (const [i, data] of [f.bytes, f.note].entries()) {
    const file = delivered.files[i];
    assert.equal(file.name, ['一.pdf', '二.md'][i]);
    assert.deepEqual(new Uint8Array(await file.arrayBuffer()), data);
  }
  assert.equal(await target.send({ kind: 'meta' }), undefined);
  assert.equal(await f.direct({ kind: 'meta', key: f.relayed[0].key }), undefined);
});

test('票据限定标签页、页面和扩展，拒绝无效偏移、错误中转标识、过期及已关闭的传输', async () => {
  const f = fixture();
  await f.open();
  const target = f.target();
  const msg = { kind: 'meta' };
  assert.equal(await target.send({ ...msg, ticket: 'invalid' }), undefined);
  for (const sender of [{ tab: { id: 9 } }, { frameId: 2 }, { id: 'other' }, { url: home + 'elsewhere/' }]) {
    assert.equal(await target.send(msg, sender), undefined);
  }
  assert.equal(f.relayed.length, 0);
  assert.equal((await target.send(msg)).entries.length, 2);
  assert.equal(await f.direct({ ...msg, key: 'wrong' }), undefined);
  assert.equal(await f.direct({ ...msg, key: f.relayed[0].key }, 'other'), undefined);
  for (const offset of [-1, 0.5, f.bytes.length]) {
    assert.equal(await target.send({ kind: 'read', index: 0, offset }), undefined);
  }
  const count = f.relayed.length;
  f.expire();
  assert.equal(await target.send(msg), undefined);
  assert.equal(f.relayed.length, count);
  await target.ready();
  assert.equal(f.messages.at(-1).kind, 'failed');
  for (const id of [7, 8]) {
    const g = fixture();
    await g.open();
    const tab = g.target();
    g.onRemove(id);
    assert.equal(await tab.send(msg), undefined);
    assert.equal(g.relayed.length, 0);
  }
});

test('登录页、空文件和伪装成 PDF 的文本不会被传至夜读', async () => {
  const url = origin + '/files/1/download';
  for (const content of ['<html>test</html>', '', 'not a pdf']) {
    const f = setup([row(url, '课程.pdf')], new Map([[url, content]]));
    await f.open();
    assert.equal(f.opened.length, 0);
    assert.match(f.ui['[role=status]'].textContent, /未完成/);
  }
});
