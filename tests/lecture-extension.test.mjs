import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

// Only the packaged scripts are read from disk. The three VM contexts have
// no real DOM, browser APIs, storage, fetch, credentials or media elements.
const [captions, lecture, outbox, bridge, receive] = await Promise.all(
  ['captions', 'lecture', 'outbox', 'bridge', 'receive'].map(
    async (name) =>
      new vm.Script(await readFile(new URL('../canvas-extension/' + name + '.js', import.meta.url), 'utf8'), {
        filename: name + '.js',
      }),
  ),
);
const source = {
  id: 'fixture',
  tab: { id: 17 },
  documentId: 'doc17',
  frameId: 0,
  url: 'https://v.sjtu.edu.cn/jy-application-resourcemanage-ui/#/play-center',
};
const home = 'https://lcly2462525.github.io/zhaohua-study/';
const trusted = { isTrusted: true };
const firstRows = [
  ['0:05', ' 一朵花\n两片叶 '],
  ['0:05', '同秒续句'],
  ['1:00', '示例甲'],
  ['02:30', '示例乙'],
  ['00:04:59', '<原样保留>'],
];
const firstText = [
  '[00:00:05] 一朵花 两片叶',
  '[00:00:05] 同秒续句',
  '[00:01:00] 示例甲',
  '[00:02:30] 示例乙',
  '[00:04:59] <原样保留>',
].join('\n');

function node(children = {}) {
  return {
    style: {},
    querySelector: (key) => children[key] ?? null,
    append(...items) {
      this.items = items;
    },
    replaceChildren(...items) {
      this.items = items;
    },
  };
}

function classroom() {
  const state = {
    title: ' 虚构的植物课 ',
    start: '2099-01-02 08:15',
    period: '第 1 节',
    active: '语音',
    visible: true,
    search: '',
    rows: structuredClone(firstRows),
  };
  const tabs = ['节次', '语音'].map((innerText) => ({
    innerText,
    click() {
      state.active = innerText;
    },
    classList: { contains: (key) => key === 'active' && state.active === innerText },
  }));
  const text = (innerText) => ({ innerText });
  const panel = {
    getClientRects: () => (state.visible ? [{}] : []),
    querySelector: (key) => (key === '.search-wrapper input' ? { value: state.search } : null),
    querySelectorAll(key) {
      assert.equal(key, '.caption-scroll-wrapper .caption-card');
      return state.rows.map(([stamp, raw]) =>
        node({ '.time-wrapper': text(stamp), '.caption-text': text(raw) }),
      );
    },
  };
  const ui = Object.fromEntries(
    ['section', 'ol', '#msg', '#open', '#count', '#close', '#add', '#more', '#send'].map((key) => [
      key,
      node(),
    ]),
  );
  ui.section.hidden = true;
  const document = {
    body: node(),
    createElement: () => ({ ...node(), attachShadow: () => node(ui) }),
    querySelectorAll(key) {
      assert.equal(key, '.module-tab .tab-item');
      return tabs;
    },
    querySelector(key) {
      const selected = node({ '.list-item__right-top .title': text(state.period) });
      selected.textContent = state.period + ' ' + (state.selection ?? state.start) + ' 至 10:00';
      return (
        {
          '.ai-caption-wrapper': panel,
          '.module-tab .tab-item.active': tabs.find((tab) => tab.innerText === state.active),
          '.course-list-wrapper .list-item.selected': selected,
          'header .tecl-info .top': text(state.title),
          'header .tecl-info .time': text(state.start + ' - 10:00'),
          '.control-btn.control-text': text('00:05 / 05:00'),
        }[key] ?? null
      );
    },
  };
  return { state, ui, document };
}

function dispatch(listener, data, sender) {
  return new Promise((resolve) => {
    const asyncResponse = listener(structuredClone(data), sender, (reply) => resolve(structuredClone(reply)));
    if (asyncResponse !== true) resolve(undefined);
  });
}

