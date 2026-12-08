import React,{useMemo} from 'react';
const prose=new Set('p h1 h2 h3 h4 h5 h6 em strong blockquote ul ol li table thead tbody th td tr code pre span div br hr a sup sub'.split(' '));
const math=new Set('math semantics mrow mi mo mn mtext mfrac msqrt mroot mstyle merror mpadded mspace mphantom mfenced menclose msub msup msubsup munder mover munderover mmultiscripts mprescripts mtable mtr mtd mcolumn mtoken'.split(' '));
function safe(html, software){
 const doc=new DOMParser().parseFromString(html,'text/html');
 function draw(n,i){
  if(n.nodeType===3)return n.textContent;
  const tag=n.localName;if(!tag||tag==='annotation'||tag==='script'||tag==='style')return null;
  const children=Array.from(n.childNodes,draw);
  if(!prose.has(tag)&&!math.has(tag))return children;
  const attrs={key:i};
  if(tag==='a'){
   const href=n.getAttribute('href')||'';
   if(href.startsWith(software?'#library/':'#finance/library/')) attrs.href=href;
   if(software && href.startsWith('https://oc.sjtu.edu.cn/courses/95078/')) {
    attrs.href=href;attrs.target='_blank';attrs.rel='noreferrer';
   }
  }
  if(tag==='math')attrs.display=n.getAttribute('display')==='block'?'block':'inline';
  if(/^h[1-6]$/.test(tag)&&/^segment-[0-9:]+$/.test(n.id))attrs.id=n.id;
  if(math.has(tag)){
   for(const a of ['mathvariant','stretchy','accent','accentunder','fence','separator','linethickness','rowalign','columnalign','columnspacing','rowspacing','width','height','depth','displaystyle','scriptlevel']){
    if(n.hasAttribute(a))attrs[a]=n.getAttribute(a);
   }
  }
  if(tag==='br'||tag==='hr')return React.createElement(tag,attrs);
  return React.createElement(tag,attrs,...children);
 }
 return Array.from(doc.body.childNodes,draw);
}
export default function FinanceNote({html, software=false}){
 const content=useMemo(()=>safe(html,software),[html,software]);
 return <div className="fv-rich">{content}</div>;
}
