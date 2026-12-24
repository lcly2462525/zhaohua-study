import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement as h} from 'react';
import {renderToStaticMarkup as render} from 'react-dom/server';
import {createServer} from 'vite';

test('内置课程的日程能回到原文，财金总览分开计算笔记和课堂文字覆盖时间',async()=>{
  // SSR only. No browser, account service, school API or private library required.
  const app=await createServer({
    configFile:false,logLevel:'error',
    server:{middlewareMode:true,watch:null,hmr:false},
    resolve:{alias:{'@':process.cwd()+'/src'}}
  });
  try{
    const {CourseContext,finance,software}=await app.ssrLoadModule('/src/courses.js');
    const {default:Plan}=await app.ssrLoadModule('/src/Plan.jsx');
    const {FinanceOverview}=await app.ssrLoadModule('/src/FinanceCourse.jsx');
    for(const course of [finance,software]){
      const plan=course.topics.map(t=>({topic:t.id,done:false}));
      const body=render(h(CourseContext.Provider,{value:course},h(Plan,{prefs:{minutes:50},reviews:[],plan})));
      for(const topic of course.topics){
        const book=course.byId.get(course.noteForTopic(topic));
        assert.ok(book,topic.id);
        assert.ok(body.includes(course.itemHref(book)+'?from=plan'),book.label);
      }
    }
    const overview=render(h(FinanceOverview,{prefs:{},plan:[]}));
    for(const category of ['课堂笔记','课堂文字']){
      const latest=finance.books.filter(b=>b.category===category).map(b=>b.date).sort().at(-1);
      assert.ok(overview.includes(latest),category);
    }
    assert.doesNotMatch(overview,/11 月 23 日三个课时已列入回放目录/);
  }finally{await app.close()}
});