function setup() {
  const { state, ui, document } = classroom();
  const opened = [],
    relays = [],
    messages = [],
    timers = [];
  const globals = { URL, Blob, File, atob, btoa, crypto };
  let background, reader;
  bridge.runInNewContext({
    ...globals,
    chrome: {
      runtime: {
        id: source.id,
        onMessage: {
          addListener(fn) {
            background = fn;
          },
        },
      },
      tabs: {
        onRemoved: { addListener() {} },
        async create({ url }) {
          opened.push(url);
          return { id: 18 };
        },
        async sendMessage(tab, msg, options) {
          relays.push({ tab, doc: options.documentId, ...msg });
          return dispatch(reader, msg, { id: source.id });
        },
      },
    },
  });
  const ctx = vm.createContext({
    ...globals,
    document,
    location: new URL(source.url),
    window: { addEventListener() {} },
    setTimeout(fn, ms) {
      if (ms >= 90000) timers.push(fn);
      else {
        state.wait?.();
        fn();
      }
    },
    chrome: {
      runtime: {
        id: source.id,
        onMessage: {
          addListener(fn) {
            reader = fn;
          },
        },
        sendMessage: (msg) => dispatch(background, msg, source),
      },
    },
  });
  for (const script of [captions, outbox, lecture]) script.runInContext(ctx);
  async function deliver() {
    assert.equal(opened.length, 1);
    assert.ok(opened[0].startsWith(home + '#mount?receive='));
    const location = new URL(opened[0]);
    const ticket = location.hash.split('=')[1];
    const sender = { id: source.id, tab: { id: 18 }, frameId: 0, url: opened[0] };
    let listener;
    const window = {
      addEventListener(_, fn) {
        listener = fn;
      },
      removeEventListener(_, fn) {
        if (listener === fn) listener = undefined;
      },
      postMessage(data, origin) {
        messages.push({ ...data, origin });
      },
    };
    receive.runInNewContext({
      ...globals,
      window,
      location,
      chrome: { runtime: { sendMessage: (msg) => dispatch(background, msg, sender) } },
    });
    await listener({ source: window, origin: location.origin, data: { channel: 'night-ready', ticket } });
    assert.ok(
      messages.every(
        (m) => m.ticket === ticket && m.origin === location.origin && m.channel === 'night-files',
      ),
    );
    return messages.at(-1);
  }
  return {
    state,
    ui,
    opened,
    relays,
    messages,
    deliver,
    timers,
    read: () => vm.runInContext('lectureText.read(document)', ctx),
    click: (key, event = trusted) => ui['#' + key].onclick(event),
  };
}

test('语音合并段按原时间顺序规范化，同秒逐段保留，文件名取自日期和节次', () => {
  const f = setup();
  const item = f.read();
  assert.equal(item.title, '虚构的植物课');
  assert.equal(item.id, '2099-01-02 08:15');
  assert.equal(item.name, '2099-01-02 第1节 课堂文字（网页合并段）.txt');
  assert.equal(item.text, firstText);
  assert.equal(item.info, '5 段 · 00:00:05 – 00:04:59');
  f.state.period = '其他节次';
  f.state.rows = [['01:30', '短段']];
  assert.equal(f.read().name, '2099-01-02 08时15分 课堂文字（网页合并段）.txt');
  assert.match(f.read().info, /覆盖待核实/);
});

test('拒绝搜索结果、空段、未展示语音、课次不一致、倒序和异常时间，不暂存也不传输', async () => {
  for (const [patch, reason] of [
    [{ search: '示例' }, /搜索/],
    [{ visible: false }, /语音/],
    [{ rows: [] }, /暂时没有/],
    [{ selection: '2099-01-02 09:00' }, /课次/],
    [{ title: ' ' }, /课次/],
    [{ start: '日期未知' }, /课次/],
    [
      {
        rows: [
          ['01:00', '甲'],
          ['00:20', '乙'],
        ],
      },
      /时间/,
    ],
    [{ rows: [['0:60', '甲']] }, /时间/],
    [{ rows: [['05:06', '超长']] }, /时间/],
    [{ rows: [['0:00', '  ']] }, /段落/],
  ]) {
    const f = setup();
    Object.assign(f.state, patch);
    f.click('open');
    await f.click('add');
    assert.match(f.ui['#msg'].textContent, reason);
    assert.equal(f.ui.ol.items.length, 0);
    assert.equal(f.ui['#send'].disabled, true);
    await f.click('send');
    assert.equal(f.opened.length, 0);
  }
});

