import React, {useState} from 'react';
import FinanceNote from './FinanceNote';
import {ArchiveGate, useAccount} from './account';
import {PrivateDownload, PrivatePDF, usePrivateAsset} from './private-assets';

function Body({id}) {
  const {library} = useAccount();
  const meta = library.courses.se.files[id];
  const {value, error} = usePrivateAsset(meta?.object);
  const [text, setText] = useState(false);
  if (!meta) return <p>这份资料尚未归档，可通过下方 Canvas 原始记录核对。</p>;
  if (error) return <p role="alert">{error}</p>;
  if (!value) return <p role="status">正在打开资料…</p>;
  return <section className="fv-source">
    <div className="fv-tools"><strong>{meta.kind === 'document' ? '笔记正文' : '站内阅读'}</strong>
      {meta.original && <PrivateDownload digest={meta.original} name={meta.name}/>}
      {value.markdown && <TextDownload text={value.markdown} name={meta.name}/>}
      {meta.preview && <button className="private-download" onClick={() => setText(!text)}>{text ? '查看原版排版' : '查看文字版'}</button>}
    </div>
    {meta.preview && !text ? <PrivatePDF digest={meta.preview} name={meta.name}/>
      : value.html ? <FinanceNote html={value.html} software/>
      : value.assignment?.description ? <FinanceNote html={value.assignment.description} software/>
      : value.text ? <pre className="fv-transcript">{value.text}</pre>
      : <p>文字提取暂不可用，请下载原件查看。</p>}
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
export default function SoftwareTopicBody({id}) {
  return <ArchiveGate><Body key={id} id={id}/></ArchiveGate>;
}
