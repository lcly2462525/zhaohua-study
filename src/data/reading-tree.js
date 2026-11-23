import { chapters, concepts, relations, strands, themesFor, pageLabel } from './knowledge-map.js';
import { workedResponses } from './reading-responses.js';

export const courseId = 'course';
export const tree = new Map();
function add(item, parent) {
  const node = { ...item, parent: parent?.id || null, tone: item.tone || parent?.tone || 'sage', children: [] };
  if (tree.has(node.id)) throw new Error('Duplicate reading node ' + node.id);
  tree.set(node.id, node);
  if (parent) parent.children.push(node.id);
  return node;
}
function leaf(parent, key, name, text, extra) {
  return add({ id:parent.id+'.'+key, name, type:'leaf', text, ...extra },parent);
}
const root = add({ id: courseId, name:'软件工程', type:'course' });
for (const [i, strand] of strands.entries()) {
  const lane=add({ id:'strand-'+i, name:strand.name, tone:strand.tone, type:'strand' },root);
  for (const c of chapters.filter(item=>item.strand===i)) {
    const ch=add({ id:c.id, name:c.name, type:'chapter', chapter:c, text:c.question },lane);
    for (const t of themesFor(c.id)) {
      const topic=add({ id:t.id, name:t.name, type:'theme', chapter:c, theme:t, text:t.description, meta:pageLabel(t) },ch);
      leaf(topic,'key','内容要点',t.description);
      leaf(topic,'exercise','应用推演',workedResponses[c.id][t.start],{prompt:t.question});
    }
  }
}

// A concept belongs to one primary slide section. Prefer the section teaching
// the concept itself when an earlier page only mentions it in passing.
const primaryPage = {abstraction:40, modularity:40, validation:87, boundary:23, refinement:26, deployment:23};
for (const c of concepts) {
  const candidates=themesFor(c.chapter).filter(theme=>theme.links.includes(c.id));
  const home=candidates.find(theme=>theme.start===primaryPage[c.id]) || candidates[0];
  const parent=tree.get(home.id);
  const node=add({id:c.id,name:c.name,type:'concept',concept:c,chapter:parent.chapter,theme:home,text:c.definition},parent);
  leaf(node,'key','概念解释',c.definition);
  if (c.id==='lifecycle') {
    leaf(node,'stages','阶段与交付','用校园预约系统举例，可以沿着四个阶段核对工作成果。',{
      steps:[
        ['提出需求','先确定谁需要预约、何时可以取消，并约定怎样判断系统达到了目标。'],
        ['设计与开发','设计名额与预约记录之间的约束，实现后用并发申请检查最后一个座位只能分给一人。'],
        ['运行与维护','上线后跟踪错误和性能。学校更换认证平台时，更新登录适配、重测关联账号并保留回退方案。'],
        ['退役与迁移','停止接受新预约，移交仍然有效的记录，确认新系统接管后再关闭旧入口。'],
      ]
    });
  }
  leaf(node,'example','具体例子',c.example);
  const distinctions=relations.filter(edge=>edge.from===c.id||edge.to===c.id).map(edge=>edge.explanation);
  if (distinctions.length) leaf(node,'compare','概念辨析',distinctions[0],{more:distinctions.slice(1)});
  leaf(node,'check','自测与解析',c.answer,{prompt:c.question});
  leaf(node,'source','课堂出处','',{source:true});
}
for (const ch of chapters) for (const theme of themesFor(ch.id)) {
  leaf(tree.get(theme.id),'source','课件出处','',{source:true});
}
export function lineage(id) {
  const ancestors=[];
  for(let node=tree.get(id);node;node=tree.get(node.parent)) ancestors.unshift(node);
  return ancestors;
}
export function visibleTree(expanded) {
  const nodes=[], edges=[];
  let nextRow=0;
  function visit(id,depth) {
    const node=tree.get(id);
    const entry={node,depth,row:0};
    nodes.push(entry);
    const children=expanded.has(id)?node.children:[];
    const laidOut=children.map(child=>visit(child,depth+1));
    if (laidOut.length) {
      entry.row=(laidOut[0].row+laidOut.at(-1).row)/2;
      for(const child of laidOut) edges.push([entry,child]);
    } else entry.row=nextRow++;
    return entry;
  }
  visit(courseId,0);
  return {nodes,edges};
}
export function openPath(open,id,mode='open') {
  const node=tree.get(id);
  if (!node) return open;
  const next=new Set(open);
  for (const ancestor of lineage(id).slice(0,-1)) next.add(ancestor.id);
  if (node.children.length) {
    if (mode==='toggle'&&open.has(id)) next.delete(id);
    else next.add(id);
  }
  return next;
}

