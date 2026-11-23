import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
const load=name=>JSON.parse(readFileSync(new URL('../src/data/'+name,import.meta.url)));
test('每个数理金融板块都能打开原创示例与数学排版',()=>{
 const books=load('finance-catalog.json'),text=load('sample-notes.json');
 assert.deepEqual(Object.keys(text).sort(),books.map(b=>b.id).sort());
 for(const id of ['cash','portfolio','pricing','forwards','options','risk']){
   const html=text['sample-'+id];
   assert.match(html,/<math /);
   assert.ok(html.includes('换个条件'));
 }
});
test('公开资产不含私人课件、字幕或归档',()=>{
 const root=new URL('../public/',import.meta.url);
 assert.deepEqual(readdirSync(root).sort(),['.nojekyll','assets','licenses']);
 assert.deepEqual(readdirSync(new URL('assets/',root)).sort(),['cover-magnolia-dusk-864.webp','cover-magnolia-dusk.webp','cover-magnolia.jpg','cover-pencil.jpg','favicon.png','reading.jpg']);
 assert.ok(!existsSync(new URL('../src/data/finance-files.json',import.meta.url)));
});
