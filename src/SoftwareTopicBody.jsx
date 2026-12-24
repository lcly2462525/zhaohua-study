import React, {useEffect} from 'react';
import FinanceNote from './FinanceNote';
import {ArchiveGate, useAccount} from './account';
import {PrivateDownload, PrivatePDF, usePrivateAsset} from './private-assets';


function Body({id, first, markRead}) {
  const {library} = useAccount();
  const meta = library.courses.se.files[id];
  const pdf = meta?.preview || (/\.pdf$/i.test(meta?.name) && meta.original);
  const office = /\.(pptx?|docx?)$/i.test(meta?.name);
  const {value, error} = usePrivateAsset(pdf || office ? null : meta?.object);
  useEffect(() => {
    if (value?.html || value?.text || value?.assignment?.description) markRead(id);
  }, [id, value]);

  if (!meta) return <p>这份资料尚未归档，可通过 Canvas 原始记录核对。</p>;
  if (error) return <p role="alert">{error}</p>;
  return <section className="fv-source">
    <div className="fv-tools">
      <strong>{meta.kind === 'document' ? '笔记正文' : '站内阅读'}</strong>
      {meta.original && <PrivateDownload digest={meta.original} name={meta.name}/>}
      {value?.markdown && <TextDownload text={value.markdown} name={meta.name}/>}
    </div>
    {pdf ? <PrivatePDF digest={pdf} name={meta.name} page={first} onReady={()=>markRead(id)}/>
      : office ? <p>尚无排版预览，请打开原件。</p>
      : !value ? <p role="status">正在打开资料…</p>
      : value.html ? <FinanceNote html={value.html} software/>
      : value.assignment?.description ? <FinanceNote html={value.assignment.description} software/>
      : value.text ? <pre className="fv-transcript">{value.text}</pre>
      : <p>暂时无法预览，请打开原件。</p>}
  </section>;
}
export function TextDownload({text, name}) {
  function save() {
    const url = URL.createObjectURL(new Blob([text], {type: 'text/markdown;charset=utf-8'}));
    const link = document.createElement('a'); link.href = url; link.download = name;
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  return <button className="private-download" onClick={save}>下载 Markdown</button>;
}
export default function SoftwareTopicBody({id, first, markRead}) {
  return <ArchiveGate><Body key={id} id={id} first={first} markRead={markRead}/></ArchiveGate>;
}
