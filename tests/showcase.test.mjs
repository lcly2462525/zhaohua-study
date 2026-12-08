import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
const load=name=>JSON.parse(readFileSync(new URL('../src/data/'+name,import.meta.url)));
test('每个数理金融板块都能打开原创示例与数学排版',()=>{
 const books=load('public-sample-books.json'),text=load('sample-notes.json');
 assert.deepEqual(Object.keys(text).sort(),books.map(b=>b.id).sort());
 for(const id of ['cash','portfolio','pricing','forwards','options','risk']){
   const html=text['sample-'+id];
   assert.match(html,/<math /);
   assert.ok(html.includes('换个条件'));
 }
});
test('公开资产不含私人课件、字幕或归档',()=>{
 const root=new URL('../public/',import.meta.url);
 assert.deepEqual(readdirSync(root).sort(),['.nojekyll','assets','finance-vendor','licenses']);
 assert.ok(!existsSync(new URL('finance-public/',root)));
 const files=load('finance-files.json');
 assert.ok(Object.values(files).every(f=>!f.html&&!f.markdown&&!f.text));
 const config=JSON.parse(readFileSync(new URL('../cloudflare/wrangler.jsonc',import.meta.url)));
 assert.equal(config.assets.run_worker_first,true,'所有私有文件路径都必须先验证账号');
 assert.match(config.assets.directory,/^\.private\//);
 const source=readFileSync(new URL('../src/FinanceArchive.jsx',import.meta.url),'utf8');
 assert.ok(!source.includes('/finance-public/'));
});
