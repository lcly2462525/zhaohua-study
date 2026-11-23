import React, { useRef, useState } from 'react';
import { ArrowRight, BookOpen, Library, ListChecks, Network } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger } from './components/ui/tabs';
import { Button } from './components/ui/button';
import CourseSwitch from './CourseSwitch';
import {oldSite} from './data/study';
import { slideThemes } from './data/knowledge-map';
import './cover.css';

function coverChapters(course) {
 const isFinance = course.id === 'finance';
 return [
  {
    id: 'overview', label: '课程总览', title: '朝花夕拾', lead: '把知识留住。',
    description: isFinance ? '翻开学期导图与六篇示例笔记。' : '翻开课件、笔记与课堂文字。',
    action: '进入课程', count: course.books.length + ' 份资料', icon: Library,
    image: 'assets/cover-magnolia.jpg',
    webp: 'assets/cover-magnolia-dusk-864.webp 864w, assets/cover-magnolia-dusk.webp 1536w'
  },
  {
    id: 'map', label: '思维导图', title: '思维导图', lead: isFinance ? '从现金流到定价。' : '从需求走到设计。',
    description: '沿着知识点，回到对应的讲义。',
    action: '展开思维导图', count: isFinance ? course.topics.length + ' 个板块' : slideThemes.length + ' 个课件主题', icon: Network,
    image: 'assets/reading.jpg'
  },
  {
    id: 'practice', label: '练习自检', title: '练习自检', lead: '合上书，试一题。',
    description: isFinance ? '用一道题，检验定价的思路。' : '用三道情境题，检验这一章。',
    action: '开始自检', count: course.questions.length + ' 道题', icon: ListChecks,
    image: 'assets/cover-pencil.jpg'
  }
 ];
}

export default function LandingPage({course,onCourseChange}) {
  const chapters = coverChapters(course);
  const [selected, setSelected] = useState(chapters[0].id);
  const touchStart = useRef(null);
  const index = chapters.findIndex(chapter => chapter.id === selected);

  function finishSwipe(event) {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start || event.changedTouches.length !== 1) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - start.clientX;
    const dy = touch.clientY - start.clientY;
    if (Math.abs(dx) < 55 || Math.abs(dx) < 1.6 * Math.abs(dy)) return;
    const next = (index + (dx < 0 ? 1 : -1) + chapters.length) % chapters.length;
    setSelected(chapters[next].id);
  }

  return <main className="night-cover">
    <header className="cover-header">
      <div className="cover-imprint"><BookOpen aria-hidden="true" strokeWidth={1.45}/><span>朝花夕拾</span><i aria-hidden="true"/><small>夜读</small></div>
      <div className="showcase-actions"><a href={oldSite+'/#login'}>账号登录</a><CourseSwitch course={course} onChange={onCourseChange}/></div>
    </header>
    <Tabs className="cover-tabs" value={selected} onValueChange={setSelected}>
      <footer className="cover-footer">
        <TabsList className="cover-index" aria-label="首页导览">
          {chapters.map(({ id, label, icon: Icon, count }) => <TabsTrigger key={id} id={'cover-tab-'+id} value={id} aria-controls={'cover-panel-'+id} className="cover-index-item">
            <Icon aria-hidden="true" strokeWidth={1.45} size={19}/>
            <span>{label}</span><small>{count}</small>
          </TabsTrigger>)}
        </TabsList>
      </footer>
      <div className="cover-stage"
        onTouchStart={e => {touchStart.current = e.touches.length === 1 ? {clientX:e.touches[0].clientX, clientY:e.touches[0].clientY} : null;}}
        onTouchEnd={finishSwipe} onTouchCancel={() => {touchStart.current = null;}}>
        <div className="cover-plates" aria-hidden="true">
          {chapters.map((item, i) => <picture key={item.id}>
            {item.webp && <source type="image/webp" srcSet={item.webp} sizes="(max-width:700px) 100vw, 89vw"/>}
            <img src={item.image} className={'cover-plate plate-' + item.id} data-visible={selected === item.id} alt="" fetchPriority={i === 0 ? 'high' : 'low'} draggable="false"/>
          </picture>)}
        </div>
        <div className="cover-shading" aria-hidden="true"/>
        {chapters.map(item => <div key={item.id} id={'cover-panel-'+item.id} role="tabpanel" aria-labelledby={'cover-tab-'+item.id} hidden={item.id !== selected} className="cover-panel">
          <p className="cover-context"><span aria-hidden="true"/>{course.title} <i aria-hidden="true"/> {course.code}</p>
          <h1>{item.title}</h1>
          <p className="cover-lead">{item.lead}</p>
          <p className="cover-description">{item.description}</p>
          <div className="cover-entry-actions"><Button asChild className="cover-enter"><a href={course.path(item.id)}>{item.action}<ArrowRight aria-hidden="true" size={16}/></a></Button>
            {item.id==='overview'&&<a className="cover-browse" href={course.path('library')}>课程资料</a>}
          </div>
        </div>)}
      </div>
    </Tabs>
  </main>;
}
