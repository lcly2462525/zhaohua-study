export function readLibraryFilters(query,categories){
  const search=new URLSearchParams(query);
  const group=search.get('group');
  return {
    group:categories.includes(group)||group==='已收藏'?group:'全部',
    query:search.get('q')??search.get('day')??''
  };
}

export function librarySuffix(group,query){
  const search=new URLSearchParams();
  if(group!=='全部')search.set('group',group);
  if(query)search.set('q',query);
  return search.size?'?'+search.toString():'';
}
