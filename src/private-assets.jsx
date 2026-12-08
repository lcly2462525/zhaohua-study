import {useEffect, useState} from 'react';
import {useAccount} from './account';

export function usePrivateAsset(digest, kind = 'json') {
  const {session, api} = useAccount();
  const [state, setState] = useState({});
  useEffect(() => {
    if (!digest || !session) return;
    const abort = new AbortController();
    let objectURL;
    async function read() {
      const response = await api('/v1/files/' + digest, {signal: abort.signal});
      const value = kind === 'blob' ? (objectURL = URL.createObjectURL(await response.blob()))
        : kind === 'json' ? await response.json() : await response.text();
      if (!abort.signal.aborted) setState({digest, token: session.token, value});
    }
    read().catch(error => {
      if (!abort.signal.aborted) setState({digest, token: session.token, error: error.message});
    });
    return () => { abort.abort(); if (objectURL) URL.revokeObjectURL(objectURL); };
  }, [digest, kind, session?.token]);
  return state.digest === digest && state.token === session?.token ? state : {};
}

export function PrivateDownload({digest, name, children = '下载原件'}) {
  const {api} = useAccount();
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function download() {
    setBusy(true); setError('');
    try {
      const response = await api('/v1/files/' + digest);
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url; link.download = name; document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) { setError(error.message); } finally { setBusy(false); }
  }
  return <span><button className="private-download" onClick={download} disabled={busy}>{busy ? '正在准备…' : children}</button>{error && <span role="alert">{error}</span>}</span>;
}

export function PrivatePDF({digest, name}) {
  const {value, error} = usePrivateAsset(digest, 'blob');
  return error ? <p role="alert">{error}</p> : !value ? <p role="status">正在打开课件…</p>
    : <section className="private-pdf"><iframe title={name} src={value}/><a href={value} target="_blank" rel="noreferrer">在新窗口查看 PDF</a></section>;
}
