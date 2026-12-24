import React,{useState} from 'react';
import {ArrowUpRight,SlidersHorizontal} from 'lucide-react';
import {Button} from './components/ui/button';
import {Checkbox} from './components/ui/checkbox';
import {Progress} from './components/ui/progress';
import {useCourse} from './courses';
import {assessment,dateInShanghai} from './data/study';
import {propose} from './lib/replan';

export default function Plan({prefs,plan,setPlan,misses,openSettings,reviews,repeat,setQueue}){
  const {topics,noteForTopic,itemHref,byId,title,id}=useCourse();
  const [preview,setPreview]=useState(null);
  const today=dateInShanghai();
  const target=prefs.exam||(id==='se'?assessment.date:'');
  const past=target&&target<=today;
  const rows=preview?.next||plan;
  const done=rows.filter(p=>p.done).length;
  const omitted=topics.filter(t=>!rows.some(row=>row.topic===t.id));
  function generate(){
    setPreview(propose({plan,topics,start:today,target,minutes:prefs.minutes,misses}));
  }
  function toggle(topic,value){
    setPlan(all=>all.map(row=>row.topic===topic?{...row,done:value,completedOn:value?today:null}:row));
  }
  return <>
    <div className="page-title"><div><p>{title}</p><h1>复习安排</h1></div>
      <Button variant="outline" onClick={()=>{setPreview(null);openSettings()}}><SlidersHorizontal/>调整时间</Button>
    </div>
    <div className="plan-metrics">
      <div><span>复习目标日</span><strong>{target||'待确定'}</strong></div>
      <div><span>每天可用</span><strong>{prefs.minutes} <small>分钟</small></strong></div>
      <div><span>学习块</span><strong>{done} <small>/ {rows.length}</small></strong></div>
    </div>
    {reviews.length>0&&<section className="review-queue">
      <div className="section-h"><h2>错题待办 · {reviews.length}</h2></div>
      <p className="muted">答对后自动移出，重新排期时保留。</p>
      {reviews.map(q=><article key={q.id}>
        <div><small>{topics.find(t=>t.id===q.topic)?.name}</small><p>{q.stem}</p></div>
        <div className="actions">
          <Button size="sm" variant="outline" onClick={()=>repeat(q)}>重练这题</Button>
          <Button size="sm" variant="ghost" onClick={()=>setQueue(ids=>ids.filter(id=>id!==q.id))}>移出</Button>
        </div>
      </article>)}
    </section>}
    <section className="plan-panel">
      <div className="section-h"><h2>{preview?'安排预览':'学习日程'}</h2>
        {!preview&&<Button variant="outline" size="sm" onClick={past?openSettings:generate}>
          {past?'更新目标日':plan.length?'重新安排':target?'生成安排':'生成待办清单'}
        </Button>}
      </div>
      {!preview&&rows.length>0&&<p className="muted">{past?'目标日已到，调整后可重新安排。':'调整时间后请重新安排，确认前会保留原日程。'}</p>}
      {preview&&<><p className="muted">保留 {preview.completed} 项已完成记录，{target?'排入':'列出'} {rows.length-done} 项待办。</p>
        <div className="actions"><Button onClick={()=>{setPlan(rows);setPreview(null)}}>确认安排</Button>
          <Button variant="ghost" onClick={()=>setPreview(null)}>取消</Button></div></>}
      {rows.length>0&&<Progress value={done/rows.length*100} aria-label="复习完成比例"/>}
      {preview&&omitted.length>0&&<p role="status" className="muted">目标日前时段不足，可增加每天可用时间或推迟目标日。</p>}
      {rows.map(row=>{
        const t=topics.find(x=>x.id===row.topic);
        const book=t&&byId.get(noteForTopic(t));
        const name=t?.name||row.topic;
        return <div className={'plan-row '+(row.done?'is-done':'')} key={row.topic}>
          <Checkbox disabled={!!preview} aria-label={'完成'+name} checked={row.done} onCheckedChange={v=>toggle(row.topic,v===true)}/>
          <div><strong>{name}</strong><p>{row.done&&row.completedOn?row.completedOn+' 完成':row.date||'未定日期'} · 25 分钟</p></div>
          {book&&<a href={itemHref(book)+'?from=plan'} title={book.label}>读资料 <ArrowUpRight size={13}/></a>}
        </div>
      })}
      {(plan.length>0||preview)&&omitted.length>0&&<p className="muted">未排入 {omitted.length} 项 · {omitted.map(t=>t.name).join('、')}</p>}
      {!preview&&!rows.length&&<p className="empty">{past?'目标日已到，请调整日期。':target?'每项 25 分钟，优先安排还没订正的主题。':'考试日期未知也可先列出待办。'}</p>}
    </section>
  </>;
}
