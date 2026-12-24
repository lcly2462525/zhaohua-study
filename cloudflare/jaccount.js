const issuer = 'https://jaccount.sjtu.edu.cn/oauth2/';
const bytes = s => new TextEncoder().encode(s);
const decode = s => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
const parse = s => JSON.parse(new TextDecoder().decode(decode(s)));

async function identify(env, code, nonce, now) {
  const response = await fetch(issuer + 'token', {
    method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10000),
    headers: {'Content-Type':'application/x-www-form-urlencoded'},
    body: new URLSearchParams({grant_type:'authorization_code', code,
      redirect_uri:env.JACCOUNT_CALLBACK, client_id:env.JACCOUNT_CLIENT_ID,
      client_secret:env.JACCOUNT_CLIENT_SECRET}).toString()
  });
  if (!response.ok) throw Error();
  const parts = (await response.json()).id_token.split('.');
  if (parts.length !== 3 || parse(parts[0]).alg !== 'HS256') throw Error();
  const key = await crypto.subtle.importKey('raw',bytes(env.JACCOUNT_CLIENT_SECRET),
    {name:'HMAC',hash:'SHA-256'},false,['verify']);
  if (!await crypto.subtle.verify('HMAC',key,decode(parts[2]),bytes(parts[0]+'.'+parts[1]))) throw Error();
  const t = parse(parts[1]);
  if (t.iss !== issuer || t.aud !== env.JACCOUNT_CLIENT_ID || t.nonce !== nonce ||
      !Number.isFinite(t.exp) || t.exp <= now() || !Number.isFinite(t.iat) ||
      t.iat > now()+60 || t.iat < now()-360 || (t.nbf != null && !(t.nbf <= now())) ||
      typeof t.sub !== 'string' || !t.sub.trim()) throw Error();
  return t.sub;
}

export async function campus(req,env,action,utils) {
  const {account,bearer,checkPassword,fail,hash,issueSession,json,limit,now,random,readJson} = utils;
  const url = new URL(req.url);
  const enabled = Boolean(env.JACCOUNT_CLIENT_ID && env.JACCOUNT_CLIENT_SECRET &&
    env.JACCOUNT_CALLBACK === url.origin+'/api/auth/jaccount/callback' &&
    env.JACCOUNT_RETURN?.startsWith('https://') &&
    env.ALLOWED_ORIGINS.split(',').includes(new URL(env.JACCOUNT_RETURN).origin));
  const sql = (q,...params) => env.DB.prepare(q).bind(...params);
  if (action === 'callback' && req.method === 'GET' && enabled) {
    const state = url.searchParams.get('state');
    if (!state || !await sql('SELECT state FROM jaccount_flows WHERE state=? AND expires>?',state,now()).first())
      fail(400,'请求已失效，请回到夜读重新发起。');
    // Only the initiating tab has the second secret needed to redeem this code.
    const target = new URL(env.JACCOUNT_RETURN);
    target.hash = 'account/jaccount?'+new URLSearchParams({state,code:url.searchParams.get('code')||''});
    return Response.redirect(target.href,303);
  }
  const user = await account(req,env);
  if (action === 'status' && req.method === 'GET') {
    const linked = !!user && !!await sql('SELECT owner FROM jaccount_links WHERE owner=?',user.id).first();
    return json({enabled:enabled && req.headers.get('Origin')===new URL(env.JACCOUNT_RETURN).origin,linked});
  }
  if (req.method !== 'POST') fail(404,'未找到接口');
  if (!enabled && action !== 'unlink') fail(503,'校园授权尚未开通');
  await limit(env,'campus:'+(req.headers.get('CF-Connecting-IP')||'local'),40);
  const input = await readJson(req);
  const session = user ? await hash(bearer(req)) : '';
  if (action === 'unlink' || (action === 'start' && input.mode === 'bind')) {
    if (!user) fail(401,'请重新登录夜读');
    await limit(env,'campus-check:'+user.id,10);
    try { await checkPassword(env,user,input.password); }
    catch (e) { if (e.status === 401) fail(403,'夜读密码不正确'); throw e; }
    if (action === 'unlink') {
      await env.DB.batch([
        sql('DELETE FROM jaccount_links WHERE owner=?',user.id),
        sql('DELETE FROM jaccount_flows WHERE session_hash IN (SELECT hash FROM app_sessions WHERE owner=?)',user.id),
        sql('DELETE FROM app_sessions WHERE owner=? AND hash<>?',user.id,session)
      ]);
      return json({linked:false});
    }
  }
  if (req.headers.get('Origin') !== new URL(env.JACCOUNT_RETURN).origin) fail(403,'请从已配置的夜读站点发起');
  if (action === 'start') {
    if (input.mode !== (user?'bind':'login')) fail(400,'请核对当前登录状态');
    const state=random(), nonce=random(), proof=random();
    await env.DB.batch([sql('DELETE FROM jaccount_flows WHERE expires<=?',now()),
      sql('INSERT INTO jaccount_flows VALUES (?,?,?,?,?)',state,nonce,await hash(proof),session,now()+300)]);
    const query = new URLSearchParams({client_id:env.JACCOUNT_CLIENT_ID,redirect_uri:env.JACCOUNT_CALLBACK,
      response_type:'code',scope:'openid',state,nonce});
    return json({state,proof,url:issuer+'authorize?'+query});
  }
  if (action !== 'finish') fail(404,'未找到接口');
  const {state,proof,code}=input;
  if (![state,proof,code].every(x=>typeof x==='string' && x)) fail(400,'授权未完成');
  const flow=await sql('DELETE FROM jaccount_flows WHERE state=? AND proof=? AND session_hash=? AND expires>? RETURNING nonce',
    state,await hash(proof),session,now()).first();
  if (!flow) fail(403,'授权过期或账号已切换，请重新发起');
  let subject;
  try { subject=await identify(env,code,flow.nonce,now); }
  catch { fail(403,'校园身份验证失败，请重新授权'); }
  const id=await hash(env.AUTH_PEPPER+'|jaccount|'+subject);
  if (user) {
    const result=await sql('INSERT OR IGNORE INTO jaccount_links(subject,owner) SELECT ?,owner FROM app_sessions WHERE hash=? AND expires>?',id,session,now()).run();
    if (!result.meta.changes) fail(409,'账号已绑定或登录已过期，请核对后重试');
    return json({linked:true});
  }
  const linked=await sql('SELECT u.id,u.username FROM app_users u JOIN jaccount_links j ON u.id=j.owner WHERE j.subject=?',id).first();
  if (!linked) fail(403,'请先用夜读账号登录，在我的账号中绑定 jAccount');
  return json(await issueSession(env,linked));
}
