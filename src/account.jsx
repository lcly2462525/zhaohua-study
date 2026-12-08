import React, {createContext, useContext, useEffect, useState} from 'react';
import {Eye, EyeOff, UserRound} from 'lucide-react';
import {Button} from './components/ui/button';
import {Input} from './components/ui/input';
import service from './data/library-service.json';
import './account.css';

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
function loginHref() {
  try { if (!location.hash.startsWith('#account')) sessionStorage.setItem('night.account.return', location.hash || '#finance/home'); } catch {}
  return '#account/login';
}
function returnHref() {
  try {
    const href = sessionStorage.getItem('night.account.return');
    if (href?.startsWith('#') && !href.startsWith('#account')) return href;
  } catch {}
  return '#finance/home';
}

export function AccountProvider({children}) {
  const [session, setSession] = useState(savedSession);
  const [library, setLibrary] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  function accept(value, remember) {
    const next = {...value, remember};
    saveSession(next); setSession(next); setError('');
  }
  function clear() { saveSession(null); setSession(null); setLibrary(null); setError(''); }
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
      if (response.status === 401 && value?.token) clear();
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
    const changed = e => { if (e.key === storageKey) setSession(savedSession()); };
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, []);
  async function logout() {
    try { await api('/auth/logout', {method: 'POST', body: '{}'}); } finally { clear(); }
  }
  return <AccountContext.Provider value={{session, library, error, loading, accept, api, logout}}>{children}</AccountContext.Provider>;
}
export const useAccount = () => useContext(AccountContext);
export function AccountLink() {
  const {session} = useAccount();
  return <a className="account-link" href={session ? '#account' : '#account/login'} onClick={() => { if (!session) loginHref(); }}>
    <UserRound size={16} aria-hidden="true"/><span>{session ? '我的账号' : '登录'}</span>
  </a>;
}
export function ArchiveGate({children}) {
  const {session, loading, library, error} = useAccount();
  if (!session) return <section className="archive-gate"><h2>登录后阅读完整资料</h2><p>使用你的朝花夕拾账号打开个人课件、课堂文字与详细笔记。</p><Button asChild><a href="#account/login" onClick={loginHref}>登录书库</a></Button></section>;
  if (loading) return <p role="status">正在打开个人书库…</p>;
  if (error) return <section className="archive-gate"><p role="alert">{error}</p><a href="#account">查看账号</a></section>;
  if (!library) return <section className="archive-gate"><h2>账号已登录</h2><p>这个账号暂时还没有导入个人课程资料。</p><a href="#account">查看账号</a></section>;
  return children;
}
function PasswordField({label, name, autoComplete = 'current-password'}) {
  const [visible, setVisible] = useState(false);
  return <label className="field">{label}<span className="password-field">
    <Input name={name} id={'account-' + name} type={visible ? 'text' : 'password'} autoComplete={autoComplete} minLength={12} maxLength={128} required/>
    <button type="button" aria-label={visible ? '隐藏密码' : '显示密码'} aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={17}/> : <Eye size={17}/>}</button>
  </span></label>;
}
function Recovery({code}) {
  return <section className="account-recovery"><h2>保存账号恢复码</h2><p>忘记密码时可以用它恢复账号。请保存在自己的密码管理器中。</p><code>{code}</code>
    <Button variant="outline" onClick={() => navigator.clipboard.writeText(code)}>复制恢复码</Button>
  </section>;
}
export function AccountPage({route}) {
  const {session, accept, api, logout} = useAccount();
  const mode = route === 'account/register' ? 'register' : route === 'account/forgot' ? 'forgot' : 'login';
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [recovery, setRecovery] = useState('');
  useEffect(() => { setMessage(''); setRecovery(''); }, [route]);
  async function submit(event) {
    event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget));
    if (mode !== 'login' && values.password !== values.confirm) { setMessage('两次输入的密码不一致'); return; }
    setBusy(true); setMessage('');
    try {
      const data = await (await api('/auth/' + (mode === 'forgot' ? 'reset' : mode), {method: 'POST', body: JSON.stringify({...values, remember: values.remember === 'on'})}, null)).json();
      accept(data, values.remember === 'on');
      if (data.recovery) setRecovery(data.recovery); else location.hash = returnHref();
    } catch (error) { setMessage(error.message); } finally { setBusy(false); }
  }
  async function changePassword(event) {
    event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget));
    if (values.password !== values.confirm) { setMessage('两次输入的新密码不一致'); return; }
    setBusy(true); setMessage('');
    try {
      const data = await (await api('/auth/password', {method: 'POST', body: JSON.stringify({...values, remember: session.remember})})).json();
      accept(data, session.remember); event.target.reset(); setMessage('密码已更新，其他设备上的登录已退出');
    } catch (error) { setMessage(error.message); } finally { setBusy(false); }
  }
  async function generateRecovery(event) {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      const values = Object.fromEntries(new FormData(event.currentTarget));
      const data = await (await api('/auth/recovery', {method: 'POST', body: JSON.stringify(values)})).json();
      setRecovery(data.recovery); event.target.reset();
    } catch (error) { setMessage(error.message); } finally { setBusy(false); }
  }
  return <main className="account-page"><a className="account-brand" href="#finance/home">朝花夕拾 <span>夜读</span></a><section className="account-panel">
    {session ? <>
      <p className="eyeline">个人书库</p><h1>我的账号</h1><p className="account-name">{session.username}</p>
      {recovery && <Recovery code={recovery}/>}
      <Button asChild><a href={returnHref()}>进入书库</a></Button>
      <details><summary>修改密码</summary><form onSubmit={changePassword}>
        <input name="username" autoComplete="username" value={session.username} readOnly hidden/>
        <PasswordField name="current" label="当前密码"/><PasswordField name="password" label="新密码" autoComplete="new-password"/><PasswordField name="confirm" label="确认新密码" autoComplete="new-password"/>
        <Button type="submit" disabled={busy}>更新密码</Button>
      </form></details>
      <details><summary>生成或更换恢复码</summary><p>生成新码后，旧码会失效。</p><form onSubmit={generateRecovery}><PasswordField name="password" label="确认当前密码"/><Button type="submit" disabled={busy}>生成恢复码</Button></form></details>
      <button className="account-text" disabled={busy} onClick={async () => { setBusy(true); try { await logout(); } catch {} finally { setBusy(false); } }}>退出登录</button>
    </> : <>
      <nav className="account-tabs"><a href="#account/login" aria-current={mode === 'login' ? 'page' : undefined}>登录</a><a href="#account/register" aria-current={mode === 'register' ? 'page' : undefined}>注册</a></nav>
      <h1>{mode === 'forgot' ? '恢复账号' : mode === 'register' ? '创建账号' : '登录个人书库'}</h1>
      <p>{mode === 'register' ? '创建自己的账号，课程资料按账号单独授权。' : mode === 'forgot' ? '输入账号与保存的恢复码，设置新密码。' : '登录后，在任意设备上打开已归档的课件和笔记。'}</p>
      <form onSubmit={submit}>
        <label className="field">账号<Input name="username" id="account-username" autoComplete="username" autoCapitalize="none" spellCheck={false} minLength={3} maxLength={60} required/></label>
        {mode === 'forgot' && <label className="field">恢复码<Input name="recovery" autoComplete="off" required/></label>}
        <PasswordField name="password" label={mode === 'forgot' ? '新密码' : '密码'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'}/>
        {mode !== 'login' && <><p className="account-hint">密码长度为 12–128 位。</p><PasswordField name="confirm" label="确认密码" autoComplete="new-password"/></>}
        <label className="account-remember"><input type="checkbox" name="remember"/>在这台设备保持登录 7 天</label>
        <Button type="submit" disabled={busy}>{busy ? '正在处理…' : mode === 'login' ? '登录' : mode === 'register' ? '创建账号' : '设置新密码'}</Button>
      </form>
      {mode === 'login' && <a className="account-text" href="#account/forgot">忘记密码</a>}
    </>}
    <p className="account-message" role="status">{message}</p>
    <a className="account-back" href={returnHref()}>返回课程</a>
  </section></main>;
}
