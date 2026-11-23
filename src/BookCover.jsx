import React,{useState} from 'react';
import {useCourse} from './courses';
import {shelfDate,shelfTone} from './data/shelf-order';
import {bookTitle} from './data/book-title';
export default function BookCover({book,href}){
 const {itemHref}=useCourse();
 const [tip,setTip]=useState(null);
 function showTip(e){
  if(e.type==='pointerenter'&&e.pointerType!=='mouse')return;
  const box=e.currentTarget.getBoundingClientRect();
  setTip({[box.left+245>document.documentElement.clientWidth-10?'right':'left']:0});
 }
 const title=bookTitle(book.label),date=shelfDate(book);
 const info=[book.locked?'待开放':book.pages?book.pages+' 页':'',title.prefix.includes(date)?'':date].filter(Boolean);
 const eyebrow=title.kicker==='课程概述'?'导论':title.kicker||book.category;
 return <a className={'book-card shelf-volume '+(book.locked?'pending':'')} href={href||itemHref(book)} aria-label={book.label+'，'+book.category}
  onPointerEnter={showTip} onPointerLeave={()=>setTip(null)} onFocus={showTip} onBlur={()=>setTip(null)} onKeyDown={e=>{if(e.key==='Escape')setTip(null);}}>
  <div className={'book-cover cover-'+shelfTone(book.category)} aria-hidden="true">
   <span className="volume-order">{eyebrow}</span><b>{title.cover}</b>
   <span className="volume-foot">{title.kicker?book.category:title.format}</span>
  </div>
  <strong className="volume-caption">{title.prefix&&<span className="volume-prefix">{title.prefix}</span>}<span className="volume-core">{title.core}</span>{title.suffix&&<span className="volume-suffix">{title.suffix}</span>}</strong>
  {info.length>0&&<span className="volume-info">{info.join(' · ')}</span>}
  {tip&&<span className="volume-tip" style={tip} aria-hidden="true">{book.label}</span>}
 </a>;
}
