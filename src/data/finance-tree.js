import {treeLayout} from '../lib/tree-layout.js';
import {atlas} from './finance-atlas.js';
import {groups} from './finance-branches.js';
export const nodes=new Map();
function add(id,name,parent,unit,point){
 const item={id,name,parent,unit,point,children:[],tone:unit?'fin-'+unit.id:'sage'};nodes.set(id,item);
 if(parent)nodes.get(parent).children.push(id);
 return item;
}
add('semester','数理金融',null);
for(const unit of atlas){
 add(unit.id,unit.title,'semester',unit);
 for(const [id,title,list] of groups[unit.id]){
  add(id,title,unit.id,unit);
  for(const key of list.split(' ')){const p=unit.points.find(p=>p[0]===key);add(key,p[1],id,unit,p);}
 }
}
export function semesterLayout(root,expanded){
 return treeLayout(nodes,root,expanded);
}
