import test from 'node:test';
import assert from 'node:assert/strict';
import {propose,latestMisses} from '../src/lib/replan.js';
import {identity,keyFor,scan} from '../src/lib/mounts.js';

test('身份、课程与记录类型分别隔离',()=>{
  const keys=new Set();
  for(const user of [null,{username:'guest'},{username:'A.B'}]){
    for(const course of ['se','finance'])for(const field of ['saved','plan'])
      keys.add(keyFor(identity(user),course,field));
  }
  assert.equal(keys.size,12);
});

const base={topics:'abcdef'.split('').map(id=>({id})),start:'2026-12-16',target:'2026-12-17',minutes:50,plan:[]};
test('一天两项，重排保留完成时间，不改原数据',()=>{
  const {next,omitted}=propose(base);
  assert.deepEqual(next.map(x=>x.topic),['a','b']);
  assert.equal(omitted.length,4);
  const old=Object.freeze({topic:'f',date:'2026-12-13',done:true,completedOn:'2026-12-14'});
  const plan=Object.freeze([old,...next]);
  const draft=propose({...base,plan,minutes:25,misses:{e:2}});
  assert.deepEqual(draft.next,[old,{topic:'e',date:base.start,done:false}]);
  assert.equal(plan.length,3);
  assert.equal(propose({...base,plan,target:''}).next.length,6);
  assert.deepEqual(propose({...base,plan,target:base.start}).next,[old]);
});
test('已订正题目不再累计为薄弱点',()=>{
  const record=(question,correct)=>({question,correct,topic:'a'});
  assert.deepEqual(latestMisses([record(1,false),record(1,true),record(2,false)]),{a:1});
});
test('扫描子目录不读正文、不索引隐藏文件和视频',async()=>{
  const file={kind:'file',getFile(){assert.fail('不得提前打开文件')}};
  const dir=entries=>({kind:'directory',requestPermission:async()=>'granted',entries:()=>entries});
  const root=dir([['.secret.txt',file],['课堂',dir([['A.pdf',file],['直播.mp4',file]])]]);
  assert.deepEqual((await scan(root)).map(b=>b.id),['课堂/A.pdf']);
});
