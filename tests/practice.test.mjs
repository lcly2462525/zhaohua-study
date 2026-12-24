import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {questions,topics} from '../src/data/study.js';
import {financeQuestions,financeTopics} from '../src/data/finance-atlas.js';
import {pendingReviews,readingFor,selectQuestions,startRound} from '../src/lib/practice.js';
import {latestMisses} from '../src/lib/replan.js';

const data=name=>JSON.parse(readFileSync(new URL('../src/data/'+name+'.json',import.meta.url)));
const decks=[
  [questions,topics,data('online-software-books')],
  [financeQuestions,financeTopics,[...data('finance-catalog'),...data('public-sample-books')]]
];
test('每个主题有至少两道自拟题，答案和来源可用',()=>{
  for(const [qs,ts,books] of decks){
    assert.equal(new Set(qs.map(q=>q.id)).size,qs.length);
    for(const topic of ts) assert.ok(qs.filter(q=>q.topic===topic.id).length>=2);
    for(const q of qs){
      assert.ok(q.options[q.answer]&&q.why);
      const links=readingFor(q,ts);
      assert.ok(links.length);
      for(const ref of links){
        const book=books.find(b=>b.id===ref.id);
        assert.ok(book&&!book.locked,ref.id);
        if(ref.page)assert.ok(ref.page>0&&ref.page<=(book.pages||data('finance-files')[ref.id]?.pages),ref.id);
      }
    }
  }
});
test('用例边界跨章节找第 66 页，久期定位第 27 页，课程顺序不影响引用',()=>{
  assert.deepEqual(readingFor(questions.find(q=>q.id==='q4'),[...topics].reverse())[0],{id:'canvas-file-14116659',page:66});
  assert.deepEqual(readingFor(financeQuestions.find(q=>q.id==='mf-q-duration'),financeTopics)[0],{id:'f-13915272',page:27});
});
test('先新题、再错题，订正后保留作答历史，整组与重练相互独立',()=>{
  const pool=questions.slice(0,3);
  const history=pool.slice(0,2).map((q,i)=>({question:q.id,topic:q.topic,correct:i===0,at:i}));
  const ids=selectQuestions(pool,history).map(q=>q.id);
  assert.deepEqual(ids,['q3','q2','q1']);
  const round=startRound(pool);
  const retry=startRound(pendingReviews(pool,history,['q2']),'missed');
  assert.deepEqual(retry.ids,['q2']);
  history.push({...history[1],correct:true,at:3});
  assert.equal(history.length,3);
  assert.deepEqual(pendingReviews(pool,history,['q2']),[]);
  assert.deepEqual(latestMisses(history),{});
  assert.deepEqual(round.ids,['q1','q2','q3']);
});
