import React, {createContext, useContext, useEffect, useState} from 'react';
import {Eye, EyeOff, UserRound} from 'lucide-react';
import {Button} from './components/ui/button';
import {Input} from './components/ui/input';
import {openArchive, archiveFromSelection} from './lib/local-archive';
import service from './data/library-service.json';
import './account.css';
import Campus from './Campus';

const AccountContext = createContext(null);
const storageKey = 'night.account.v1';
function savedSession() {
  try {
    const value = JSON.parse(sessionStorage.getItem(storageKey) || localStorage.getItem(storageKey) || 'null');
    return value?.expires * 1000 > Date.now() ? value : null;
  } catch { return null; }
}
function saveSession(value) {
  for (const store of [localStorage, sessionStorage]) store.removeItem(storageKey);
  if (value) (value.remember ? localStorage : sessionStorage).setItem(storageKey, JSON.stringify(value));
}
export function AccountProvider({children}) {
  const [session, setSession] = useState(savedSession);
  const [library, setLibrary] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  // Changing identity remounts the private library. Hand off recovery details
  // in memory once so the newly mounted account page can show them.
  const [feedback,setFeedback] = useState(null);
  function accept(value, remember, notice = '') {
    const {token, username, expires} = value;
    const next = {token, username, expires, remember};
    saveSession(next); setLibrary(null); setSession(next); setError('');
    setFeedback(value.recovery || notice ? {recovery:value.recovery,notice,token} : null);
  }
  function clear() { saveSession(null); setSession(null); setLibrary(null); setError(''); setFeedback(null); }
  async function api(path, options = {}, value = session) {
    let response;
    try {
      response = await fetch(service.api + path, {
        ...options, cache: 'no-store',
        headers: {'Content-Type': 'application/json', ...(value?.token ? {Authorization: 'Bearer ' + value.token} : {}), ...options.headers}
      });
    } catch (failure) {
      if (failure.name === 'AbortError') throw failure;
      throw new Error('暂时连不上账号服务，请检查网络后重试');
    }
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      // A wrong current password also returns 401. Only discard a session
      // when the request concerned an expired session, not a password check.
      if (response.status === 401 && value?.token && savedSession()?.token === value.token
          && !['/auth/password','/auth/recovery'].includes(path)) clear();
      throw new Error(data.error || '账号服务暂时不可用');
    }
    return response;
  }
  useEffect(() => {
    if (!session) { setLibrary(null); setLoading(false); return; }
    const abort = new AbortController();
    setLoading(true); setError('');
    async function load() {
      const status = await (await api('/auth/status', {signal: abort.signal}, session)).json();
      if (abort.signal.aborted) return;
      if (!status.authenticated) { clear(); return; }
      if (!status.archiveAccess) { setLibrary(null); return; }
      const next = await (await api('/v1/library', {signal: abort.signal}, session)).json();
      if (!abort.signal.aborted) setLibrary(next);
    }
    load().catch(e => { if (!abort.signal.aborted) setError(e.message); }).finally(() => { if (!abort.signal.aborted) setLoading(false); });
    const expiry = setTimeout(clear, Math.min(2147483647, Math.max(0, session.expires * 1000 - Date.now())));
    return () => { abort.abort(); clearTimeout(expiry); };
  }, [session?.token]);
  useEffect(() => {
    const changed = e => { if (e.key === storageKey || e.key === null) {const next=savedSession();if(next?.token!==session?.token){setLibrary(null);setFeedback(null);setSession(next)}} };
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, [session?.token]);
  async function logout() {
    try { await api('/auth/logout', {method: 'POST', body: '{}'}); } finally { clear(); }
  }
  return <AccountContext.Provider value={{session, library, error, loading, accept, api, logout, feedback, setFeedback}}>
    <LocalArchiveProvider key={session?.token || 'guest'}>{children}</LocalArchiveProvider>
  </AccountContext.Provider>;
}
export const useAccount = () => useContext(AccountContext);
export function AccountLink() {
  const {session} = useAccount();
  return <a className="account-link" aria-label={session ? '我的账号' : '登录夜读'} href={session ? '#account' : '#account/login'}>
    <UserRound size={16} aria-hidden="true"/><span>{session ? '我的账号' : '登录'}</span>
  </a>;
}
const LocalArchiveContext = createContext(null);
function LocalArchiveProvider({children}) {
  const [archive,setArchive] = useState(null);
  return <LocalArchiveContext.Provider value={{archive,setArchive}}>{children}</LocalArchiveContext.Provider>;
}

