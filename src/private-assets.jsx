import {useEffect, useState} from 'react';
import {useAccount} from './account';

export function usePrivateAsset(digest, kind = 'json') {
  const {session, api, localArchive} = useAccount();
  const source = localArchive || session?.token;
  const [state, setState] = useState({});
  useEffect(() => {
    if (!digest || !source) return;
    const abort = new AbortController();
    let objectURL;
    async function read() {
      const response = localArchive ? await localArchive.read(digest,abort.signal) : await api('/v1/files/' + digest, {signal: abort.signal});
      const value = kind === 'blob' ? (objectURL = URL.createObjectURL(await response.blob()))
        : kind === 'json' ? await response.json() : await response.text();
      if (!abort.signal.aborted) setState({digest, source, value});
    }
    read().catch(error => {
      if (!abort.signal.aborted) setState({digest, source, error: error.message});
    });
    return () => { abort.abort(); if (objectURL) URL.revokeObjectURL(objectURL); };
  }, [digest, kind, source]);
  return state.digest === digest && state.source === source ? state : {};
}

export function PrivateDownload({digest, name, children = '下载原件'}) {
  const {api,localArchive} = useAccount();
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function download() {
    setBusy(true); setError('');
    try {
      const response = localArchive ? await localArchive.read(digest) : await api('/v1/files/' + digest);
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url; link.download = name; document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) { setError(error.message); } finally { setBusy(false); }
  }
  return <span><button className="private-download" onClick={download} disabled={busy}>{busy ? '正在准备…' : children}</button>{error && <span role="alert">{error}</span>}</span>;
}

export function PDFView({url, name, page = 1, onReady}) {
  const target = url + '#page=' + (Number.isInteger(page) && page > 0 ? page : 1);
  return <section className="private-pdf">
    <iframe title={name} src={target} onLoad={onReady}/>
    <a href={target} target="_blank" rel="noreferrer">在新窗口查看 PDF</a>
  </section>;
}

export function PrivatePDF({digest, ...props}) {
  const {value, error} = usePrivateAsset(digest, 'blob');
  if (error) return <p role="alert">{error}</p>;
  return value ? <PDFView url={value} {...props}/> : <p role="status">正在打开课件…</p>;
}
