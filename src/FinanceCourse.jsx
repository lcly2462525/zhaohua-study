import React,{useEffect} from 'react';
import {ArrowRight,ArrowUpRight,Bookmark,ChevronLeft,ChevronRight,Network} from 'lucide-react';
import {Button} from './components/ui/button';
import {Hours} from './FinanceMap';
import FinanceArchive from './FinanceArchive';
import FinanceNote from './FinanceNote';
import sampleNotes from './data/sample-notes.json';
import archived from './data/finance-files.json';
import {atlas,financePath,syllabus,topicById,financeSources} from './data/finance-atlas';
import {finance} from './courses';
const item=finance.itemHref;
export function FinanceOverview({prefs,plan,openSettings,last}){
 const transcripts=finance.books.filter(b=>b.category==='课堂文字'),files=finance.books.filter(b=>b.category==='课件'),notes=finance.books.filter(b=>b.category==='课堂笔记');
 const dates=[...new Set(transcripts.map(b=>b.date).filter(Boolean))].sort();
 const latestNote=notes.map(b=>b.date).filter(Boolean).sort().at(-1);
 const incomplete=notes.filter(b=>b.label.includes('待补'));
 return <><section className="hero mf-hero"><img src="assets/reading.jpg" alt="侧光下的书页"/><div className="hero-copy"><p className="eyeline"><i/>2026 秋季学期 <span>/</span> MATH4703</p><h1>数理金融</h1><p>金融市场、资产定价与风险管理</p><div className="hero-actions"><Button asChild><a href={financePath('map')}>展开学期导图 <Network size={15}/></a></Button><a href={financePath('library')}>打开资料 <ChevronRight size={15}/></a></div></div></section>
 <div className="mf-overview"><section><div className="section-h"><h2>全学期脉络</h2><a className="more" href={financePath('map')}>思维导图 <ArrowRight size={14}/></a></div><Hours compact/><div className="mf-overview-units">{atlas.map(u=><a key={u.id} style={{'--accent':u.color}} href={financePath('map/'+u.id)}>{u.short}<small>{u.hours} 学时</small></a>)}</div></section>
 <section><div className="section-h"><h2>考核构成</h2><a className="more" href={financePath("library/syllabus")}>课程大纲 <ArrowUpRight size={14}/></a></div><div className="mf-grades"><div><b>40<small>%</small></b><span>平时成绩</span></div><div><b>60<small>%</small></b><span>大作业</span></div></div><p className="mf-muted">平时包括课堂参与、作业和讨论。大作业截止时间待核实。</p></section>
 <section><div className="section-h"><h2>资料进度</h2><a className="more" href={financePath('library')}>全部资料 <ArrowRight size={14}/></a></div><div className="mf-counts">{[['课件',files.length],['课堂笔记',notes.length],['课堂文字',transcripts.length]].map(([k,v])=><a key={k} href={financePath('library?group='+encodeURIComponent(k))}><strong>{v}</strong><small>{k}</small></a>)}</div><p className="mf-muted">课堂文字覆盖 {dates.length} 个上课日{dates.length>0&&'，截至 '+dates.at(-1)}。{latestNote&&'课堂笔记更新至 '+latestNote+'。'}{incomplete.map(b=><a className="more" key={b.id} href={item(b)}>{b.date} 第 {b.period} 节 · 资料待补 ↗</a>)}</p></section>
 <section><div className="section-h"><h2>作业与复习</h2><a className="more" href={financePath('plan')}>复习安排 <ArrowRight size={14}/></a></div>{finance.books.filter(b=>b.due).map(b=><a className="mf-source" key={b.id} href={item(b)}><span>{b.label}</span><small>{b.due.slice(5,16)} 截止</small><ChevronRight size={14}/></a>)}<button className="mf-setting" onClick={openSettings}>{prefs.exam?'自定复习目标日 '+prefs.exam:'设置自己的复习目标日'} <ChevronRight size={14}/></button>{plan.length>0&&<p className="mf-muted">已完成 {plan.filter(p=>p.done).length} / {plan.length} 个学习块。</p>}{finance.byId.has(last)&&<a className="more" href={item(finance.byId.get(last))}>继续阅读 · {finance.byId.get(last).label}</a>}</section></div></>;
}
export function FinanceReader({book,saved,toggle,markRead,via,first,at,returnHref,returnLabel}){
 useEffect(()=>{if(book&&sampleNotes[book.id])markRead(book.id);},[book?.id]);
 if(!book)return <><h1>资料未找到</h1><a href={returnHref}>{returnLabel}</a></>;
 const summary=book.courId?book.summary?.split('公开版选录')[0]:book.summary;
 const linked=atlas.flatMap(u=>u.points.filter(p=>financeSources(p).includes(book.id)));
 const back=via==='semester'?'全学期导图':topicById.get(via)?.point[1]||atlas.find(u=>u.id===via)?.title;
 return <article className="reader"><a className="more" href={returnHref}><ChevronLeft size={15}/>{returnLabel}</a><div className="reader-heading"><div><p className="eyeline">{book.category} <span>/</span> MATH4703</p><h1>{book.label}</h1></div><Button variant="outline" size="icon" aria-label="收藏资料" aria-pressed={saved.includes(book.id)} onClick={()=>toggle(book.id)}><Bookmark fill={saved.includes(book.id)?'currentColor':'none'}/></Button></div>
 <div className="reader-meta"><span>{book.date||'课程大纲与归档'}</span>{book.courId&&<span>回放 {book.courId}</span>}{book.sourceUrl&&<a className="school-source" href={book.sourceUrl} target="_blank" rel="noreferrer">{book.sourceLabel||'Canvas 原始记录'} <ArrowUpRight aria-hidden="true" size={14}/></a>}</div>
 {back&&<a className="mf-back" href={financePath('map/'+via)}><ChevronLeft size={14}/>回到「{back}」</a>}
 {summary&&<section className="reading"><p>{summary}</p></section>}{book.due&&<p>上海时间截止 · {book.due}</p>}
 {book.lesson&&<a className="mf-source" href={financePath('library/'+encodeURIComponent(book.lesson))}><span>阅读本节笔记</span><ChevronRight size={15}/></a>}
 {sampleNotes[book.id]&&<FinanceNote html={sampleNotes[book.id]}/>}
 {archived[book.id]&&<FinanceArchive markRead={markRead} book={book} first={first} at={at}/>}
 {linked.length>0&&<section className="reading"><h2>对应知识点</h2>{linked.map(p=><a key={p[0]} className="mf-source" href={financePath('map/'+p[0])}><span>{p[1]}</span><ChevronRight size={14}/></a>)}</section>}
 </article>;
}
