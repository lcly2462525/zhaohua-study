import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import { BookOpen, ChevronDown, ChevronRight, FileText, ListTree, Network, Search } from 'lucide-react';
import ReadingCanvas from './ReadingCanvas';
import catalog from './data/online-software-books.json';
import {findEntries,pageLabel,sourceItems,slideThemes} from './data/knowledge-map';
import {courseId,tree,lineage,openPath} from './data/reading-tree';
import './knowledge-map.css';

const href=id=>id===courseId?'#map':'#map/'+id;
const chapterLabel=c=>c.ordinal?'第 '+c.ordinal+' 讲':'开课导读';
const deckList=catalog.filter(b=>b.category==='课件');
const decks=deckList.filter(b=>!b.locked);
const pageCount=decks.reduce((count,deck)=>count+(deck.pages||0),0);
const types={course:'全课程',strand:'学习阶段',chapter:'章节',theme:'课件主题',concept:'概念精读',leaf:'阅读要点'};

function Sources({owner}) {
  const {chapter,theme,concept}=owner;
  if(!chapter)return null;
  const items=concept?sourceItems(chapter,concept,catalog):
    [{id:'canvas-file-'+chapter.file,name:'课件',caption:theme?pageLabel(theme):chapter.name}];
  return <div className="rt-sources">{items.map(({id,name,caption})=>{
    const via=id.startsWith('canvas-file-')?theme?.id:concept?.id;
    const label=concept&&id.startsWith('canvas-file-')?pageLabel(theme):caption;
    return <a className="km-source" key={id} href={'#library/'+id+(via?'?via='+via:'')}><FileText size={15}/><strong>{name}</strong><span>{label}</span></a>;
  })}</div>;
}

function LeafText({node}) {
  if(node.source)return <Sources owner={tree.get(node.parent)}/>;
  return <div className="rt-copy">
    {node.prompt&&<p className="rt-question">{node.prompt}</p>}
    {node.prompt&&<h4>参考思路</h4>}
    {node.text&&<p>{node.text}</p>}
    {node.steps&&<ol className="rt-stages">{node.steps.map(([name,text])=><li key={name}><strong>{name}</strong><p>{text}</p></li>)}</ol>}
    {node.more?.map(text=><p key={text}>{text}</p>)}
  </div>;
}

function ChapterCoverage(){
  return <section className="km-section km-coverage"><h3>课件覆盖</h3><p>{decks.length} 份已开放 · {pageCount} 页 · {slideThemes.length} 个主题</p>
    <small>11 月 19 日核对 Canvas，以下课件待开放。</small>{deckList.filter(b=>b.locked).map(b=><a key={b.id} href={'#library/'+b.id}>{b.label.replace(/\.pptx$/i,'')}</a>)}</section>;
}
function Inspector({active,onOpen,detailRef}){
  const [long,setLong]=useState(false);
  const children=active.children.map(id=>tree.get(id));
  const leaves=children.filter(n=>n.type==='leaf');
  const branches=children.filter(n=>n.type!=='leaf');
  const owner=active.type==='leaf'?tree.get(active.parent):active;
  const section=owner.chapter;
  return <aside ref={detailRef} tabIndex={-1} className={'km-inspector rt-reader '+active.tone} aria-label="分支内容">
    <p className="km-label"><i/>{section?chapterLabel(section):'软件工程'} <span>/</span> {types[active.type]}</p>
    <h2>{active.type==='leaf'?owner.name:active.name}</h2>
    {owner.theme&&<p className="rt-metadata">{section.name} · {pageLabel(owner.theme)}</p>}
    {active.type==='leaf'?<section className="rt-reading rt-terminal"><h3>{active.name}</h3><LeafText node={active}/></section>:
      <>
        {active.text&&<p className="km-definition">{active.text}</p>}
        {leaves.length>0&&<>
          <button className="rt-read-all" aria-expanded={long} onClick={()=>setLong(!long)}><BookOpen size={16}/>{long?'收起详读':'展开详读'}<ChevronDown size={15}/></button>
          {long?<div className="rt-prose">{leaves.filter(n=>n.id!==active.id+'.key').map(n=><section key={n.id} className="rt-reading"><h3>{n.name}</h3><LeafText node={n}/></section>)}</div>:
          <div className="rt-leaf-list">{leaves.filter(n=>n.id!==active.id+'.key').map(n=><a href={href(n.id)} key={n.id} onClick={e=>onOpen(e,n)}>{n.name}<ChevronRight size={14}/></a>)}</div>}
        </>}
        {branches.length>0&&<section className="km-section"><h3>{active.type==='course'?'学习阶段':active.type==='strand'?'本阶段课件':active.type==='chapter'?'本讲主题':'精读概念'}</h3>{branches.map(n=><a className="km-source" href={href(n.id)} key={n.id} onClick={e=>onOpen(e,n)}><strong>{n.name}</strong><span>{n.meta||(n.chapter&&n.type==='chapter'?chapterLabel(n.chapter):'')}</span><ChevronRight size={14}/></a>)}</section>}
        {active.type==='chapter'&&<section className="km-section"><h3>本讲出处</h3><Sources owner={active}/></section>}
        {active.type==='course'&&<ChapterCoverage/>}
      </>}
  </aside>;
}

