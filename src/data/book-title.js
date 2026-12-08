// The caption keeps the original filename. Only the cover uses a reading title.
const readings={
 'intro.pdf':'金融市场导论','CML.html':'资本市场线','Prinsoner.html':'百囚犯与盒子问题',
 'Utility_maximization.ipynb':'效用最大化','efficient_frontier_2assets_no_short.html':'两资产有效前沿（禁止卖空）',
 'exponential distribution.html':'指数分布'
};
const extension=/\.(?:pptx?|docx?|md|txt|pdf|html?|ipynb|xlsx?|zip)$/i;
const numbered=/^((?:第\s*[零〇一二三四五六七八九十百\d]+\s*[讲节段]|0(?=[.．]))[.．、：:\s·-]*)/;
const dated=/^((?:\d{4}-)?\d{2}-\d{2}(?:\s*第\s*\d+\s*(?:节|课时))?[\s·：:-]*)/;
export function bookTitle(label){
 const ext=label.match(extension)?.[0]||'';
 const stem=label.slice(0,label.length-ext.length);
 const start=stem.match(dated)?.[1]||stem.match(numbered)?.[1]||'';
 const rest=stem.slice(start.length);
 const end=rest.match(/\s*·\s*(逐段整理|历史笔记|课时自动整理|时间线样稿|时间线笔记)$/)?.[0]||'';
 const core=rest.slice(0,rest.length-end.length);
 const transcript=core.match(/^软件工程\s*·\s*(第\s*\d+\s*段)课堂文字$/);
 const ordinal=(start.match(/第\s*[零〇一二三四五六七八九十百\d]+\s*(?:课时|[讲节段])/)||transcript?.slice(1)||[])[0]?.replaceAll(' ','');
 const date=start.match(/(?:\d{4}-)?\d{2}-\d{2}/)?.[0];
 const cover=readings[label]||(transcript?'软件工程课堂文字':core)||stem||label;
 const kicker=ordinal||(start.startsWith('0.')?'课程概述':date?.slice(-5).replace('-',' / '))||'';
 return {prefix:start,core,suffix:end+ext,cover,kicker,format:ext.slice(1).toUpperCase()};
}

