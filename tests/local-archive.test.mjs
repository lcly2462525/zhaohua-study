import test from 'node:test';
import assert from 'node:assert/strict';
import {openArchive,archiveFromSelection} from '../src/lib/local-archive.js';
import {createHash} from 'node:crypto';

test('本机归档只在点开时读取正文，拒绝目录外对象和同长度错误内容', async()=>{
  const key=createHash('sha256').update('abc').digest('hex');
  const library={format:'night.library.v1',courses:{finance:{files:{}},se:{files:{}}},objects:{[key]:{mime:'text/plain',bytes:3}}};
  let content='abc';
  const requested=[];
  const archive=await openArchive(async name=>{
    requested.push(name);
    return new Blob([name==='_library.json'?JSON.stringify(library):content]);
  });
  assert.deepEqual(requested,['_library.json']);
  await assert.rejects(archive.read('0'.repeat(64)));
  assert.equal(requested.length,1);
  assert.equal(await (await archive.read(key)).text(),'abc');
  content='def';
  await assert.rejects(archive.read(key),/校验/);
});
test('选择错误层级时不扫描子目录中的私有索引', async()=>{
  await assert.rejects(archiveFromSelection([{name:'_library.json',webkitRelativePath:'parent/objects/_library.json'}]),/文件夹/);
});
