import React from 'react';
import softwareBooks from './data/catalog.json';
import financeBooks from './data/finance-catalog.json';
import * as study from './data/study';
import {atlas,financePath,financeTopics,financeQuestions} from './data/finance-atlas';
export const software={...study,id:'se',title:'软件工程',code:'CS3331',books:softwareBooks,path:page=>'#'+page};
export const finance={id:'finance',title:'数理金融',code:'MATH4703',books:financeBooks,path:financePath,
 categories:['示例笔记','课程大纲'],topics:financeTopics,questions:financeQuestions,
 sourceForTopic:topic=>'sample-'+topic.id,noteForTopic:topic=>'sample-'+topic.id};
for(const course of [software,finance]){
 course.byId=new Map(course.books.map(b=>[b.id,b]));
 course.itemHref=book=>course.path('library/'+encodeURIComponent(book.id));
}
export const CourseContext=React.createContext(software);
export const useCourse=()=>React.useContext(CourseContext);
