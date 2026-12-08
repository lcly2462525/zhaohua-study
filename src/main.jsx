import React,{useState,useEffect} from 'react';
import {AccountProvider,AccountPage,AccountLink} from './account';
import {createRoot} from 'react-dom/client';
import {BookOpen,Library,Network,ListChecks,CalendarDays,LayoutDashboard,ArrowUpRight,ArrowRight,ChevronRight,ChevronLeft,Search,SlidersHorizontal,Bookmark,Plus,Columns3,List,FileText,NotebookPen,AudioLines,ClipboardList,Check,RotateCcw,UserRound} from 'lucide-react';
import {Button} from './components/ui/button';
import {Input} from './components/ui/input';
import {Tabs,TabsList,TabsTrigger} from './components/ui/tabs';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from './components/ui/dialog';
import {Checkbox} from './components/ui/checkbox';
import {Progress} from './components/ui/progress';
import {Separator} from './components/ui/separator';
import CommandButton from './components/ui/command-button';
import {software,finance,CourseContext,useCourse} from './courses';
import {FinanceOverview,FinanceReader} from './FinanceCourse';
import FinanceMap from './FinanceMap';
import Cover from './BookCover';
import {bookTitle} from './data/book-title';
import {Unlock} from './FinanceArchive';
import './finance-reading.css';
import './finance.css';
import {topics,questions,categories,weights,assessment,oldSite,archiveHref,noteForTopic,sourceForTopic,dateInShanghai,buildPlan} from './data/study';
import './style.css';
import LandingPage from './LandingPage';
import CourseSwitch from './CourseSwitch';
import ReadingSelect from './components/ui/reading-select';
import {readLibraryFilters,librarySuffix} from './lib/library-filters';
import { mapNavigation } from './lib/map-navigation';
import KnowledgeMap from './KnowledgeMap';
import { chapters as mapChapters, conceptById, themeById, pageLabel, sourceItems } from './data/knowledge-map';
import {shelfDate, shelfTone, newestFirst} from './data/shelf-order';
import {groupFinanceNotes} from './data/finance-note-days';

