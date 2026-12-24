// A folder chosen explicitly by the reader. No file handle leaves this tab.
export async function openArchive(getFile) {
  const index = await getFile('_library.json');
  const library = JSON.parse(await index.text());
  if (library.format !== 'night.library.v1' || !library.courses?.se?.files ||
      !library.courses.finance?.files || !library.objects) throw Error('请选择完整的夜读书库目录。');

  async function read(digest, signal) {
    const meta = library.objects[digest];
    if (!/^[a-f0-9]{64}$/.test(digest) || !meta) throw Error('书库未收录这份文件。');
    signal?.throwIfAborted();
    const file = await getFile(digest);
    if (file.size !== meta.bytes) throw Error('本机文件大小与目录不符。');
    const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    signal?.throwIfAborted();
    const actual = Array.from(new Uint8Array(hash), b=>b.toString(16).padStart(2,'0')).join('');
    if (actual !== digest) throw Error('本机文件校验不通过。');
    return new Response(file, {headers:{'Content-Type':meta.mime}});
  }
  return {library,read};
}

export function archiveFromSelection(files) {
  const entries = new Map();
  for(const file of files) {
    if(file.webkitRelativePath.split('/').length===2)entries.set(file.name,file);
  }
  return openArchive(name=>{
    if(!entries.has(name))throw Error('请选中夜读书库文件夹本身。');
    return entries.get(name);
  });
}