test('切换节次时拒绝加载中、跨课程和旧字幕，同节重复收录不覆盖，支持移除', async () => {
  const f = setup();
  f.click('open', { isTrusted: false });
  assert.equal(f.ui.section.hidden, true);
  f.click('open');
  await f.click('add', { isTrusted: false });
  assert.equal(f.ui.ol.items.length, 0);
  let waits = 0;
  f.state.wait = () => {
    if (++waits === 2) f.state.rows = [['00:10', '仍在变动']];
  };
  await f.click('add');
  assert.match(f.ui['#msg'].textContent, /仍在加载/);
  assert.equal(f.ui.ol.items.length, 0);
  await f.click('add');
  await f.click('add');
  assert.match(f.ui['#msg'].textContent, /已在列表/);
  f.state.rows = firstRows;
  await f.click('add');
  assert.match(f.ui['#msg'].textContent, /文字有变化/);
  Object.assign(f.state, { period: '第2节', start: '2099-01-02 09:15', rows: [['00:10', '仍在变动']] });
  await f.click('add');
  assert.match(f.ui['#msg'].textContent, /完全相同/);
  f.state.title = '另一门虚构课';
  await f.click('add');
  assert.match(f.ui['#msg'].textContent, /课程不同/);
  assert.equal(f.ui.ol.items.length, 1);
  f.ui.ol.items[0].items[1].onclick(trusted);
  assert.equal(f.ui.ol.items.length, 0);
});

test('先收后节再收前节，Chrome 中转按开课时间送出两份 TXT，跨片中文逐字节一致且无 Canvas 编号', async () => {
  const f = setup();
  const second = '虚构文字'.repeat(34000);
  Object.assign(f.state, { period: '第2节', start: '2099-01-02 09:15', rows: [['01:20', second]] });
  f.click('open');
  await f.click('add');
  f.click('more');
  assert.equal(f.state.active, '节次');
  assert.equal(f.ui.section.hidden, true);
  Object.assign(f.state, { period: '第1节', start: '2099-01-02 08:15', rows: firstRows });
  f.click('open');
  await f.click('add');
  assert.equal(f.state.active, '语音');
  assert.equal(f.ui.ol.items.length, 2);
  await f.click('send', { isTrusted: false });
  assert.equal(f.opened.length, 0);
  await f.click('send');
  assert.equal(f.ui['#add'].disabled, true);
  const result = await f.deliver();
  assert.equal(result.kind, 'files');
  assert.equal(result.course, null);
  assert.equal(result.title, '虚构的植物课');
  assert.equal(result.files.length, 2);
  assert.deepEqual(
    f.messages.map((m) => m.kind),
    ['progress', 'progress', 'files'],
  );
  assert.ok(f.relays.every((r) => r.tab === 17 && r.doc === 'doc17'));
  assert.deepEqual(
    f.relays.map((r) => r.kind),
    ['meta', 'read', 'read', 'read', 'finish'],
  );
  assert.deepEqual(
    f.relays.filter((r) => r.kind === 'read').map((r) => [r.index, r.offset]),
    [
      [0, 0],
      [1, 0],
      [1, 384 * 1024],
    ],
  );
  for (const [i, expected] of [firstText, '[00:01:20] ' + second].entries()) {
    const file = result.files[i];
    assert.equal(file.name, '2099-01-02 第' + (i + 1) + '节 课堂文字（网页合并段）.txt');
    assert.equal(file.type, 'text/plain');
    assert.deepEqual(new Uint8Array(await file.arrayBuffer()), new TextEncoder().encode(expected));
  }
  assert.equal(f.ui.ol.items.length, 0);
  assert.match(f.ui['#msg'].textContent, /已送出/);
});

test('未收到完成确认时传输超时保留暂存', async () => {
  const f = setup();
  f.click('open');
  await f.click('add');
  await f.click('send');
  f.timers[0]();
  assert.equal(f.ui.ol.items.length, 1);
  assert.equal(f.ui['#send'].disabled, false);
  assert.match(f.ui['#msg'].textContent, /过期/);
});
