import { Inflate } from 'fflate';
import { limit } from './mounts.js';

const batchLimit = 100 * 1024 * 1024;
const mime = {
  pdf: 'application/pdf',
  txt: 'text/plain',
  md: 'text/markdown',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};
function contentType(path) {
  const ext = path.match(/\.([a-z]+)$/i)?.[1].toLowerCase();
  return Object.hasOwn(mime, ext) ? mime[ext] : null;
}
const decoder = new TextDecoder('utf-8', { fatal: true });
const broken = () => Error('ZIP 内容损坏或格式不完整，请重新下载。');

function checkedPath(name) {
  const path = name.replaceAll('\\', '/').normalize('NFC');
  if (
    path.length > 1024 ||
    /^\/|^[A-Za-z]:|[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(path) ||
    path.split('/').includes('..')
  ) {
    throw Error('压缩包包含不安全的文件路径，已停止导入。');
  }
  return path;
}

function allowed(path, size) {
  return (
    size > 0 &&
    size <= limit &&
    !!contentType(path) &&
    !path.split('/').some((part) => /^(?:\.|~\$|__MACOSX$)/i.test(part))
  );
}

// ZIP includes a CRC-32 for each file. Verify it before showing the import preview.
const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let i = 0; i < 8; i++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  return value;
});
function crc32(data) {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) crc = (crc >>> 8) ^ crcTable[(crc ^ data[i]) & 255];
  return ~crc >>> 0;
}

function inflateChecked(input, size) {
  const output = new Uint8Array(size);
  let written = 0;
  const reader = new Inflate((chunk) => {
    if (written + chunk.length > size) throw broken();
    output.set(chunk, written);
    written += chunk.length;
  });
  // Bound each decompression step, even if the archive understates its output size.
  for (let i = 0; i < input.length; i += 4096) {
    reader.push(input.subarray(i, i + 4096), i + 4096 >= input.length);
  }
  if (written !== size) throw broken();
  return output;
}

function* entries(data, budget) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const u16 = (offset) => view.getUint16(offset, true);
  const u32 = (offset) => view.getUint32(offset, true);
  // Locate the end-of-central-directory record. ZIP comments are at most 65,535 bytes.
  let end = data.length - 22;
  while (
    end >= 0 &&
    end >= data.length - 65557 &&
    (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== data.length)
  )
    end--;
  if (end < 0 || end < data.length - 65557) throw broken();
  const count = u16(end + 10);
  let offset = u32(end + 16);
  const central = offset;
  if (u32(end + 4) !== 0 || u16(end + 8) !== count || count === 0xffff || central === 0xffffffff)
    throw Error('请使用普通 ZIP 文件，暂不支持分卷或 ZIP64。');
  if (offset + u32(end + 12) !== end) throw broken();
  budget.entries += count;
  if (budget.entries > 2000) throw Error('目录条目超过 2000 项，请分批导入。');
  for (let i = 0; i < count; i++) {
    if (offset + 46 > end || u32(offset) !== 0x02014b50) throw broken();
    const flags = u16(offset + 8),
      method = u16(offset + 10),
      crc = u32(offset + 16);
    const packed = u32(offset + 20),
      size = u32(offset + 24),
      nameLength = u16(offset + 28);
    const local = u32(offset + 42),
      type = u32(offset + 38) >>> 28;
    if (flags & 0x41 || method === 99) throw Error('ZIP 中有加密文件，请在本机解密后再导入。');
    const bytes = data.subarray(offset + 46, offset + 46 + nameLength);
    offset += 46 + nameLength + u16(offset + 30) + u16(offset + 32);
    if (offset > end || !nameLength || local + 30 > central || u32(local) !== 0x04034b50) throw broken();
    if (
      u16(local + 6) !== flags ||
      u16(local + 8) !== method ||
      u16(local + 26) !== nameLength ||
      bytes.some((v, k) => v !== data[local + 30 + k])
    )
      throw broken();
    const start = local + 30 + nameLength + u16(local + 28);
    if (start + packed > central) throw broken();
    let name;
    try {
      name = decoder.decode(bytes);
    } catch {
      throw Error('ZIP 文件名编码无法识别，请使用 UTF-8 重新压缩。');
    }
    const path = checkedPath(name);
    if (path.endsWith('/')) continue;
    if (type === 10 || !allowed(path, size)) {
      budget.skipped++;
      continue;
    }
    if (method !== 0 && method !== 8) throw Error('仅支持存储和 Deflate 压缩方式，请重新打包。');
    if (!(flags & 8) && (u32(local + 14) !== crc || u32(local + 18) !== packed || u32(local + 22) !== size))
      throw broken();
    yield { path, packed: data.subarray(start, start + packed), size, method, crc };
  }
  if (offset !== end) throw broken();
}

function reserve(budget, size) {
  if (++budget.files > 300) throw Error('可导入文件超过 300 份，请分批导入。');
  budget.total += size;
  if (budget.total > batchLimit) throw Error('本批资料展开后超过 100 MB，请分批导入。');
}

export async function unpackFiles(files) {
  const input = Array.from(files);
  if (input.length > 2000 || input.reduce((n, f) => n + f.size, 0) > batchLimit)
    throw Error('单次选择的资料不得超过 100 MB 或 2000 项，请分批导入。');
  const result = [];
  const budget = { entries: 0, files: 0, total: 0, skipped: 0 };
  for (const file of input) {
    const path = checkedPath(file.webkitRelativePath || file.name);
    if (!/\.zip$/i.test(path)) {
      if (++budget.entries > 2000) throw Error('目录条目超过 2000 项，请分批导入。');
      if (!allowed(path, file.size)) {
        budget.skipped++;
        continue;
      }
      reserve(budget, file.size);
      const plain = new File([file], path.split('/').pop(), {
        type: file.type,
        lastModified: file.lastModified,
      });
      result.push(Object.assign(plain, { sourcePath: path }));
      continue;
    }
    const data = new Uint8Array(await file.arrayBuffer());
    for (const item of entries(data, budget)) {
      reserve(budget, item.size);
      let contents;
      try {
        contents = item.method ? inflateChecked(item.packed, item.size) : item.packed;
      } catch {
        throw broken();
      }
      if (contents.length !== item.size || crc32(contents) !== item.crc) throw broken();
      const name = item.path.split('/').pop();
      const type = contentType(name);
      const output = new File([contents], name, { type, lastModified: file.lastModified });
      result.push(Object.assign(output, { sourcePath: item.path }));
      if (result.length % 8 === 0 || item.size > 1024 * 1024)
        await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  if (!result.length && input.length)
    throw Error('没有找到可用资料。请选非空的 PDF、Markdown、TXT、DOCX 或 PPTX，每份不超过 25 MB。');
  return { files: result, skipped: budget.skipped };
}
