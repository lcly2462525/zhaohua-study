import FinanceNote from './FinanceNote';
import equations from './data/finance-map-math.json';
import React,{useCallback,useEffect,useMemo,useState} from 'react';
import {Search,ChevronRight,FileText} from 'lucide-react';
import ReadingCanvas from './ReadingCanvas';
import FinanceFigure from './FinanceFigure';
import {atlas,financePath,financeSources} from './data/finance-atlas';
import {nodes,semesterLayout} from './data/finance-tree';
import {formula,pageRefs} from './data/finance-branches';
import catalog from './data/finance-catalog.json';
const books=new Map(catalog.map(b=>[b.id,b]));
const read=detail=>financePath('map'+(detail&&detail!=='semester'?'/'+detail:''));
const times={
 decision:['182579','05:46'],frontier:['182579','29:52'],gmv:['182581','05:52'],separation:['182583','40:58'],tangency:['182583','16:57'],ara:['195431','05:13'],gamble:['195429','17:24'],normal:['208105','04:53'],clearing:['208105','28:54'],beta:['208107','05:51'],lines:['208107','17:55'],covprice:['208107','29:55'],zero:['208107','41:55'],factor:['208109','17:20'],margin:['245625','05:15'],cross:['245627','17:40'],basis:['245627','29:43'],'rate-futures':['245629','13:02'],conversion:['245629','37:10']};
export function Hours({compact=false}){
 return <div className={'mf-hours'+(compact?' compact':'')} aria-label="六个板块合计 48 学时">{atlas.map(u=><a key={u.id} href={read(u.id)} aria-label={u.title+'，'+u.hours+'学时'} style={{flex:u.hours,'--accent':u.color}}>{u.hours}</a>)}</div>;
}
function children(id){return nodes.get(id).children.map(k=>nodes.get(k));}
function Source({id,label,via,extra={}}){
 const b=books.get(id);if(!b)return null;return <a className="mf-source" href={financePath('library/'+encodeURIComponent(id)+'?'+new URLSearchParams({via,...extra}))}><FileText size={15}/><span>{label||b.label}</span><ChevronRight size={13}/></a>;
}
function Inspector({active}){
 const p=active.point,u=active.unit,page=pageRefs[active.id],time=times[active.id];
 if(!p)return <aside className="km-inspector fv-inspect" style={{'--accent':u?.color||'#b7ceb8'}}><p className="mf-eyebrow">{u?u.hours+' 学时 · '+(u.points.some(p=>financeSources(p).length)?'有课堂或课件出处':'按大纲预习'):'MATH4703 · 48 学时'}</p><h2>{active.name}</h2><p>{u?.question||'从现金流折现出发，沿着组合、定价与对冲读完整个学期。选择板块可以打开它的独立导图。'}</p><div className="fv-index">{children(active.id).map(n=><a key={n.id} href={read(n.id)}><i style={{background:n.unit.color}}/>{n.name}<ChevronRight size={14}/></a>)}</div>{!u&&<Source id="syllabus" via="semester"/>}</aside>;
 const refs=financeSources(p);
 return <aside key={active.id} className="km-inspector fv-inspect mf-reveal" style={{'--accent':u.color}}><p className="mf-eyebrow">{u.short} · {refs.length?'课程资料整理':'大纲预习 · 原创释义'}</p><h2>{p[1]}</h2><p>{p[2]}</p>{formula[p[0]]&&<div className="fv-equation"><FinanceNote html={equations[p[0]]}/></div>}<h3>算一遍 · 原创例子</h3><p>{p[3]}</p><FinanceFigure id={p[0]}/><h3>{refs.length?'对照课件与课堂':'大纲出处'}</h3>{page&&<Source id={'f-'+page[0]} label={books.get('f-'+page[0])?.label+' · 第 '+page[1]+' 页'} via={p[0]} extra={{page:page[1]}}/>}{time&&<Source id={books.get('t-'+time[0])?.lesson} label={'课时笔记 · '+time[1]+' 起'} via={p[0]} extra={{at:time[1]}}/>}{(refs.length?refs:['syllabus']).filter(id=>id!=='f-'+page?.[0]).map(id=><Source key={id} id={id} via={p[0]}/>)}</aside>;
}
export default function FinanceMindMap({detail}){
 const active=nodes.get(detail)||nodes.get('semester'),unit=active.unit,root=unit?.id||'semester';
 const [query,setQuery]=useState(''),[closed,setClosed]=useState(new Set()),[all,setAll]=useState(false);
 const [compact,setCompact]=useState(false);
 useEffect(()=>{setQuery('');},[detail]);
 const expanded=useMemo(()=>{
  const open=new Set([root]);
  if(unit||all)for(const n of nodes.values())if(n.children.length&&(all||n.unit===unit)&&!compact&&!closed.has(n.id))open.add(n.id);
  if(active.children.length && active.id!==root && !closed.has(active.id))open.add(active.id);
  let parent=active.parent;while(parent){open.add(parent);parent=nodes.get(parent).parent;}
  if(closed.has(active.id)&&active.id!==root)open.delete(active.id);
  return open;
 },[root,unit,active,all,closed,compact]);
 const layout=useCallback(s=>semesterLayout(root,s),[root]);
 function select(n){
  if(n.id===root)return;
  if(n.id===active.id&&n.children.length){setClosed(old=>{const s=new Set(old);s.has(n.id)?s.delete(n.id):s.add(n.id);return s;});}
  else {setClosed(old=>{const s=new Set(old);s.delete(n.id);return s;});location.hash=read(n.id);}
 }
 const matches=query.trim()?[...nodes.values()].filter(n=>(n.name+(n.point?.[2]||'')+(formula[n.id]||'')).toLowerCase().includes(query.toLowerCase().trim())):[];
 return <section className="km rt-map fv-map"><header className="km-head"><div><p className="mf-eyebrow">MATH4703　/　2026 秋</p><h1>学期思维导图</h1></div><div className="km-search"><label><Search size={16}/><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="搜索概念、公式" aria-label="搜索金融知识点"/></label>{query&&<div className="km-results">{matches.length?matches.map(n=><a key={n.id} href={read(n.id)} onClick={()=>setQuery('')}>{n.name}<small>{n.unit?.short}</small></a>):<p>没有匹配的知识点。</p>}</div>}</div></header>
 <nav className="km-breadcrumb" aria-label="阅读路径"><a href={read()}>全学期</a>{unit&&<><ChevronRight size={12}/><a href={read(unit.id)}>{unit.short}</a></>}{active.point&&<><ChevronRight size={12}/><a href={read(active.parent)}>{nodes.get(active.parent).name}</a></>}{unit&&active.id!==unit.id&&<><ChevronRight size={12}/><span>{active.name}</span></>}</nav>
 <div className="km-grid"><section className="km-board"><div className="km-board-title"><div><p>{unit?'板块导图':'学期总图'}</p><h2>{unit?.title||'数理金融'}</h2></div><button className="fv-switch" onClick={()=>{if(unit){setCompact(!compact);setClosed(new Set());if(active.id!==unit.id)location.hash=read(unit.id);}else{setAll(!all);setCompact(false);setClosed(new Set());}}}>{unit?(compact?'展开分支':'收起分支'):(all?'仅看六个板块':'展开全学期')}</button></div><ReadingCanvas layout={layout} active={active} expanded={expanded} onSelect={select} fitWhole/><div className="fv-roots" aria-label="切换板块">{atlas.map(u=><a href={read(u.id)} key={u.id} aria-current={u===unit?'page':undefined} style={{'--accent':u.color}}>{u.short}</a>)}</div></section><Inspector active={active}/></div>
 </section>;
}

