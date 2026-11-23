import React,{useState} from 'react';
const data={
 duration:{title:'利率怎样改变债券价格',x:'到期年收益率',y:'债券现值',min:0,max:10,step:.25,unit:'%',fn:v=>5/(1+v/100)+105/(1+v/100)**2,caption:'面值 100，年票息 5，剩余两年。'},
 variance:{title:'分散化的幅度',x:'第一项资产权重',y:'组合波动率（%）',min:0,max:100,step:1,unit:'%',fn:v=>20*Math.hypot(v/100,1-v/100),caption:'两资产波动率均为 20%，相关系数为零。'},
 lines:{title:'证券市场线',x:'市场 β',y:'预期收益率（%）',min:0,max:2,step:.05,unit:'',fn:v=>2+5*v,caption:'无风险利率 2%，市场风险溢价 5%。'},
 basis:{title:'套保比率与剩余波动',x:'套保比率 h',y:'波动（价格单位）',min:0,max:2,step:.05,unit:'',fn:v=>Math.sqrt(9-9.6*v+4*v*v),caption:'现货、期货变动标准差 3 和 2，相关系数 0.8。最低点在 h=1.2。'},
 payoff:{title:'买入看涨的到期支付',x:'到期标的价格',y:'到期支付',min:80,max:120,step:1,unit:'',fn:v=>Math.max(v-100,0),caption:'执行价 100。曲线显示支付金额，尚未扣除权利金。'},
 spread:{title:'牛市价差的净收益',x:'到期标的价格',y:'净收益',min:85,max:125,step:1,unit:'',fn:v=>Math.max(v-100,0)-Math.max(v-110,0)-3,caption:'买入 100 看涨、卖出 110 看涨，两者净成本为 3。'}
};
const same={gmv:'variance',beta:'lines',cross:'basis',protect:null,discount:'duration'};
export default function FinanceFigure({id}){
 const cfg=data[id]||data[same[id]];return cfg?<Plot key={cfg.title} c={cfg}/>:null;
}
function Plot({c}){
 const [v,set]=useState((c.min+c.max)/2);const values=Array.from({length:81},(_,i)=>c.min+(c.max-c.min)*i/80);
 const ys=values.map(c.fn),lo=Math.min(...ys),hi=Math.max(...ys);
 const px=x=>38+(x-c.min)/(c.max-c.min)*235,py=y=>100-(y-lo)/(hi-lo||1)*76;
 const line=values.map((x,i)=>(i?'L':'M')+px(x).toFixed(1)+' '+py(c.fn(x)).toFixed(1)).join(' ');
 const num=x=>Number(x.toFixed(2));
 return <figure className="mf-plot"><h3>{c.title}</h3><small>{c.y}</small><svg viewBox="0 0 292 125" role="img" aria-label={c.title+'，'+c.caption}><path d="M38 19V100H273" stroke="#6f7b70" fill="none"/>{[lo,hi].map(y=><text key={y} x="32" y={py(y)+4} textAnchor="end">{num(y)}</text>)}<text x="38" y="119">{c.min}</text><text x="273" y="119" textAnchor="end">{c.max}</text><path d={line} fill="none" stroke="var(--accent)" strokeWidth="2.7"/><circle cx={px(v)} cy={py(c.fn(v))} r="4" fill="var(--accent)"/></svg><label>{c.x} {num(v)}{c.unit} <output>{c.y} {num(c.fn(v))}</output><input aria-label={c.x} type="range" min={c.min} max={c.max} step={c.step} value={v} onChange={e=>set(+e.target.value)}/></label><figcaption>{c.caption} 原创示例。</figcaption></figure>;
}

