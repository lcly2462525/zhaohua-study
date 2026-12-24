import React,{useEffect,useState} from 'react';
import {ArchiveGate, useAccount} from './account';
import {usePrivateAsset, PrivateDownload, PrivatePDF} from './private-assets';
import FinanceNote from './FinanceNote';
import ReadingSelect from './components/ui/reading-select';

function localCourseware(text){
 const folder=new URL('finance-vendor/',document.baseURI).href;
 const offline=text.replaceAll('https://cdn.jsdelivr.net/npm/echarts@5.6.0/dist/echarts.min.js',folder+'echarts.min.js')
  .replaceAll('https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-svg.js',folder+'tex-svg.js')
  .replaceAll('https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-mml-chtml.js',folder+'tex-svg.js');
 const policy="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline' "+folder+"; form-action 'none'; base-uri 'none'";
 return '<meta http-equiv="Content-Security-Policy" content="'+policy+'">'+offline;
}

export function Unlock(){
 useEffect(()=>{location.replace('#finance/library');},[]);
 return <a href="#finance/library">打开数理金融资料</a>;
}

function PrivateImage({meta,onReady}) {
 const {value,error}=usePrivateAsset(meta?.object,'blob');
 if(!meta?.object)return <p role="alert">本页预览缺失，请尝试其他页或下载原件。</p>;
 if(error)return <p role="alert">{error}</p>;
 return value?<img onLoad={onReady} src={value} alt={meta.name}/>:<p role="status">正在打开课件页…</p>;
}
function PDFPages({id,first,onReady}){
 const {library}=useAccount(),files=library.courses.finance.files,file=files[id];
 const [page,setPage]=useState(()=>Math.max(1,Math.min(file.pages,Math.floor(Number(first))||1)));
 return <section className="fv-pdf"><nav aria-label="课件翻页">
  <button disabled={page===1} onClick={()=>setPage(page-1)}>上一页</button>
  <div className="pdf-page-picker"><ReadingSelect label="跳至课件页" value={String(page)} onValueChange={v=>setPage(Number(v))} options={Array.from({length:file.pages},(_,i)=>[i+1,'第 '+(i+1)+' 页'])}/> / {file.pages}</div>
  <button disabled={page===file.pages} onClick={()=>setPage(page+1)}>下一页</button></nav>
  <PrivateImage onReady={onReady} key={page} meta={files[id+'-p'+page]}/>
 </section>;
}

function DocumentDownload({text,name}){
 const [url,setUrl]=useState('');
 useEffect(()=>{
  const object=URL.createObjectURL(new Blob([text],{type:'application/octet-stream'}));
  setUrl(object);
  return ()=>URL.revokeObjectURL(object);
 },[text]);
 return url?<a href={url} download={name}>下载{name.endsWith('.md')?' Markdown':'原件'}</a>:null;
}

const provenance={
 '时间线笔记':'依本节回放时钟整理。涉及算例时区分老师的讲法、课件原值与笔记复算。',
 '时间线样稿':'按完整字幕逐句核对，并用课件校正易混的数字与术语。时间为本节回放内的位置。',
 '历史笔记':'沿用当时按完整转录整理的笔记，保留原有章节与例子。',
 '已验收笔记':'已有逐课验收记录，沿用核对后的正文、推导与课堂事务。',
 '逐段整理':'按课堂时间切分字幕，逐段整理讲解、例子与课堂事务。',
 '分片摘要 · 待细化':'当前页面可按时间定位本节主题，例题的完整条件和推导步骤待补。'
};

function ArchiveBody({book,first,at,markRead}){
 const {library}=useAccount(),files=library.courses?.finance?.files||{};
 const {id}=book,meta=files[id],kind=meta?.kind;
 const {value,error}=usePrivateAsset(kind==='pdf'?null:meta?.object,['lesson','document','ipynb'].includes(kind)?'json':'text');
 useEffect(()=>{
  if(value)markRead(id);
  if(!value||!at)return;
  const element=document.getElementById('segment-'+at);
  if(element)element.scrollIntoView({block:'center',behavior:'smooth'});
 },[value,at]);
 if(!meta)return <p>当前书库尚未收录这份资料。</p>;
 if(!meta.object&&kind!=='pdf')return <p>本次归档缺少正文，暂时无法预览。</p>;
 const doc=kind==='document'||kind==='lesson';
 let notebook;
 if(kind==='ipynb'&&value){
  try{notebook=JSON.parse(value.original); if(!Array.isArray(notebook?.cells))throw Error()}catch{return <p role="alert">笔记本格式异常，暂时无法预览。</p>}
 }
 const canDownload=meta.object&&['pdf','text','html'].includes(kind);
 return <section className="fv-source">
  <div className="fv-tools"><strong>{kind==='text'?'逐句课堂文字':doc?'笔记正文':'站内阅读'}</strong>
   {canDownload?<PrivateDownload digest={meta.object} name={meta.name}/>:value&&<DocumentDownload text={doc?value.markdown:value.original} name={meta.name}/>}
  </div>
  {kind==='lesson'&&<details className="fv-provenance"><summary>整理说明 · {meta.provenance}</summary>
   <p>{provenance[meta.provenance]}</p>
   <p>共同核对规则</p><ol>
    <li>逐课时按时间阅读原字幕，分片时保留起止时间，合并时检查漏段与重复。</li>
    <li>交代问题和假设，依次保留老师的推导、例子、提问与回答。课件补充标明出处，听不清的位置保留疑问。</li>
    <li>单列课堂事务。作业要求与日期只记录可核实的说法，留白处不补写。</li>
   </ol></details>}
  {kind==='pdf'&&(!meta.pages||!files[id+'-p1']?.object)
   ?meta.object?<PrivatePDF name={meta.name} digest={meta.object} page={Number(first)} onReady={()=>markRead(id)}/>:<p>本次归档缺少预览及原件。</p>
   :kind==='pdf'?<PDFPages onReady={()=>markRead(id)} key={id+':'+(first||1)} id={id} first={first}/>:error?<p role="alert">{error}</p>:value===undefined?<p role="status">正在打开…</p>:doc?<FinanceNote html={value.html}/>:kind==='html'?<iframe title={meta.name} sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={localCourseware(value)}/>:notebook?<div className="fv-notebook">{notebook.cells.map((cell,i)=>cell.cell_type==='markdown'?<FinanceNote key={i} html={value.markdownCells?.[i]||''}/>:<pre key={i}><code>{[cell.source].flat().join('')}</code></pre>)}</div>:<pre className="fv-transcript">{value}</pre>}
  {meta.transcript&&<a className="mf-source" href={'#finance/library/'+meta.transcript}>查看本课逐句课堂文字 →</a>}
 </section>;
}

export default function FinanceArchive(props){
 return <ArchiveGate><ArchiveBody key={props.book.id} {...props}/></ArchiveGate>;
}
