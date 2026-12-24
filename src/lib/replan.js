import {latestByQuestion} from './practice.js';
import {buildPlan} from '../data/study.js';

export function propose({plan,topics,start,target,minutes,misses}){
  const completed=plan.filter(p=>p.done);
  const done=new Set(completed.map(p=>p.topic));
  const pending=topics.filter(t=>!done.has(t.id));
  const future=target ? buildPlan(start,target,minutes,misses,pending)
    : pending.map(t=>({topic:t.id,date:'',done:false}));
  const next=[...completed,...future];
  const scheduled=new Set(next.map(p=>p.topic));
  const omitted=topics.filter(t=>!scheduled.has(t.id));
  return {next,omitted,completed:completed.length};
}

export function latestMisses(history){
  const answers=latestByQuestion(history);
  const misses={};
  for(const a of answers.values())if(!a.correct)misses[a.topic]=(misses[a.topic]||0)+1;
  return misses;
}
