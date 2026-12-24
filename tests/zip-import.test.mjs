import { copyFiles, canIndex, readSource } from '../src/lib/index-course.js';
import { studyTree } from '../src/lib/study-tree.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { zipSync, strToU8 } from 'fflate';
import { unpackFiles } from '../src/lib/zip-import.js';

const archive = (bytes) => new File([bytes], 'Canvas.ZIP');
const zip = (files, options) => archive(zipSync(files, options));
const bytes = strToU8('课堂笔记');
const doc = new File([bytes], '本地.txt', { lastModified: 12345 });

test('普通文件与 Canvas ZIP 混选，保留路径和文件名，同名不覆盖，Office 原件不展开', async () => {
  const office = zipSync({ 'word/document.xml': strToU8('<document/>') });
  const { files, skipped } = await unpackFiles([
    doc,
    zip(
      {
        '第一讲/笔记.md': bytes,
        '第二讲/笔记.md': strToU8('另一份'),
        '大纲.PDF': [strToU8('%PDF-1.7'), { level: 0 }],
        '资料.docx': office,
        '资料.pptx': office,
        '__MACOSX/另存.md': bytes,
        '视频.mp4': bytes,
        '藏书.zip': office,
        '空.txt': new Uint8Array(0),
        '.隐藏/notes.txt': bytes,
        '文档/~$草稿.docx': bytes,
      },
      { comment: 'Canvas' },
    ),
  ]);
  assert.equal(skipped, 6);
  assert.equal(files.length, 6);
  assert.equal(files[0].lastModified, 12345);
  assert.equal(files[1].name, '笔记.md');
  assert.equal(files[2].sourcePath, '第二讲/笔记.md');
  assert.equal(await files[1].text(), '课堂笔记');
  assert.equal(await files[2].text(), '另一份');
  assert.equal(files[3].type, 'application/pdf');
  assert.deepEqual(new Uint8Array(await files[4].arrayBuffer()), office);
  assert.match(files[5].type, /presentation/);
});

test('拒绝路径穿越、绝对路径与加密包', async () => {
  for (const path of ['../记录.txt', 'a/../../记录.txt', 'a\\..\\记录.txt', '/etc/notes.md', 'C:/notes.md']) {
    await assert.rejects(unpackFiles([zip({ [path]: bytes })]), /路径/);
  }
  const payload = zipSync({ 'a.md': bytes });
  const central = payload.length - 22 - (46 + 4);
  payload[central + 8] |= 1;
  await assert.rejects(unpackFiles([archive(payload)]), /加密/);
});

test('遇到截断、CRC 错误和声明长度不符即终止，不返回半份目录', async () => {
  const payload = zipSync({ 'a.md': bytes }, { level: 0 });
  await assert.rejects(unpackFiles([doc, archive(payload.subarray(0, -5))]), /损坏/);
  payload[34] ^= 1;
  await assert.rejects(unpackFiles([doc, archive(payload)]), /损坏/);
  const forged = zipSync({ 'a.md': new Uint8Array(4096).fill(65) });
  const view = new DataView(forged.buffer);
  view.setUint32(22, 4, true);
  view.setUint32(forged.length - 22 - 50 + 24, 4, true);
  await assert.rejects(unpackFiles([archive(forged)]), /损坏/);
});

test('限制批次文件数、输入和展开总量，空目录给出可理解的反馈', async () => {
  await assert.rejects(unpackFiles(Array(301).fill(doc)), /300 份/);
  await assert.rejects(unpackFiles([{ size: 101 * 1024 * 1024 }]), /100 MB/);
  await assert.rejects(unpackFiles([zip({ 'nested.zip': bytes })]), /没有找到/);
  // Four ordinary files consume the budget, then a compressed text exceeds it.
  const almostFull = new File([new Uint8Array(25 * 1024 * 1024 - 1000)], 'source.pdf');
  const smallZip = zip({ 'notes.txt': new Uint8Array(5000).fill(65) });
  await assert.rejects(unpackFiles([...Array(4).fill(almostFull), smallZip]), /展开后超过 100 MB/);
});

test('多块 Deflate 资料能完整解出', async () => {
  const large = new Uint8Array(240000);
  for (let i = 0; i < large.length; i += 60000) crypto.getRandomValues(large.subarray(i, i + 60000));
  const { files } = await unpackFiles([zip({ 'test.pdf': large })]);
  assert.deepEqual(new Uint8Array(await files[0].arrayBuffer()), large);
});

test('ZIP 目录保留，旧资料按内容去重，Office 仅取回原件，PDF 仍为原排版', async () => {
  const office = zipSync({ 'ppt/slides/slide1.xml': bytes });
  const input = zip({
    '第一讲/课堂笔记.md': bytes,
    '第二讲/课件.pptx': office,
    '第二讲/课件.pdf': strToU8('%PDF-1.7'),
  });
  const { files } = await unpackFiles([input]);
  const { books } = await copyFiles([], files);
  assert.equal((await copyFiles(books, files)).duplicates, 3);
  assert.deepEqual(
    studyTree(books).map((group) => group.topic),
    ['第一讲', '第二讲'],
  );
  assert.deepEqual(await readSource({}, books[0]), { content: '课堂笔记' });
  assert.equal(canIndex(books[1]), false);
  assert.equal((await readSource({}, books[1])).needsPdf, true);
  assert.deepEqual(new Uint8Array(await books[1].file.arrayBuffer()), office);
  assert.equal((await readSource({}, books[2])).type, 'application/pdf');
});
