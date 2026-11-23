import React,{useMemo} from 'react';
const prose=new Set('p h1 h2 h3 h4 h5 h6 em strong blockquote ul ol li table thead tbody th td tr code pre span div br hr a sup sub'.split(' '));
const math=new Set('math semantics mrow mi mo mn mtext mfrac msqrt mroot mstyle merror mpadded mspace mphantom mfenced menclose msub msup msubsup munder mover munderover mmultiscripts mprescripts mtable mtr mtd mcolumn mtoken'.split(' '));
function safe(html){
 const doc=new DOMParser().parseFromString(html,'text/html');
 function draw(n,i){
  if(n.nodeType===3)return n.textContent;
  const tag=n.localName;if(!tag||tag==='annotation'||tag==='script'||tag==='style')return null;
  const children=Array.from(n.childNodes,draw);
  if(!prose.has(tag)&&!math.has(tag))return children;
  const attrs={key:i};
  if(tag==='a'&&n.getAttribute('href')?.startsWith('#finance/library/'))attrs.href=n.getAttribute('href');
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
export default function FinanceNote({html}){
 const content=useMemo(()=>safe(html),[html]);
 return <div className="fv-rich">{content}</div>;
}