const nav=[['overview','课程总览',LayoutDashboard],['library','课程资料',Library],['map','思维导图',Network],['practice','练习自检',ListChecks],['plan','复习安排',CalendarDays]];
const icons={'课件':FileText,'课堂笔记':NotebookPen,'课堂文字':AudioLines,'作业与练习':ClipboardList};
const {books,byId}=software;
const SoftwareTopicBody=React.lazy(()=>import('./SoftwareTopicBody'));
const itemHref=b=>'#library/'+encodeURIComponent(b.id);
const courseWork=books.filter(b=>b.id.startsWith('canvas-assignment'));
function readStore(key,initial){try{return JSON.parse(localStorage.getItem('noir.'+key))??initial}catch{return initial}}
function useSaved(key,initial){const [v,set]=useState(()=>readStore(key,initial));useEffect(()=>{try{localStorage.setItem('noir.'+key,JSON.stringify(v))}catch{}},[key,v]);return [v,set]}
function currentRoute() {
 const explicit = location.hash.slice(1);
 if(explicit.split('?')[0]==='finance/library/n-04')return 'finance/library'+librarySuffix('学习导航','');
 if(explicit && explicit!=='home')return explicit;
 return readStore('activeCourse','finance')==='finance'?'finance/home':'se/home';
}
function changeCourse(href){
 const oldURL=location.href;
 window.history.pushState(null,'',href);
 window.dispatchEvent(new HashChangeEvent('hashchange',{oldURL,newURL:location.href}));
 const selected=document.querySelector('.course-switch input:checked');
 selected?.focus({preventScroll:true});
}
function useRoute() {
 const [hash, setHash] = useState(currentRoute);
 useEffect(() => {
  const navigation = mapNavigation(setHash);
  function replaceOldIndex(){
   if(location.hash.split('?')[0]==='#finance/library/n-04')window.history.replaceState(window.history.state,'','#'+currentRoute());
  }
  replaceOldIndex();
  function onHashChange(event) { replaceOldIndex();navigation.update(currentRoute(),new URL(event.oldURL).hash.slice(1)); }
  window.addEventListener('hashchange', onHashChange);
  const refreshFilters=()=>setHash(currentRoute());
  window.addEventListener('library-filters',refreshFilters);
  return () => { navigation.cancel(); window.removeEventListener('hashchange',onHashChange); window.removeEventListener('library-filters',refreshFilters); };
 }, []);
 return hash;
}
function LinkButton({href,children,secondary=false,external=false}){return <Button asChild variant={secondary?'outline':'default'}><a href={href} target={external?'_blank':undefined} rel={external?'noopener noreferrer':undefined}>{children}</a></Button>}
function ChoiceTabs({label,value,onChange,options}){return <Tabs value={value} onValueChange={onChange} aria-label={label}><TabsList aria-label={label}>{options.map(([id,name])=><TabsTrigger key={id} value={id}>{name}</TabsTrigger>)}</TabsList></Tabs>}
function Row({book,href,extra,dated=false}){const {itemHref}=useCourse(); const Icon=icons[book.category]||FileText;return <a className="file-row" href={href||itemHref(book)}><span className={"row-icon"+(dated?" cover-"+shelfTone(book.category):"")}><Icon size={17}/></span><span className="row-text"><strong>{book.label}</strong><small>{[dated?shelfDate(book):null,extra||book.category].filter(Boolean).join(' · ')}</small></span><span className="row-end">{book.locked?'待开放':book.pages?book.pages+' 页':''}</span><ChevronRight size={15}/></a>}
function Title({name,action}){return <div className="section-h"><h2>{name}</h2>{action}</div>}
function more(href,label){return <a className="more" href={href}>{label} <ArrowRight size={13}/></a>}
function Overlay({open,onChange,title,description,children}){return <Dialog open={open} onOpenChange={onChange}><DialogContent className="noir-dialog"><DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>{children}</DialogContent></Dialog>}
function Overview({prefs,plan,openSettings,last}){
 const done=plan.filter(p=>p.done).length;
 return <><section className="hero"><img src="assets/reading.jpg" alt="侧光下翻开的书页"/><div className="hero-copy"><span className="eyeline"><i/>2026 秋季学期 <span>/</span> CS3331</span><h1>软件工程</h1><p>朝花夕拾，把知识留住。</p><div className="hero-actions"><LinkButton href="#library">打开课程资料 <ArrowRight size={15}/></LinkButton><a href="#practice">练一组题 <ChevronRight size={14}/></a></div></div></section>
 <div className="overview-cols"><section><Title name="考核构成" action={<a className="more" target="_blank" rel="noreferrer" href="https://oc.sjtu.edu.cn/courses/95078/assignments/syllabus">课程大纲 <ArrowUpRight size={14}/></a>}/><div className="weights">{weights.map(([n,v])=><div key={n}><strong>{v}<small>%</small></strong><span>{n}</span></div>)}</div><div className="weight-line">{weights.map(([n,v])=><i key={n} style={{flex:v}}/>)}</div></section>
 <section className="exam"><Title name={assessment.label} action={<a className="more" href={assessment.calendar} target="_blank" rel="noreferrer">校历 <ArrowUpRight size={14}/></a>}/><p className="assessment-week">{assessment.week}</p><h3><time dateTime={assessment.date}>{new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric',timeZone:'Asia/Shanghai'}).format(new Date(assessment.date+'T12:00:00+08:00'))}</time></h3><div className="exam-foot"><span>{plan.length?'已完成 '+done+' / '+plan.length+' 个学习块':'每天 '+prefs.minutes+' 分钟'}</span>{more('#plan','安排复习')}</div></section></div>
 <div className="lower-cols"><section><Title name="作业与项目" action={more('#library?group='+encodeURIComponent('作业与练习'),'全部作业')}/>{courseWork.map(b=><Row key={b.id} book={b} extra="Canvas 正式作业"/>)}</section><section><Title name={last?'继续阅读':'课堂选读'} action={more('#library?group='+encodeURIComponent('课堂笔记'),'查看笔记')}/>{(last?[byId.get(last),byId.get(noteForTopic(topics[2]))]:[byId.get(noteForTopic(topics[4])),byId.get(noteForTopic(topics[2]))]).filter((x,i,a)=>x&&a.indexOf(x)===i).map(b=><Row key={b.id} book={b}/>)}</section></div></>
}
function LibraryView({group,setGroup,query,setQuery,layout,setLayout,saved}){
 const {id,books,categories,title,itemHref}=useCourse();
 const suffix=librarySuffix(group,query);
 const visible=books.filter(b=>(group==='全部'||(group==='已收藏'?saved.includes(b.id):group===b.category))&&(b.label+' '+bookTitle(b.label).cover).toLowerCase().includes(query.trim().toLowerCase()));
 if(group==='全部')visible.sort(newestFirst);
 const dates=group==='课堂笔记'&&(id==='finance'||visible.every(b=>b.topicEdition))?groupFinanceNotes(visible):null;
 const items=entries=><div className={layout==='books'?'book-grid':'file-list'}>{entries.map(b=>layout==='books'?<Cover key={b.id} book={b} href={itemHref(b)+suffix}/>:<Row key={b.id} book={b} href={itemHref(b)+suffix} dated/>)}</div>;
 return <><div className="page-title"><div><p>{title}</p><h1>课程资料</h1></div><div className="view-btns"><Button size="sm" variant={layout==='books'?'secondary':'ghost'} aria-pressed={layout==='books'} onClick={()=>setLayout('books')}><Columns3/>书架</Button><Button size="sm" variant={layout==='list'?'secondary':'ghost'} aria-pressed={layout==='list'} onClick={()=>setLayout('list')}><List/>列表</Button></div></div>
 <ChoiceTabs label="资料分类" value={group} onChange={setGroup} options={['全部',...categories,'已收藏'].map(c=>[c,c])}/>
 <div className="file-tools"><label className="searchbox"><Search size={16}/><Input placeholder="搜索文件名" aria-label="搜索文件名" value={query} onChange={e=>setQuery(e.target.value)}/></label><span>{visible.length} 项</span></div>
 {visible.length?(dates?dates.map(day=><section key={day.date} className="finance-note-day">
   <header><h2><time dateTime={day.date}>{Number(day.date.slice(5,7))} 月 {Number(day.date.slice(8))} 日</time></h2>
   {day.guides.map(b=><a key={b.id} className="more" href={itemHref(b)+suffix} title={b.label}>本日导读 <ArrowRight size={14}/></a>)}</header>
   {day.lessons.length>0&&items(day.lessons)}
 </section>):items(visible)):<p className="empty">{group==='已收藏'?'打开资料后，点书签即可收藏。':'没有符合当前条件的资料。'}</p>}</>
}
function Reader({book,saved,toggle,markRead,via,returnHref,returnLabel}){
 useEffect(()=>{if(book&&!book.locked)markRead(book.id)},[book?.id]);
 if(!book)return <><h1>资料未找到</h1>{more(returnHref,returnLabel)}</>;
 const topic=topics.find(t=>noteForTopic(t)===book.id||sourceForTopic(t)===book.id),source=book.sourceUrl;
 const mapChapter=mapChapters.find(c=>book.id==='canvas-file-'+c.file||(c.ordinal>0&&(book.id==='reviewed-note-'+c.date||(book.id.startsWith('transcript-')&&book.label.startsWith(c.date)))));
 const range=themeById.get(via);
 const section=range&&range.chapter===mapChapter?.id&&book.id.startsWith('canvas-file-')?range:null;
 const candidate=conceptById.get(via);
 const origin=candidate&&mapChapter&&candidate.chapter===mapChapter.id&&sourceItems(mapChapter,candidate,books).some(item=>item.id===book.id)?candidate:null;
 return <article className="reader"><a className="more" href={returnHref}><ChevronLeft size={15}/>{returnLabel}</a><div className="reader-heading"><div><p className="eyeline">{book.category} <span>/</span> 软件工程</p><h1>{book.label}</h1></div><Button size="icon" variant="outline" aria-pressed={saved.includes(book.id)} aria-label={saved.includes(book.id)?'取消收藏':'收藏资料'} onClick={()=>toggle(book.id)}><Bookmark fill={saved.includes(book.id)?'currentColor':'none'}/></Button></div><Separator/>
 <div className="reader-meta"><span>{book.locked?'Canvas 待开放':book.pages?book.pages+' 页':'课程归档'}</span><span>2026 秋</span>{source&&<a className="school-source" href={source} target="_blank" rel="noreferrer">Canvas 原始记录 <ArrowUpRight size={14}/></a>}</div>
 {section&&<section className="km-citation"><a href={'#map/'+section.id}>回到「{section.name}」</a><p>在原课件中对照阅读 <strong>{pageLabel(section)}</strong></p></section>}
 {origin&&<section className="km-citation"><a href={'#map/'+origin.id}><ChevronLeft size={14}/>回到「{origin.name}」</a>{book.id.startsWith('transcript-')&&<p>在第 {origin.part} 段中对照阅读 <strong>{origin.cue}</strong></p>}</section>}
 {book.privateArchive&&<React.Suspense fallback={<p role="status">正在打开笔记…</p>}><SoftwareTopicBody id={book.id}/></React.Suspense>}
 {!book.privateArchive&&topic&&<section className="reading"><h2>复习提要</h2><p>{topic.description}</p><ul>{topic.concepts.map(c=><li key={c}>{c}</li>)}</ul><small>工作台按课程主题整理</small></section>}
 {!book.privateArchive&&<section className="source-panel"><h2>{book.locked?'开放状态':'原始资料'}</h2><p>{book.locked?'平台尚未开放这份课件。可以到 Canvas 查看最新状态。':source?'从课程发布页面查看文件、作业说明或课堂出处。学校可能要求登录 jAccount。':'完整笔记和逐句课堂文字保存在个人课程归档。使用已绑定的朝花夕拾账号阅读。'}</p><div className="actions">{source&&<LinkButton external href={source}>打开 Canvas {book.id.includes('classroom-task')?'出处':'原件'} <ArrowUpRight size={15}/></LinkButton>}{!book.locked&&<LinkButton secondary={!!source} external href={archiveHref(book.id)}>打开归档阅读器 <ArrowUpRight size={15}/></LinkButton>}</div></section>}
 {topic&&<section className="reading"><Title name="相关资料"/><Row book={byId.get(book.id===noteForTopic(topic)?sourceForTopic(topic):noteForTopic(topic))}/></section>}{mapChapter&&more('#map/'+mapChapter.id,'在知识地图中查看本讲')}</article>
}

function Practice({record,history}){
 const {questions,topics,title,sourceForTopic,byId,itemHref,path}=useCourse();
 const [scope,setScope]=useState('all'),[run,setRun]=useState(null),[i,setI]=useState(0),[pick,setPick]=useState(null),[checked,setChecked]=useState(false),[score,setScore]=useState(0);
 const q=run?.[i],t=q&&topics.find(t=>t.id===q.topic);
 function start(){const pool=questions.filter(q=>scope==='all'||q.topic===scope);const offset=history.length%pool.length;setRun([...pool.slice(offset),...pool.slice(0,offset)].slice(0,3));setI(0);setScore(0);setChecked(false);setPick(null);}
 function check(){if(checked||pick===null)return;const correct=q.answer===pick;record({question:q.id,topic:q.topic,correct,at:Date.now()});setChecked(true);if(correct)setScore(n=>n+1);}
 return <><div className="page-title"><div><p>{title}</p><h1>练习自检</h1></div><span className="muted">{history.length} 次作答</span></div>
 {!run?<section className="practice-box"><p className="eyeline">原创练习</p><h2>选一个主题，试试理解到哪一步。</h2><p>每组最多三题，核对答案后可以回到对应课件。</p><div className="field">练习范围<ReadingSelect label="练习范围" value={scope} onValueChange={setScope} options={[['all','全部主题'],...topics.map(t=>[t.id,t.name])]}/></div><Button onClick={start}>开始自检 <ArrowRight/></Button></section>:
 !q?<section className="practice-box"><Check/><h2>这组答对了 {score} / {run.length} 题</h2><p>答错的主题会在生成复习安排时优先出现。</p><div className="actions"><Button onClick={start}>再练一组</Button><LinkButton secondary href={path("plan")}>查看复习安排</LinkButton><Button variant="ghost" onClick={()=>setRun(null)}>换个主题</Button></div></section>:
 <section className="practice-box"><p className="eyeline">{t.name}<span>/</span>{i+1} OF {run.length}</p><h2>{q.stem}</h2><div className="answers">{q.options.map((o,j)=><Button key={o} variant="outline" className={'answer '+(checked&&j===q.answer?'right':pick===j?'chosen':'')} aria-pressed={pick===j} disabled={checked} onClick={()=>setPick(j)}><span>{String.fromCharCode(65+j)}</span>{o}</Button>)}</div>{checked?<><div className="explain"><strong>{pick===q.answer?'答对了':'再看一下这个区别'}</strong><p>{q.why}</p><a className="more" href={itemHref(byId.get(sourceForTopic(t)))} target="_blank" rel="noreferrer">回到课件 <ArrowUpRight size={13}/></a></div><Button onClick={()=>{setI(i+1);setPick(null);setChecked(false)}}>{i+1===run.length?'查看结果':'下一题'} <ArrowRight/></Button></>:<Button disabled={pick===null} onClick={check}>核对答案</Button>}</section>}</>
}
function Plan({prefs,plan,setPlan,misses,openSettings}){
 const {topics,noteForTopic,itemHref,byId,title,id}=useCourse();
 const dateTitle='复习目标日';
 const target=prefs.exam||(id==='se'?assessment.date:'');
 const valid=target>dateInShanghai(),done=plan.filter(p=>p.done).length;
 function generate(){const next=buildPlan(dateInShanghai(),target,prefs.minutes,misses,topics);setPlan(next.map(n=>({...n,done:plan.some(o=>o.topic===n.topic&&o.done)})))}
 return <><div className="page-title"><div><p>{title}</p><h1>复习安排</h1></div><Button variant="outline" onClick={openSettings}><SlidersHorizontal/>调整时间</Button></div>
 <div className="plan-metrics"><div><span>{dateTitle}</span><strong>{target||'待确定'}</strong></div><div><span>每天可用</span><strong>{prefs.minutes} <small>分钟</small></strong></div><div><span>学习块</span><strong>{done} <small>/ {plan.length}</small></strong></div></div>
 <section className="plan-panel"><Title name="学习日程" action={<Button variant="outline" size="sm" onClick={valid?generate:openSettings}>{plan.length?<RotateCcw/>:<Plus/>}{valid?(plan.length?'重新安排':'生成安排'):'设置'+dateTitle}</Button>}/>
 {plan.length?<><Progress value={done/plan.length*100} aria-label="复习完成比例"/>{plan.map(p=>{const t=topics.find(x=>x.id===p.topic);return <div className={'plan-row '+(p.done?'is-done':'')} key={p.topic}><Checkbox aria-label={'完成'+t.name} checked={p.done} onCheckedChange={v=>setPlan(all=>all.map(x=>x.topic===p.topic?{...x,done:!!v}:x))}/><div><strong>{t.name}</strong><p>{p.date} · 25 分钟</p></div><a href={itemHref(byId.get(noteForTopic(t)))}>读资料 <ArrowUpRight size={13}/></a></div>})}{plan.length<topics.length&&<p className="muted">目标日前还有 {topics.length-plan.length} 个主题未排入。</p>}</>:<p className="empty">填写{dateTitle}和每天可用的时间，按 25 分钟安排一次复习。已答错的主题优先。</p>}</section></>
}
function App(){
 const hash=useRoute(),isFinance=hash==='finance'||hash.startsWith('finance/'),course=isFinance?finance:software;
 const route=isFinance?(hash.slice(8)||'overview'):hash==='se/home'?'home':hash;
 useEffect(()=>{if(hash.startsWith('account'))return;try{localStorage.setItem('noir.activeCourse',JSON.stringify(course.id));}catch{}},[course.id,hash]);
 if(hash==='account'||hash.startsWith('account/'))return <AccountPage route={hash}/>;
 return <CourseContext.Provider value={course}>{route==='home'
   ?<LandingPage course={course} onCourseChange={next=>changeCourse('#'+next.id+'/home')}/>
   :<Workspace key={course.id} hash={route}/>}</CourseContext.Provider>;
}
function Workspace({hash}){
 const course=useCourse();
 const {id,title,books,byId,categories,itemHref,path}=course;
 const isFinance=id==='finance',storeKey=k=>isFinance?'93571.'+k:k;
 const [pathname,params='']=hash.split('?'),[page,rawDetail]=pathname.split('/');
 let detail=rawDetail;try{if(rawDetail)detail=decodeURIComponent(rawDetail);}catch{}
 if(isFinance && ['b-233323','b-233325','b-233327'].includes(detail))detail=byId.get('t-'+detail.slice(2))?.lesson;
 const switchCourse=<CourseSwitch course={course} onChange={next=>changeCourse(next.path(nav.some(n=>n[0]===page)?page:'overview'))}/>;
 const name=nav.find(x=>x[0]===page)?.[1]||'课程总览';
 const [prefs,setPrefs]=useSaved(storeKey('prefs'),{exam:'',minutes:50}),[plan,setPlan]=useSaved(storeKey('plan'),[]),[history,setHistory]=useSaved(storeKey('attempts'),[]),[saved,setSaved]=useSaved(storeKey('saved'),[]),[last,markRead]=useSaved(storeKey('last'),null),[layout,setLayout]=useSaved(storeKey('layout'),'books');
 const {group,query}=readLibraryFilters(params,categories);
 const returnHref=path('library'+librarySuffix(group,query));
 const returnLabel=query?'返回搜索结果':group==='全部'?'返回课程资料':'返回'+group;
 function updateFilters(nextGroup,nextQuery){
  window.history.replaceState(window.history.state,'',path('library'+librarySuffix(nextGroup,nextQuery)));
  window.dispatchEvent(new Event('library-filters'));
 }
 const setGroup=next=>updateFilters(next,query),setQuery=next=>updateFilters(group,next);
 const [search,setSearch]=useState(false),[needle,setNeedle]=useState(''),[settings,setSettings]=useState(false);
 function openSettings(){setSettings(true)}
 const misses=history.reduce((out,a)=>{if(!a.correct)out[a.topic]=(out[a.topic]||0)+1;return out},{});
 const found=books.filter(b=>b.label.toLowerCase().includes(needle.trim().toLowerCase())).slice(0,10);
 const toggle=id=>setSaved(s=>s.includes(id)?s.filter(x=>x!==id):[...s,id]);
 if(isFinance && page==='unlock')return <main className="fv-unlock"><Unlock initial={detail}/></main>;
 return <div className="app-frame"><aside className="rail"><a className="brand" href={'#'+id+'/home'} aria-label="朝花夕拾首页"><span className="brand-mark"><BookOpen size={20}/></span>朝花夕拾</a><div className="rail-semester"><span/>2026 秋季学期</div><nav aria-label="主导航">{nav.map(([key,label,I])=><a key={key} href={path(key)} aria-current={page===key?'page':undefined}><I size={17}/><span>{label}</span></a>)}</nav><div className="rail-foot"><AccountLink/><button onClick={openSettings}><SlidersHorizontal size={16}/>复习设置</button></div></aside>
 <main><header className="topbar"><div className="crumb"><a href={'#'+id+'/home'} aria-label="朝花夕拾首页">朝花夕拾</a><ChevronRight size={13}/><span>{name}</span></div><div className="top-actions"><CommandButton className="search-command" shortcut="mod+k" global onClick={()=>{setNeedle('');setSearch(true)}}><Search size={15}/><span>搜索资料</span></CommandButton><AccountLink/>{switchCourse}</div></header>
 <div className="content" key={page}>{page==='library'?(detail?React.createElement(isFinance?FinanceReader:Reader,{book:byId.get(detail),saved,toggle,markRead,returnHref,returnLabel,via:new URLSearchParams(params).get("via"),first:new URLSearchParams(params).get("page"),at:new URLSearchParams(params).get("at")}):<LibraryView {...{group,setGroup,query,setQuery,layout,setLayout,saved}}/>):page==='map'?(isFinance?<FinanceMap detail={detail}/>:<KnowledgeMap initial={detail}/>):page==='practice'?<Practice history={history} record={a=>setHistory(v=>[...v,a])}/>:page==='plan'?<Plan {...{prefs,plan,setPlan,misses,openSettings}}/>:isFinance?<FinanceOverview {...{prefs,plan,openSettings,last}}/>:<Overview {...{prefs,plan,openSettings,last}}/>}</div></main>
 <Overlay open={search} onChange={setSearch} title="搜索课程资料" description="按文件名查找课件、作业和课堂笔记。"><Input autoFocus placeholder="输入关键词" aria-label="搜索关键词" value={needle} onChange={e=>setNeedle(e.target.value)}/><div className="search-results">{found.map(b=><a key={b.id} href={itemHref(b)} onClick={()=>setSearch(false)}><FileText size={15}/><span>{b.label}</span><ChevronRight size={14}/></a>)}{!found.length&&<p>没有匹配的文件。</p>}</div></Overlay>
 <Overlay open={settings} onChange={setSettings} title="复习设置" description="日期按上海时间计算，设置和学习记录保存在当前浏览器。"><form onSubmit={e=>{e.preventDefault();const fields=new FormData(e.currentTarget);setPrefs({exam:String(fields.get('exam')||''),minutes:Number(fields.get('minutes'))});setSettings(false)}}><label className="field">复习目标日<Input type="date" name="exam" defaultValue={prefs.exam||(isFinance?'':assessment.date)}/></label><div className="field">每天可用时间<ReadingSelect name="minutes" label="每天可用时间" defaultValue={String(prefs.minutes)} options={[25,50,75,100].map(x=>[x,x+' 分钟'])}/></div><Button type="submit">保存设置</Button></form></Overlay></div>
}
createRoot(document.getElementById('root')).render(<AccountProvider><App/></AccountProvider>);
