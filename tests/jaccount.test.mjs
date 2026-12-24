import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHmac} from 'node:crypto';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';

test('模拟校园授权，限制原账号和原标签页，拒绝伪造与重放，解绑撤销其他会话',async()=>{
  const origin='https://example.test',secret='fixture only',callback=origin+'/api/auth/jaccount/callback';
  const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
  let nonce;
  const mf=new Miniflare(convertV4MiniflareOptions({
    modules:['worker','jaccount'].map(name=>({type:'ESModule',path:join(process.cwd(),'cloudflare',name+'.js')})),
    compatibilityDate:'2026-12-08',d1Databases:{DB:'campus-test'},
    bindings:{AUTH_PEPPER:'fixture',OWNER_ID:'private',ALLOWED_ORIGINS:origin,JACCOUNT_CLIENT_ID:'app',
      JACCOUNT_CLIENT_SECRET:secret,JACCOUNT_CALLBACK:callback,JACCOUNT_RETURN:origin+'/night/'},
    outboundService:async req=>{
      assert.equal(req.url,'https://jaccount.sjtu.edu.cn/oauth2/token');
      const code=new URLSearchParams(await req.text()).get('code');
      const iat=Math.floor(Date.now()/1000);
      const data=encode({alg:'HS256'})+'.'+encode({nonce:code==='nonce'?'wrong':nonce,iat,exp:iat+60,
        sub:'test-id',aud:'app',iss:'https://jaccount.sjtu.edu.cn/oauth2/'});
      return Response.json({id_token:data+'.'+createHmac('sha256',code==='bad'?'invalid':secret).update(data).digest('base64url')});
    }
  }));
  try{
    const db=await mf.getD1Database('DB');
    for(const q of (await readFile('cloudflare/schema.sql','utf8')).split(';').filter(s=>s.trim()))await db.prepare(q).run();
    const call=(p,data,token)=>mf.dispatchFetch(origin+'/api/auth/'+p,{headers:{Origin:origin,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(data?{method:'POST',body:JSON.stringify(data)}:{})});
    const password='fixture password';
    const register=async username=>(await (await call('register',{username,password})).json()).token;
    const first=await register('first'),other=await register('other');
    const start=async token=>{
      const {state,proof,url}=await (await call('jaccount/start',{mode:token?'bind':'login',password},token)).json();
      nonce=new URL(url).searchParams.get('nonce');
      return {state,proof,code:'fake'};
    };
    const finish=(flow,token)=>call('jaccount/finish',flow,token);
    assert.equal((await call('jaccount/start',{mode:'bind',password:'wrong'},first)).status,403);
    for(const code of ['bad','nonce'])assert.equal((await finish({...await start(first),code},first)).status,403);
    const flow=await start(first);
    const redirect=await mf.dispatchFetch(callback+'?code=fake&state='+flow.state,{redirect:'manual'});
    assert.equal(redirect.headers.get('Location'),origin+'/night/#account/jaccount?state='+flow.state+'&code=fake');
    assert.equal((await finish(flow,other)).status,403);
    assert.equal((await finish({...flow,proof:'wrong'},first)).status,403);
    assert.equal((await finish(flow,first)).status,200);
    assert.equal((await finish(flow,first)).status,403);
    assert.equal((await finish(await start(other),other)).status,409);
    const session=await (await finish(await start())).json();
    assert.equal(session.username,'first');assert.equal(session.archiveAccess,false);
    assert.equal((await call('jaccount/unlink',{password},first)).status,200);
    assert.equal((await (await call('status',null,session.token)).json()).authenticated,false);
    assert.equal((await finish(await start())).status,403);
  }finally{await mf.dispose()}
});
