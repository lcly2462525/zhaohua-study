import {campus} from './jaccount.js';
const encoder = new TextEncoder();
const now = () => Math.floor(Date.now() / 1000);
const hex = bytes => [...new Uint8Array(bytes)].map(x => x.toString(16).padStart(2, '0')).join('');
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const hash = async text => hex(await crypto.subtle.digest('SHA-256', typeof text === 'string' ? encoder.encode(text) : text));
const json = (value, status = 200) => new Response(JSON.stringify(value), {
  status, headers: {'Content-Type': 'application/json; charset=utf-8'}
});
const fail = (status, message) => { throw Object.assign(new Error(message), {status}); };
const same = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
};

async function readJson(request, max = 4096) {
  const text = await request.text();
  if (encoder.encode(text).length > max) fail(413, '内容过大');
  try {
    const value = JSON.parse(text);
    if (!value || typeof value !== 'object' || Array.isArray(value)) fail(400, '请求格式不正确');
    return value;
  } catch { fail(400, '请求格式不正确'); }
}

async function passwordHash(password, salt, pepper) {
  const mac = await crypto.subtle.importKey('raw', encoder.encode(pepper), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  const secret = await crypto.subtle.sign('HMAC', mac, encoder.encode(password));
  const key = await crypto.subtle.importKey('raw', secret, 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations: 100000}, key, 256));
}

async function limit(env, id, maximum = 20) {
  const bucket = Math.floor(now() / 900);
  const key = await hash(id + ':' + bucket);
  const row = await env.DB.prepare('INSERT INTO app_limits (id,count,expires) VALUES (?,1,?) ON CONFLICT(id) DO UPDATE SET count=count+1 RETURNING count')
    .bind(key, now() + 900).first();
  if (row.count > maximum) fail(429, '尝试较多，请 15 分钟后再试');
}

function bearer(request) {
  return request.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
}
async function account(request, env) {
  const value = bearer(request);
  if (!value) return null;
  return env.DB.prepare('SELECT u.id,u.username FROM app_users u JOIN app_sessions s ON u.id=s.owner WHERE s.hash=? AND s.expires>?')
    .bind(await hash(value), now()).first();
}
async function hasArchive(env, id) {
  if (!id) return false;
  if (id === env.OWNER_ID) return true;
  const grant = await env.DB.prepare("SELECT owner FROM app_documents WHERE id='archive-grant'").first();
  return grant?.owner === id;
}
async function issueSession(env, user, remember = false) {
  const value = random();
  const expires = now() + (remember ? 7 * 86400 : 8 * 3600);
  await env.DB.prepare('INSERT INTO app_sessions (hash,owner,expires) VALUES (?,?,?)').bind(await hash(value), user.id, expires).run();
  return {token: value, expires, username: user.username, archiveAccess: await hasArchive(env, user.id)};
}
async function checkPassword(env, user, password) {
  const row = await env.DB.prepare('SELECT * FROM app_users WHERE id=?').bind(user.id).first();
  if (typeof password !== 'string' || password.length > 128 || !same(await passwordHash(password, row.salt, env.AUTH_PEPPER), row.password))
    fail(401, '当前密码不正确');
  return row;
}
function credentials(data) {
  const username = String(data.username || '').trim().toLowerCase();
  const password = String(data.password || '');
  if (!/^[a-z0-9_.@-]{3,60}$/.test(username)) fail(400, '账号使用 3–60 位字母、数字或邮箱');
  if (password.length < 12 || password.length > 128) fail(400, '密码长度为 12–128 位');
  return {username, password};
}
const recoveryCode = () => hex(crypto.getRandomValues(new Uint8Array(16))).toUpperCase().match(/.{4}/g).join('-');
const normalizedCode = value => String(value || '').replace(/-/g, '').trim().toUpperCase();

async function library(env) {
  if (!env.ARCHIVE) fail(503, '个人书库正在配置');
  const response = await env.ARCHIVE.fetch('https://archive.internal/_library.json');
  if (!response.ok) fail(503, '个人书库正在迁入');
  return response.json();
}

