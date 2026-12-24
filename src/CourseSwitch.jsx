import React, {useId} from 'react';
import {finance,software} from './courses';
import './course-controls.css';

export default function CourseSwitch({course, onChange}){
  const group = useId();
  return <><a className="mount-link" href="#mount" title="我的课程 · 添加课程" aria-label="我的课程与添加课程"><span aria-hidden="true">＋</span><span>我的课程</span></a><div className="course-switch" role="radiogroup" aria-label="选择课程" data-course={course.id}>
    <span className="course-switch-track" aria-hidden="true"/>
    {[software,finance].map(option=><label key={option.id}>
      <input type="radio" name={group} value={option.id} checked={course.id===option.id} onChange={()=>onChange(option)}/>
      <span>{option.title}</span>
    </label>)}
  </div></>;
}
