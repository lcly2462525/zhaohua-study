import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, mkdtemp, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash, webcrypto} from 'node:crypto';
import {Miniflare, convertV4MiniflareOptions} from 'miniflare';

const sha = text => createHash('sha256').update(text).digest('hex');
test('account sessions, password recovery and private file access stay isolated', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'night-auth-'));
  const original = Buffer.from('private course material\n'.repeat(120000));
  const digest = sha(original), admin = 'a'.repeat(64);
  const manifest = {format:'night.library.v1',version:'fixture',courses:{finance:{books:[{id:'fixture'}],files:{fixture:{object:digest}}}},objects:{[digest]:{bytes:original.length,mime:'text/plain'}}};
  await writeFile(join(dir,digest),original);
  await writeFile(join(dir,'_library.json'),JSON.stringify(manifest));
  const mf = new Miniflare(convertV4MiniflareOptions({modules:['worker','jaccount'].map(name=>({type:'ESModule',path:join(process.cwd(),'cloudflare',name+'.js')})),compatibilityDate:'2026-12-08',d1Databases:{DB:'auth-test'},bindings:{AUTH_PEPPER:'fixture-pepper',OWNER_ID:'fixture-owner',MIGRATION_TOKEN_HASH:sha(admin),ALLOWED_ORIGINS:'https://example.test'},assets:{directory:dir,binding:'ARCHIVE',routerConfig:{has_user_worker:true,invoke_user_worker_ahead_of_assets:true}}}));
  try {
    const db = await mf.getD1Database('DB');
    const schema = await readFile('cloudflare/schema.sql','utf8');
    for (const statement of schema.split(';').filter(x=>x.trim())) await db.prepare(statement).run();
    const call = (path, body, token, origin='https://example.test') => mf.dispatchFetch('https://example.test/api'+path,{method:body?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
    assert.deepEqual(await (await call('/auth/jaccount/status')).json(),{enabled:false,linked:false});
    assert.equal((await call('/auth/jaccount/start',{mode:'login'})).status,503);
    const ownerPassword = 'fixture password only';
    const salt = 'fixture-salt';
    const key = await webcrypto.subtle.importKey('raw',Buffer.from('fixture-pepper'),{name:'HMAC',hash:'SHA-256'},false,['sign']);
    const secret = await webcrypto.subtle.sign('HMAC',key,Buffer.from(ownerPassword));
    const derivedKey = await webcrypto.subtle.importKey('raw',secret,'PBKDF2',false,['deriveBits']);
    const password = Buffer.from(await webcrypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:Buffer.from(salt),iterations:100000},derivedKey,256)).toString('hex');
    await db.prepare('INSERT INTO app_users VALUES (?,?,?,?,?)').bind('fixture-owner','fixture.owner',salt,password,1).run();
    assert.equal((await call('/v1/library')).status,401);
    assert.equal((await call('/auth/login',[])).status,400,'invalid JSON shape is rejected');
    assert.equal((await mf.dispatchFetch('https://example.test/'+digest)).status,401,'asset paths cannot bypass worker');
    assert.equal((await mf.dispatchFetch('https://example.test/_library.json')).status,401,'private index cannot bypass worker');
    assert.equal((await call('/auth/status',null,null,'https://other.test')).status,403);
    const loginResponse = await call('/auth/login',{username:'fixture.owner',password:ownerPassword,remember:true});
    assert.equal(loginResponse.headers.get('Access-Control-Allow-Origin'),'https://example.test');
    const owner = await loginResponse.json();
    assert.ok(owner.token); assert.equal(owner.archiveAccess,true);
    assert.ok(owner.expires > Date.now()/1000+6*86400);
    assert.equal((await (await call('/v1/library',null,owner.token)).json()).version,'fixture');
    const file = await call('/v1/files/'+digest,null,owner.token);
    assert.equal(file.status,200); assert.equal(file.headers.get('Cache-Control'),'private, no-store');
    assert.equal(sha(Buffer.from(await file.arrayBuffer())),digest,'large file arrives intact');
    assert.equal((await call('/v1/files/'+'b'.repeat(64),null,owner.token)).status,404);
    const registered = await (await call('/auth/register',{username:'fixture.friend',password:'friend password only'})).json();
    assert.ok(registered.recovery); assert.equal(registered.archiveAccess,false);
    assert.equal((await call('/v1/library',null,registered.token)).status,403,'registration grants no access to owner');
    const reset = await call('/auth/reset',{username:'fixture.friend',password:'friend changed password',recovery:registered.recovery});
    assert.equal(reset.status,200);
    assert.equal((await (await call('/auth/status',null,registered.token)).json()).authenticated,false);
    assert.equal((await call('/auth/reset',{username:'fixture.friend',password:'another new password',recovery:registered.recovery})).status,401,'recovery code is single-use');
    const oldSession = await (await call('/auth/login',{username:'fixture.owner',password:ownerPassword})).json();
    for(const [path,payload] of [['/auth/password',{current:'mistake',password:'fixture new password'}],['/auth/recovery',{password:'mistake'}]]){
      assert.equal((await call(path,payload,owner.token)).status,401);
      assert.equal((await (await call('/auth/status',null,owner.token)).json()).authenticated,true,'a bad password confirmation does not expire the session');
    }
    const changed = await call('/auth/password',{current:ownerPassword,password:'owner changed password'},owner.token);
    assert.equal(changed.status,200);
    assert.equal((await (await call('/auth/status',null,oldSession.token)).json()).authenticated,false);
    const latest = await changed.json();
    assert.equal((await call('/v1/library',null,latest.token)).status,200);
    assert.equal((await call('/auth/logout',{},latest.token)).status,200);
    assert.equal((await call('/v1/library',null,latest.token)).status,401);
  } finally {await mf.dispose();await rm(dir,{recursive:true,force:true});}
});