function Outline({active,expanded,onSelect}){
  const host=useRef(null);
  useLayoutEffect(()=>{
    const box=host.current,chosen=box?.querySelector('[aria-current=true]');
    if(!chosen)return;
    const rect=box.getBoundingClientRect(),target=chosen.getBoundingClientRect();
    if(target.top<rect.top||target.bottom>rect.bottom)box.scrollTop+=target.top-rect.top-45;
  },[active.id]);
  function branch(id){
    const node=tree.get(id),open=expanded.has(id),has=!!node.children.length;
    return <li key={id} className={node.tone}>
      <button className="rt-outline-row" aria-current={active.id===id?'true':undefined} aria-expanded={has?open:undefined} onClick={()=>onSelect(node)}>
        {has?(open?<ChevronDown size={15}/>:<ChevronRight size={15}/>):<i className="rt-stop"/>}
        <span>{node.name}</span>{node.meta&&<small>{node.meta}</small>}
      </button>
      {open&&has&&<ul>{node.children.map(branch)}</ul>}
      {!has&&active.id===id&&<div className="rt-outline-text"><LeafText node={node}/></div>}
    </li>;
  }
  return <div className="rt-outline km-directory" ref={host} aria-label="单向阅读提纲"><ul>{branch(courseId)}</ul></div>;
}

export default function KnowledgeMap({initial}){
  const route=tree.has(initial)?initial:courseId;
  const active=tree.get(route);
  const [cursor,setCursor]=useState(()=>({id:route,open:openPath(new Set(),route)}));
  const intent=useRef(null), detail=useRef(null), bringToReader=useRef(false);
  // Keep expansion separate from the selected URL so sibling branches survive navigation.
  let expanded=cursor.open;
  if(cursor.id!==route){
    const mode=intent.current?.id===route?intent.current.mode:'open';
    expanded=openPath(cursor.open,route,mode);
    setCursor({id:route,open:expanded});
  }
  const [query,setQuery]=useState(''),[outline,setOutline]=useState(false);
  const results=findEntries(query);
  useEffect(()=>{intent.current=null;setQuery('');},[route]);
  useEffect(()=>{
    if(bringToReader.current&&active.type==='leaf'&&!outline&&matchMedia('(max-width: 880px)').matches){
      detail.current?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth', block:'start'});
    }
    bringToReader.current=false;
  },[route,active.type,outline]);
  function select(node,mode='toggle'){
    if(route===node.id){
      setCursor(c=>({...c,open:openPath(c.open,node.id,mode)}));
      return;
    }
    intent.current={id:node.id,mode};
    bringToReader.current=node.type==='leaf';
    location.hash=href(node.id);
  }
  function openLink(event,node){
    if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    event.preventDefault();select(node,'open');setQuery('');
  }
  const inlineLeaf=outline&&active.type==='leaf';
  return <section className={'km rt-map'+(inlineLeaf?' rt-inline-leaf':'')}>
    <header className="km-head"><div><p className="km-label">软件工程 <span>/</span> 2026 秋</p><h1>思维导图</h1></div>
      <div className="km-search" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setQuery('');}}>
        <label><Search size={16}/><input type="search" value={query} aria-label="搜索章节或概念" placeholder="搜索章节、主题或概念" onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')setQuery('');if(e.key==='Enter'&&results[0]){select(tree.get(results[0].id),'open');setQuery('');}}}/></label>
        {query.trim()&&<div className="km-results">{results.length?results.map(r=><a href={href(r.id)} onClick={e=>openLink(e,tree.get(r.id))} key={r.id}><strong>{r.name}</strong><small>{r.start?pageLabel(r):types[tree.get(r.id).type]}</small></a>):<p>没有匹配的主题或概念。</p>}</div>}
      </div>
    </header>
    <nav className="km-breadcrumb" aria-label="当前阅读路径">{lineage(route).map((n,i)=><React.Fragment key={n.id}>{i>0&&<ChevronRight size={13}/>}<a href={href(n.id)} aria-current={n.id===route?'page':undefined} onClick={e=>openLink(e,n)}>{i?n.name:'全课程'}</a></React.Fragment>)}</nav>
    <div className="km-grid"><section className="km-board">
      <div className="km-board-title"><h2>课程思维导图</h2><div className="km-toggle" aria-label="地图显示方式"><button aria-label="导图视图" aria-pressed={!outline} onClick={()=>setOutline(false)}><Network size={16}/></button><button aria-label="提纲视图" aria-pressed={outline} onClick={()=>setOutline(true)}><ListTree size={16}/></button></div></div>
      {outline?<Outline active={active} expanded={expanded} onSelect={select}/>:<ReadingCanvas active={active} expanded={expanded} onSelect={select}/>}
      <div className="km-meta"><span>{active.type==='leaf'?'本分支终点':active.children.length+' 个下级分支'}</span><button className="km-read-detail" onClick={()=>{detail.current?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});detail.current?.focus({preventScroll:true});}}>阅读当前内容</button></div>
    </section><Inspector key={active.id} active={active} detailRef={detail} onOpen={openLink}/></div>
  </section>;
}
