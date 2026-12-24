import React,{useState} from 'react';
import {ArrowRight,Check} from 'lucide-react';
import {Button} from './components/ui/button';
import ReadingSelect from './components/ui/reading-select';
import {useCourse} from './courses';
import {latestByQuestion,readingFor,selectQuestions,startRound} from './lib/practice';
import './practice.css';

function Sources({question,retrying}){
  const {topics,byId,itemHref}=useCourse();
  return <div className="practice-links">
    {readingFor(question,topics).map(({id,page})=>{
      const book=byId.get(id);
      if(!book)return null;
      const params=new URLSearchParams({from:'practice'});
      if(page)params.set('page',page);
      if(retrying)params.set('retry','1');
      const name=page?'课件 · 第 '+page+' 页':book.category==='示例笔记'?'公开示例':book.category;
      return <a className="more" key={id} href={itemHref(book)+'?'+params} title={book.label}>{name} ↗</a>;
    })}
  </div>;
}

export default function Practice({history,record,round,setRound,queue,setQueue,retrying}){
  const {questions,topics,title,path}=useCourse();
  const latest=latestByQuestion(history);
  const [scope,setScope]=useState(round?.scope||'all');
  const mistakes=questions.filter(q=>latest.get(q.id)?.correct===false);
  const pool=scope==='all'?questions:scope==='missed'?mistakes:questions.filter(q=>q.topic===scope);
  const run=round?.ids?.map(id=>questions.find(q=>q.id===id));
  const start=()=>setRound(startRound(selectQuestions(pool,history),scope));
  const heading=<div className="page-title"><div><p>{title}</p><h1>练习自检</h1></div>
    <span className="muted">{history.length} 次作答 · {mistakes.length} 道待订正</span></div>;

  if(!run?.length||run.some(q=>!q))return <>{heading}<section className="practice-box">
    <p className="eyeline">自拟练习</p><h2>选一个主题，试试理解到哪一步。</h2>
    <p>每组最多三题，优先出没做过的题。答错后可以回看资料，也可以单独重练。</p>
    <div className="field">练习范围<ReadingSelect label="练习范围" value={scope} onValueChange={setScope}
      options={[['all','全部主题'],['missed','待订正 · '+mistakes.length],...topics.map(t=>[t.id,t.name])]}/></div>
    <Button disabled={!pool.length} onClick={start}>{pool.length?'开始自检':scope==='missed'?'暂无待订正题目':'当前主题暂无题目'} <ArrowRight/></Button>
  </section></>;

  const {index,pick,checked,score}=round;
  const q=run[index];
  const exit=()=>{
    setRound(null);
    if(retrying)location.hash=path('plan');
    else setScope('all');
  };
  if(!q&&retrying)return <>{heading}<section className="practice-box">
    <h2>{score?'已订正，已移出错题待办':'这道题还在复习安排里'}</h2>
    <div className="actions">
      <Button onClick={exit}>返回复习安排</Button>
      {!score&&<Button variant="outline" onClick={()=>setRound(startRound(run,'missed'))}>再试一次</Button>}
      <Button variant="ghost" onClick={()=>{setRound(null);location.hash=path('practice')}}>回到日常练习</Button>
    </div>
  </section></>;
  if(!q)return <>{heading}<section className="practice-box">
    <Check/><h2>这组答对了 {score} / {run.length} 题</h2>
    <p>{mistakes.length?'待订正的主题会在生成复习安排时优先出现。':'目前没有待订正的题目。'}</p>
    <div className="actions">
      {pool.length>0&&<Button onClick={start}>{pool.every(x=>run.includes(x))?'重做本组':'再练一组'}</Button>}
      <Button variant="outline" asChild><a href={path('plan')}>查看复习安排</a></Button>
      <Button variant="ghost" onClick={exit}>换个主题</Button>
    </div>
  </section></>;

  const correct=pick===q.answer;
  const queued=queue.includes(q.id);
  const update=fields=>setRound(prev=>({...prev,...fields}));
  function check(){
    if(checked||pick===null)return;
    record({question:q.id,topic:q.topic,pick,correct,at:Date.now()});
    if(correct)setQueue(ids=>ids.filter(id=>id!==q.id));
    update({checked:true,score:score+Number(correct)});
  }
  return <>{heading}<section className="practice-box">
    <div className="practice-top"><p className="eyeline">{topics.find(t=>t.id===q.topic)?.name} · {index+1} / {run.length}</p>
      <Button size="sm" variant="ghost" onClick={exit}>{retrying?'返回安排':'结束本组'}</Button></div>
    <h2>{q.stem}</h2>
    <div className="answers">{q.options.map((o,j)=><Button key={o} variant="outline"
      className={'answer '+(checked&&j===q.answer?'right':pick===j?(checked?'incorrect':'chosen'):'')}
      aria-pressed={pick===j} disabled={checked} onClick={()=>update({pick:j})}>
      <span>{String.fromCharCode(65+j)}</span>{o}</Button>)}</div>
    {!checked?<Button disabled={pick===null} onClick={check}>核对答案</Button>:<>
      <div className="explain"><strong role="status">{correct?'答对了':'正确答案是 '+String.fromCharCode(65+q.answer)}</strong>
        <p>{q.why}</p><Sources question={q} retrying={retrying}/></div>
      <div className="actions">
        <Button onClick={()=>update({index:index+1,pick:null,checked:false})}>{index+1===run.length?'查看结果':'下一题'} <ArrowRight/></Button>
        {!correct&&!retrying&&(latest.get(q.id)?.correct?<span className="muted">已在重练中订正</span>:queued?<Button asChild variant="outline"><a href={path('plan')}>已加入 · 查看安排</a></Button>
          :<Button variant="outline" onClick={()=>setQueue(ids=>[...new Set([...ids,q.id])])}>加入复习安排</Button>)}
      </div>
    </>}
  </section></>;
}
