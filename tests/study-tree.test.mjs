import {test} from 'node:test';
import assert from 'node:assert/strict';
import {studyTree,reviewQueue,promptFor} from '../src/lib/study-tree.js';

test('无考试的文学课按目录和类别展开，自检优先待复习并跳过未开放文件',()=>{
  const books=['诗歌/笔记.md','小说/人物.md','散文.md','未开放.md'].map((id,i)=>({id,category:'课堂笔记',format:'md',locked:i===3}));
  assert.deepEqual(studyTree(books).map(x=>x.topic),['诗歌','小说','课堂笔记']);
  const marks=new Map([[books[0].id,'done'],[books[2].id,'again']]);
  assert.deepEqual(reviewQueue(books,marks),[books[2],books[1],books[0]]);
  assert.match(promptFor(books[0]),/例子/);
});
