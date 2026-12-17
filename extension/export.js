const params=new URLSearchParams(location.search),id=params.get('id'),isMarkdown=params.get('format')==='markdown';
const get=id=>document.getElementById(id);
let data,memory;
function node(tag,className,text){const result=document.createElement(tag);if(className)result.className=className;if(text!=null)result.textContent=text;return result;}
function options(){return {includeNote:get('include-note').checked,includeImage:get('include-image').checked};}
function render(){
  get('markdown-text').value=MemoryDetail.markdown(memory,data.collections,options());
  const article=get('print-document');article.replaceChildren(node('h1','',memory.title),node('p','meta','保存时间：'+MemoryDetail.timestamp(memory.createdAt)));
  const url=MemoryDetail.sourceUrl(memory.url);
  if(url){const line=node('p','meta','来源：');const link=node('a','',url);link.href=url;line.append(link);article.append(line);}
  const names=data.collections.filter(c=>(memory.collectionIds||[]).includes(c.id)).map(c=>c.name);
  if(names.length)article.append(node('p','meta','合集：'+names.join('、')));
  const image=MemoryDetail.preview(memory);
  if(options().includeImage && image){const img=node('img');img.src=image;img.alt='内容预览';img.referrerPolicy='no-referrer';img.addEventListener('error',()=>img.remove());article.append(img);}
  article.append(node('h2','','内容摘要'),node('p','export-body',memory.summary||'暂无摘要。'));
  for(const section of normalizeAnalysisSections(memory.analysisSections)){
    const list=node('ul');
    for(const point of section.points){
      const li=node('li');
      if(point.label)li.append(node('strong','',point.label+'：'));
      li.append(point.text);
      list.append(li);
    }
    article.append(node('h3','',(section.time ? section.time+' ' : '')+section.title),list);
  }
  article.append(node('h2','','保存的内容'),node('div','export-body',memory.content||'这条记忆没有保存文字内容。'));
  if(memory.tags?.length)article.append(node('h2','','标签'),node('p','export-body',memory.tags.join('、')));
  if(options().includeNote && memory.note)article.append(node('h2','','个人备注'),node('p','export-body export-note',memory.note));
}
for(const name of ['include-note','include-image'])get(name).addEventListener('change',()=>{if(memory)render();});
get('copy-markdown').addEventListener('click',async()=>{
  try{await navigator.clipboard.writeText(get('markdown-text').value);get('export-status').textContent='Markdown 已复制。';}
  catch{get('markdown-text').focus();get('markdown-text').select();get('export-status').textContent='请选中内容手动复制。';}
});
get('download-markdown').addEventListener('click',()=>{
  let url;
  try{url=URL.createObjectURL(new Blob([get('markdown-text').value],{type:'text/markdown;charset=utf-8'}));const link=node('a');link.href=url;link.download=MemoryDetail.filename(memory.title);document.body.append(link);link.click();link.remove();get('export-status').textContent='已发起下载。如果浏览器未保存文件，可复制下方 Markdown 内容。';setTimeout(()=>URL.revokeObjectURL(url),30000);}
  catch{if(url)URL.revokeObjectURL(url);get('export-status').textContent='当前浏览器无法下载，请复制下方 Markdown 内容。';}
});
get('print-memory').addEventListener('click',()=>{
  try{if(typeof window.print!=='function')throw Error();window.print();}
  catch{get('export-status').textContent='当前浏览器无法打开打印，请返回详情并导出 Markdown。';}
});
store.read().then(result=>{
  data=result;memory=data.memories.find(m=>m.id===id);
  if(!memory){get('export-help').textContent='这条记忆不存在或已被删除。';return;}
  document.title=memory.title+' · 记忆导出 · 记忆夹';get('back-detail').href='detail.html?id='+encodeURIComponent(id);
  get('export-title').textContent=isMarkdown?'导出 Markdown':'导出 PDF';
  get('export-help').textContent=isMarkdown?'下载文件或复制内容。支持 Markdown 的编辑器可以直接打开。':'点击下方按钮，在浏览器打印窗口中选择“另存为 PDF”。';
  get('include-image').checked=!isMarkdown;
  get('include-image').disabled=!(MemoryDetail.preview(memory));
  get('download-markdown').hidden=get('copy-markdown').hidden=!isMarkdown;
  get('print-memory').hidden=isMarkdown;get('print-document').hidden=isMarkdown;
  get('markdown-text').hidden=get('markdown-label').hidden=!isMarkdown;render();
}).catch(()=>{get('export-help').textContent='内容读取失败，请刷新后重试。';});