function OpenLocalArchive(){
  const {setArchive}=useContext(LocalArchiveContext);
  const [error,setError]=useState('');
  const input=React.useRef(null);
  async function select(files){
    setError('');
    try {
      if(files) return setArchive(await archiveFromSelection(files));
      if(!window.showDirectoryPicker) return input.current.click();
      const dir=await window.showDirectoryPicker({mode:'read'});
      setArchive(await openArchive(async name=>(await dir.getFileHandle(name)).getFile()));
    }catch(e){
      if(e.name!=='AbortError')setError('没有找到完整的书库，请选择“夜读书库”或 objects 文件夹。');
    }
  }
  return <div className="local-archive">
    <Button variant="outline" onClick={()=>select()}>打开本机书库</Button>
    <input ref={input} type="file" hidden webkitdirectory="" onChange={e=>{
      const files=Array.from(e.target.files);e.target.value='';if(files.length)select(files);
    }}/>
    <p>选择「个人资料（本机）/ 夜读书库」文件夹。只在当前标签页读取，不上传。</p>
    {error&&<p role="alert">{error}</p>}
  </div>;
}

function SwitchAccount(){
  const {logout}=useAccount();
  const [busy,setBusy]=useState(false);
  async function change(){
    setBusy(true);
    try { await logout(); } catch { /* logout clears the local session even when offline */ }
    location.hash='account/login';
  }
  return <Button disabled={busy} onClick={change}>{busy?'正在退出…':'切换账号'}</Button>;
}

