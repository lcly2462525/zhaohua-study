import React,{useEffect,useRef,useState} from 'react';
import {Button} from './components/ui/button';

const pendingKey='night.campus.pending';
export default function Campus({api,session,accept,route,PasswordField}){
  const [status,setStatus]=useState(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
  const handled=useRef(false);
  const post=async (path,data)=>(await api('/auth/jaccount/'+path,{method:'POST',body:JSON.stringify(data)})).json();
  useEffect(()=>{
    if(route.startsWith('account/jaccount?')){
      if(handled.current)return;
      handled.current=true;
      const {state,code}=Object.fromEntries(new URLSearchParams(route.split('?')[1]));
      history.replaceState(null,'','#account/jaccount');
      async function finish(){
        setBusy(true);
        try{
          const pending=JSON.parse(sessionStorage.getItem(pendingKey)||'null');
          if(!pending || pending.state!==state)throw Error('请在发起授权的原标签页重试。');
          sessionStorage.removeItem(pendingKey);
          if(!code)throw Error('已取消授权，账号没有变化。');
          const result=await post('finish',{state,proof:pending.proof,code});
          if(result.linked)location.replace('#account/bound');
          else {accept(result,false);location.replace('#home');}
        }catch(e){setNotice(e.message)}
        finally{setBusy(false)}
      }
      finish();
      return;
    }
    let current=true;
    setStatus(null);
    setNotice('');
    api('/auth/jaccount/status').then(r=>r.json()).then(s=>{
      if(current)setStatus(s);
    })
      .catch(()=>{if(current)setNotice('当前站点暂未提供校园授权，请使用夜读账号。')});
    return ()=>{current=false};
  },[route,session?.token]);
  async function submit(event){
    event.preventDefault();
    const form=event.currentTarget;
    const password=new FormData(form).get('campusPassword');
    form.reset();setBusy(true);setNotice('');
    try{
      if(status.linked){
        await post('unlink',{password});
        setStatus({...status,linked:false});setNotice('已解绑，其他设备已退出。');
      }else{
        const {state,proof,url}=await post('start',{mode:session?'bind':'login',password});
        if(new URL(url).origin!=='https://jaccount.sjtu.edu.cn')throw Error('授权地址异常');
        sessionStorage.setItem(pendingKey,JSON.stringify({state,proof}));
        location.assign(url);
      }
    }catch(e){setNotice(e.message)}
    finally{setBusy(false)}
  }
  if(route.startsWith('account/jaccount?'))return <p role="status">{notice||'正在核对校园身份…'} <a href={session?'#account':'#account/login'}>返回账号</a></p>;
  return <>
    {status && (status.enabled || status.linked ? <form onSubmit={submit}>
      {session && <><p>{status.linked?'已绑定 jAccount。解绑将退出其他设备。':'绑定后可用 jAccount 登录。课程资料需单独授权。'}</p>
      <PasswordField label="确认夜读密码" name="campusPassword"/></>}
      <Button type="submit" variant="outline" disabled={busy}>{status.linked?'解除绑定':session?'绑定 jAccount':'使用已绑定的 jAccount 登录'}</Button>
    </form>:<p className="account-hint campus-hint">jAccount 授权尚未开通。可先使用夜读账号和本机课程。</p>)}
    {notice&&<p role="status">{notice}</p>}
  </>;
}
