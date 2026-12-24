const financeReading = {
  cash: ['n-02'], portfolio: ['lesson-182579'], pricing: ['lesson-208107'],
  forwards: ['n-2026-11-02-第8节'], options: ['lesson-257864'], risk: ['sample-risk'],
  duration: ['b-151578','f-13915272',27], tangency: ['lesson-182583','f-14032924',30],
  apt: ['n-2026-11-02-第6节'], basis: ['lesson-245627'],
  payoff: ['lesson-270455'], protect: ['sample-risk']
};

export function readingFor(question,topics){
  if(question.chapter){
    const chapter=topics.find(t=>t.id===question.chapter);
    if(!chapter)return [];
    return [
      {id:'canvas-file-'+chapter.slide,page:question.page},
      {id:'reviewed-note-'+chapter.note}
    ];
  }
  const [note,file,page]=financeReading[question.id.replace(/^mf-q-/,'')]||[];
  return [file&&{id:file,page},note&&{id:note},{id:'sample-'+question.topic}]
    .filter((entry,i,all)=>entry&&all.findIndex(x=>x?.id===entry.id)===i);
}

export function latestByQuestion(history){
  return new Map(history.map(a=>[a.question,a]));
}

export function selectQuestions(pool,history){
  const latest=latestByQuestion(history);
  function rank(q){
    const last=latest.get(q.id);
    return !last?0:last.correct?2:1;
  }
  return [...pool].sort((a,b)=>rank(a)-rank(b)||
    (latest.get(a.id)?.at||0)-(latest.get(b.id)?.at||0)).slice(0,3);
}

export function startRound(questions,scope='all'){
  return {ids:questions.map(q=>q.id),scope,index:0,pick:null,checked:false,score:0};
}

export function pendingReviews(questions,history,queue){
  const latest=latestByQuestion(history);
  return queue.map(id=>questions.find(q=>q.id===id))
    .filter(q=>q&&latest.get(q.id)?.correct===false);
}
