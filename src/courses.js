import React from 'react';
import softwareBooks from './data/online-software-books.json';
import financeBooks from './data/finance-catalog.json';
import publicSamples from './data/public-sample-books.json';
import * as study from './data/study';
import {atlas,financePath,financeTopics,financeQuestions} from './data/finance-atlas';
const noteIds=['n-02','lesson-182581','n-2026-11-02-第6节','n-2026-11-09-第8节',null,null];
const sourceIds=['f-13915272','f-14032924','t-208107','t-233327','syllabus','syllabus'];
const index=topic=>atlas.findIndex(unit=>unit.id===topic.id);
const localBooks=new Map(softwareBooks.map(book=>[book.id,book]));

export const software={...study,id:'se',title:'软件工程',code:'CS3331',books:[...localBooks.values()],path:page=>'#'+page};
export const finance={id:'finance',title:'数理金融',code:'MATH4703',books:[...financeBooks,...publicSamples],path:financePath,
 categories:['课件','课堂笔记','课堂文字','作业与练习','课程大纲','学习导航','示例笔记'],topics:financeTopics,questions:financeQuestions,
 sourceForTopic:topic=>sourceIds[index(topic)],noteForTopic:topic=>noteIds[index(topic)]||'syllabus'};
for(const course of [software,finance]){
 course.byId=new Map(course.books.map(b=>[b.id,b]));
 course.itemHref=book=>course.path('library/'+encodeURIComponent(book.id));
}
export const CourseContext=React.createContext(software);
export const useCourse=()=>React.useContext(CourseContext);
