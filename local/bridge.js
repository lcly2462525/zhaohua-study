import {execFile} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {promisify} from 'node:util';

const run = promisify(execFile);
const root = process.env.COURSE_BUDDY_ROOT || homedir() + '/Documents/期末复习/course-buddy-v2';
const config = name => JSON.parse(readFileSync(new URL('../cloudflare/.private/'+name+'.json',import.meta.url)));
function ownerName(){
  if(process.env.NIGHT_OWNER) return process.env.NIGHT_OWNER;
  const {ownerId}=config('owner');
  return config('accounts').users.find(u=>u.id===ownerId)?.username;
}

export function canvasBridge(){
  return {
    name:'night-local-canvas', apply:'serve',
    configureServer(server){
      if(server.config.mode!=='night' || server.config.server.host!=='127.0.0.1') return;
      server.middlewares.use('/_night',async (req,res)=>{
        res.setHeader('Cache-Control','private, no-store');
        res.setHeader('X-Content-Type-Options','nosniff');
        const fail=(status,message)=>{res.statusCode=status;res.end(message)};
        const origin='http://127.0.0.1:'+server.config.server.port;
        if(req.method==='GET' && req.url==='/ready' && req.headers.host===origin.slice(7))
          return res.end('night-local-v1');
        const auth=req.headers.authorization;
        if(req.method!=='POST'||req.headers.origin!==origin||req.headers.host!==origin.slice(7)||
           !auth?.startsWith('Bearer ')||!/^\/(?:\d{1,12}(?:\/\d{1,12})?)?$/.test(req.url))
          return fail(403,'请在本机登录个人书库。');
        try {
          const expected=ownerName();
          if(!expected) return fail(403,'本机未绑定书库所有者。');
          const response=await fetch('https://zhaohua-library-api.zhaohua-noir.workers.dev/api/auth/status',{
            headers:{Authorization:auth},redirect:'error',signal:AbortSignal.timeout(8000)
          });
          const status=await response.json();
          if(!response.ok||!status.authenticated||!status.archiveAccess||status.username!==expected)
            return fail(403,'仅本机书库所有者可读取校园资料。');
          const args=req.url.split('/').filter(Boolean);
          const {stdout}=await run('rtk',['proxy',root+'/.venv/bin/python','local/canvas.py',...args],
            {timeout:60000,encoding:'buffer',maxBuffer:32*1024*1024});
          res.setHeader('Content-Type',stdout.subarray(0,5).toString()==='%PDF-'?'application/pdf':'application/json');
          res.end(stdout);
        }catch(e){
          fail(503,e.code===3?'请检查 course-buddy 的 Canvas 授权或资料权限。':'暂时无法读取，请检查本机连接或文件格式。');
        }
      });
    }
  }
}