async function handle(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api/, '');
  const method = request.method;
  if (path === '/health' && method === 'GET') return json({ok: true, service: 'zhaohua-library'});
  if (!env.DB || !env.AUTH_PEPPER || !env.OWNER_ID) fail(503, '账号服务正在配置');
  if (path.startsWith('/auth/jaccount/')) return campus(request, env, path.slice('/auth/jaccount/'.length),
    {account, bearer, checkPassword, fail, hash, issueSession, json, limit, now, random, readJson});
  if (path.startsWith('/admin/')) {
    if (!env.MIGRATION_TOKEN_HASH || !same(await hash(bearer(request) || ''), env.MIGRATION_TOKEN_HASH)) fail(401, '需要归档维护授权');
    if (path === '/admin/verify' && method === 'GET') {
      const manifest = await library(env);
      return json({ok: true, version: manifest.version, courses: Object.fromEntries(Object.entries(manifest.courses).map(([id, c]) => [id, c.books.length])), objects: Object.keys(manifest.objects).length});
    }
    fail(404, '维护接口不存在');
  }

  if (['/auth/login', '/auth/register', '/auth/reset'].includes(path) && method === 'POST') {
    await limit(env, 'ip:' + (request.headers.get('CF-Connecting-IP') || 'local'), 30);
    const data = await readJson(request);
    const {username, password} = credentials(data);
    await limit(env, path + ':' + username, 15);
    let user = await env.DB.prepare('SELECT * FROM app_users WHERE username=?').bind(username).first();
    let code;
    if (path === '/auth/login') {
      const derived = await passwordHash(password, user?.salt || 'not-configured', env.AUTH_PEPPER);
      if (!user || !same(derived, user.password)) fail(401, '账号或密码不正确');
    } else if (path === '/auth/register') {
      if (user) fail(409, '这个账号已注册，可以直接登录');
      user = {id: crypto.randomUUID(), username, salt: random()};
      const derived = await passwordHash(password, user.salt, env.AUTH_PEPPER);
      code = recoveryCode();
      try {
        await env.DB.batch([
          env.DB.prepare('INSERT INTO app_users (id,username,salt,password,created) VALUES (?,?,?,?,?)').bind(user.id, username, user.salt, derived, now()),
          env.DB.prepare('INSERT INTO account_recovery (owner,hash) VALUES (?,?)').bind(user.id, await hash(normalizedCode(code)))
        ]);
      } catch { fail(409, '这个账号已注册，可以直接登录'); }
    } else {
      const recovery = user && await env.DB.prepare('SELECT hash FROM account_recovery WHERE owner=?').bind(user.id).first();
      const supplied = await hash(normalizedCode(data.recovery));
      if (!user || !recovery || !same(supplied, recovery.hash)) fail(401, '账号或恢复码不正确');
      const salt = random(), derived = await passwordHash(password, salt, env.AUTH_PEPPER);
      code = recoveryCode();
      const result = await env.DB.batch([
        env.DB.prepare('UPDATE app_users SET salt=?,password=? WHERE id=? AND EXISTS(SELECT 1 FROM account_recovery WHERE owner=? AND hash=?)').bind(salt, derived, user.id, user.id, supplied),
        env.DB.prepare('UPDATE account_recovery SET hash=? WHERE owner=? AND hash=?').bind(await hash(normalizedCode(code)), user.id, supplied),
        env.DB.prepare('DELETE FROM app_sessions WHERE owner=?').bind(user.id)
      ]);
      if (result[0].meta.changes !== 1) fail(409, '恢复码已被使用，请使用最新恢复码');
    }
    return json({...await issueSession(env, user, data.remember === true), ...(code ? {recovery: code} : {})});
  }

  const user = await account(request, env);
  if (path === '/auth/status' && method === 'GET') return json({authenticated: !!user, username: user?.username, archiveAccess: await hasArchive(env, user?.id)});
  if (!user) fail(401, '请登录后打开个人资料');
  if (path === '/auth/logout' && method === 'POST') {
    await env.DB.prepare('DELETE FROM app_sessions WHERE hash=?').bind(await hash(bearer(request))).run();
    return json({ok: true});
  }
  if (path === '/auth/password' && method === 'POST') {
    await limit(env, 'password:' + user.id, 10);
    const data = await readJson(request);
    const current = await checkPassword(env, user, data.current);
    const {password} = credentials({username: user.username, password: data.password});
    const salt = random(), derived = await passwordHash(password, salt, env.AUTH_PEPPER);
    const result = await env.DB.batch([
      env.DB.prepare('UPDATE app_users SET salt=?,password=? WHERE id=? AND password=?').bind(salt, derived, user.id, current.password),
      env.DB.prepare('DELETE FROM app_sessions WHERE owner=?').bind(user.id)
    ]);
    if (result[0].meta.changes !== 1) fail(409, '密码刚刚发生变化，请重新登录');
    return json(await issueSession(env, user, data.remember === true));
  }
  if (path === '/auth/recovery' && method === 'POST') {
    await limit(env, 'recovery:' + user.id, 10);
    await checkPassword(env, user, (await readJson(request)).password);
    const code = recoveryCode();
    await env.DB.prepare('INSERT INTO account_recovery (owner,hash) VALUES (?,?) ON CONFLICT(owner) DO UPDATE SET hash=excluded.hash').bind(user.id, await hash(normalizedCode(code))).run();
    return json({recovery: code});
  }
  if (!await hasArchive(env, user.id)) fail(403, '这个账号尚未导入个人课程资料');
  if (path === '/v1/library' && method === 'GET') return json(await library(env));
  if (path.startsWith('/v1/files/') && method === 'GET') {
    const digest = path.slice('/v1/files/'.length);
    if (!/^[a-f0-9]{64}$/.test(digest)) fail(400, '文件编号无效');
    const manifest = await library(env), meta = manifest.objects[digest];
    if (!meta) fail(404, '资料未列入书库');
    const response = await env.ARCHIVE.fetch('https://archive.internal/' + digest);
    if (!response.ok) fail(503, '资料暂时无法打开');
    const headers = new Headers(response.headers);
    headers.set('Content-Type', meta.mime);
    headers.delete('Cache-Control');
    return new Response(response.body, {headers});
  }
  fail(404, '接口不存在');
}

export default {async fetch(request, env) {
  const origin = request.headers.get('Origin');
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').filter(Boolean);
  let response;
  try {
    if (origin && !allowed.includes(origin)) fail(403, '请从朝花夕拾网站访问');
    const method = request.method;
    if (method === 'OPTIONS') response = new Response(null, {status: 204});
    else {
      if (!['GET', 'HEAD'].includes(method) && !origin && !new URL(request.url).pathname.startsWith('/api/admin/')) fail(403, '请从账号页面操作');
      response = await handle(request, env);
    }
  } catch (error) {
    response = json({error: error.status ? error.message : '服务暂时不可用，请稍后重试'}, error.status || 500);
  }
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'private, no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('Vary', 'Origin');
  if (origin && allowed.includes(origin)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
  }
  return new Response(response.body, {status: response.status, headers});
}};