export function ArchiveGate({children}) {
  const account=useAccount();
  const {session,loading,library,error}=account;
  const {archive,setArchive}=useContext(LocalArchiveContext);
  if(archive)return <AccountContext.Provider value={{...account,library:archive.library,localArchive:archive}}>
    <div className="archive-strip">本机书库 · 仅本页可用<button onClick={()=>setArchive(null)}>关闭书库</button></div>
    {children}
  </AccountContext.Provider>;
  if(session&&loading)return <p role="status">正在核对书库权限…</p>;
  if(session&&library)return children;
  return <section className="archive-gate">
    <h2>{!session?'打开个人书库':error?'书库连接失败':'当前账号未获这份资料的访问权限'}</h2>
    {error?<p role="alert">{error}</p>:session?<p>当前账号 {session.username} 没有这份归档的访问权限。请切换到原书库账号。</p>
      :<p>使用已获授权的夜读账号登录。{import.meta.env.DEV&&'也可以选择电脑上已有的夜读书库。'}</p>}
    <div className="archive-actions">
      {session?<SwitchAccount/>:<Button asChild><a href="#account/login">登录书库</a></Button>}
      <a className="more" href="#mount">我的课程与导入 →</a>
    </div>
    {import.meta.env.DEV&&<OpenLocalArchive/>}
  </section>;
}
function PasswordField({label, name, id='account-' + name, autoComplete = 'current-password'}) {
  const [visible, setVisible] = useState(false);
  return <label className="field">{label}<span className="password-field">
    <Input name={name} id={id} type={visible ? 'text' : 'password'} autoComplete={autoComplete} minLength={12} maxLength={128} required/>
    <button type="button" aria-label={visible ? '隐藏密码' : '显示密码'} aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={17}/> : <Eye size={17}/>}</button>
  </span></label>;
}
function Recovery({code}) {
  const [hint,setHint] = useState('');
  async function copy(){
    try { await navigator.clipboard.writeText(code); setHint('已复制，请保存在密码管理器中。'); }
    catch { setHint('浏览器未允许复制，请选中上方恢复码手动复制。'); }
  }
  return <section className="account-recovery"><h2>保存账号恢复码</h2><p>忘记密码时可以用它恢复账号。请保存在自己的密码管理器中。</p><code>{code}</code>
    <Button variant="outline" onClick={copy}>复制恢复码</Button>
    {hint&&<p role="status">{hint}</p>}
  </section>;
}
export function AccountPage({route}) {
  const {session, accept, api, logout, library, loading, error, feedback, setFeedback} = useAccount();
  const mode = route === 'account/register' ? 'register' : route === 'account/forgot' ? 'forgot' : 'login';
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [recovery, setRecovery] = useState('');
  useEffect(() => {
    const incoming = feedback?.token === session?.token ? feedback : null;
    setMessage(incoming?.notice || ''); setRecovery(incoming?.recovery || '');
    setFeedback(null);
  }, [route]);
  async function submit(event) {
    event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget));
    if (mode !== 'login' && values.password !== values.confirm) { setMessage('两次输入的密码不一致'); return; }
    setBusy(true); setMessage('');
    try {
      const data = await (await api('/auth/' + (mode === 'forgot' ? 'reset' : mode), {method: 'POST', body: JSON.stringify({...values, remember: values.remember === 'on'})}, null)).json();
      accept(data, values.remember === 'on');
      if (!data.recovery) location.replace('#home');
    } catch (error) { setMessage(error.message); } finally { setBusy(false); }
  }
  async function changePassword(event) {
    event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget));
    if (values.password !== values.confirm) { setMessage('两次输入的新密码不一致'); return; }
    setBusy(true); setMessage('');
    try {
      const data = await (await api('/auth/password', {method: 'POST', body: JSON.stringify({...values, remember: session.remember})})).json();
      accept(data, session.remember, '密码已更新，其他设备上的登录已退出');
    } catch (error) { setMessage(error.message); } finally { setBusy(false); }
  }
  async function generateRecovery(event) {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      const values = Object.fromEntries(new FormData(event.currentTarget));
      const data = await (await api('/auth/recovery', {method: 'POST', body: JSON.stringify(values)})).json();
      setRecovery(data.recovery); setMessage('新恢复码已生成，请在账号信息下方保存。'); event.target.reset();
    } catch (error) { setMessage(error.message); } finally { setBusy(false); }
  }
  return <main className="account-page"><a className="account-brand" href="#home">朝花夕拾 <span>夜读</span></a><section className="account-panel">
    {session ? <>
      <p className="eyeline">个人书库</p><h1>我的账号</h1><p className="account-name">{session.username}</p>
      {recovery && <Recovery key={recovery} code={recovery}/>}
      {loading?<p>正在核对书库权限…</p>:library?<Button asChild><a href="#home">进入首页</a></Button>:
        <><p>{error||'此账号未关联原课程归档。你可以添加自己的课程，或切换到原书库账号。'}</p><SwitchAccount/></>}
      <p><a className="more" href="#mount">我的课程 · 添加课程 →</a></p>
      <details><summary>修改密码</summary><form onSubmit={changePassword}>
        <input name="username" autoComplete="username" value={session.username} readOnly hidden/>
        <PasswordField name="current" label="当前密码"/><PasswordField name="password" label="新密码" autoComplete="new-password"/><PasswordField name="confirm" label="确认新密码" autoComplete="new-password"/>
        <Button type="submit" disabled={busy}>更新密码</Button>
      </form></details>
      <details><summary>生成或更换恢复码</summary><p>生成新码后，旧码会失效。</p><form onSubmit={generateRecovery}><PasswordField name="password" label="确认当前密码" id="account-recovery-password"/><Button type="submit" disabled={busy}>生成恢复码</Button></form></details>
      <button className="account-text" disabled={busy} onClick={async () => {
        setBusy(true);
        try { await logout(); }
        catch { /* The local session was already cleared. */ }
        finally { location.replace('#account/login'); }
      }}>退出登录</button>
    </> : <>
      <nav className="account-tabs"><a href="#account/login" aria-current={mode === 'login' ? 'page' : undefined}>登录</a><a href="#account/register" aria-current={mode === 'register' ? 'page' : undefined}>注册</a></nav>
      <h1>{mode === 'forgot' ? '恢复账号' : mode === 'register' ? '创建账号' : '登录个人书库'}</h1>
      <p>{mode === 'register' ? '账号可用 3–60 位英文字母、数字、点、下划线、@ 或连字符。注册后请保存恢复码。' : mode === 'forgot' ? '输入账号与保存的恢复码，设置新密码。' : '登录后可查看获授权的个人归档。自己添加的课程和学习记录保留在当前浏览器。'}</p>
      <form key={mode} onSubmit={submit}>
        <label className="field">账号<Input name="username" id="account-username" autoComplete="username" autoCapitalize="none" spellCheck={false} minLength={3} maxLength={60} required/></label>
        {mode === 'forgot' && <label className="field">恢复码<Input name="recovery" autoComplete="off" required/></label>}
        <PasswordField name="password" label={mode === 'forgot' ? '新密码' : '密码'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'}/>
        {mode !== 'login' && <><p className="account-hint">密码长度为 12–128 位。</p><PasswordField name="confirm" label="确认密码" autoComplete="new-password"/></>}
        <label className="account-remember"><input type="checkbox" name="remember"/>在这台设备保持登录 7 天</label>
        <Button type="submit" disabled={busy}>{busy ? '正在处理…' : mode === 'login' ? '登录' : mode === 'register' ? '创建账号' : '设置新密码'}</Button>
      </form>
      {mode === 'login' && <a className="account-text" href="#account/forgot">忘记密码</a>}
    </>}
    {(session||mode==='login')&&<Campus {...{api,session,accept,route,PasswordField}}/>}
    <p className="account-message" role="status">{message}</p>
    <a className="account-back" href="#home">返回首页</a>
  </section></main>;
}
