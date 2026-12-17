const view = id => document.getElementById(id);
const memoryId = new URLSearchParams(location.search).get('id');
let data, memory, dirty = false, saving = false;
const detailMenu = view('detail-menu');
const collectionDialog = view('collection-dialog');
function node(tag, className, text) { const result=document.createElement(tag); if(className)result.className=className; if(text!=null)result.textContent=text; return result; }
function status(id, text, error=false) { view(id).textContent=text; view(id).classList.toggle('error',error); }
function updateNoteState() { view('note-count').textContent=view('memory-note').value.length+' / 2000'; view('save-note').disabled=!dirty||saving; }
async function saveNote() {
  if(!dirty)return true;
  const value=view('memory-note').value;
  saving=true;updateNoteState();status('note-status','正在保存…');
  try {
    const result=await send({type:'UPDATE_MEMORY',id:memory.id,note:value});
    if(!result?.ok)throw Error(result?.error||'保存失败');
    memory=result.memory;
    dirty=view('memory-note').value!==value;
    status('note-status',dirty?'已保存先前修改，还有新的内容未保存。':'备注已保存。');
    return !dirty;
  }catch(error){status('note-status','备注保存失败：'+error.message,true);return false;}
  finally{saving=false;updateNoteState();}
}
function renderCollections() {
  const ids = memory.collectionIds || [];
  const tags = view('collection-tags');
  tags.replaceChildren(...data.collections.filter(c=>ids.includes(c.id)).map(c=>node('span','collection-chip',c.name)));
  tags.hidden = !tags.childElementCount;
  const select = view('collection-select');
  select.replaceChildren(new Option('选择合集…', ''), ...data.collections.map(c =>
    new Option((ids.includes(c.id) ? '移出 · ' : '添加 · ') + c.name, c.id)));
  select.hidden = !data.collections.length;
  view('no-collections').hidden = Boolean(data.collections.length);
}
function renderRelated() {
  const items=MemoryDetail.related(memory,data.memories,data.collections);
  view('related-section').hidden=!items.length;
  view('related-list').replaceChildren(...items.map(item=>{
    const link=MemoryCard.create(item.memory);link.title=item.reason;
    link.addEventListener('click',async event=>{
      if(!dirty||event.ctrlKey||event.metaKey||event.shiftKey)return;
      event.preventDefault();if(await saveNote())location.href=link.href;
    });return link;
  }));
}
function renderSummary() {
  const result = MemoryText.organized(memory);
  const hasSummary = Boolean(result.summary || result.sections.length || result.points.length);
  const screen = memory.analysisScope === "screen";
  const partial = memory.analysisScope === "partial";
  const intro = result.points.length > 1 && result.points.join("；") === result.summary ? "" : result.summary;
  view("summary-label").textContent = screen && hasSummary ? "屏幕摘要" : "模型整理";
  view("memory-summary").hidden = !intro;
  view("memory-summary").textContent = intro;
  const context = view("analysis-context");
  context.textContent = hasSummary ? (screen ? "基于保存时的可见画面" : partial ? "基于已保存的部分内容" : "") :
    !data.aiSettings.enabled ? "模型整理未开启。" :
    memory.aiStatus === "error" ? "上次整理失败，可重试。" :
    memory.aiStatus === "pending" ? "正在等待模型整理…" :
    memory.aiStatus === "insufficient" || !MemoryText.hasSubstance(MemoryText.content(memory))
      ? "可用内容不足，暂未生成摘要。" : "暂未生成摘要。";
  context.hidden = !context.textContent;
  const icons = { steps: "🛠️", caution: "⚠️", comparison: "📊", usage: "🎯", facts: "📌", context: "🔎" };
  view("summary-sections").replaceChildren(...result.sections.map(({ title, kind, items }) => {
    const section = node("section", "summary-section");
    const heading = node("h3");
    if (icons[kind]) {
      const icon = node("span", "section-icon", icons[kind]);
      icon.setAttribute("aria-hidden", "true");
      heading.append(icon);
    }
    heading.append(document.createTextNode(title));
    const list = node("ul", "memory-points");
    list.replaceChildren(...items.map(item => node("li", "", item)));
    section.append(heading, list);
    return section;
  }));
  const details = result.sections.length ? [] : result.points.filter(point => point !== intro).slice(0, 5);
  view("memory-points-group").hidden = !details.length;
  view("memory-points").replaceChildren(...details.map(point => {
    const item = node("li");
    const section = point.match(/^\s*([^：:]{2,16})[：:]\s*(.+)$/s);
    if (section) item.append(node("strong", "", section[1] + "："), document.createTextNode(section[2]));
    else item.textContent = point;
    return item;
  }));
  view("analyze-memory").hidden = !data.aiSettings.enabled;
  view("analyze-memory").textContent = hasSummary ? "重新整理" : memory.aiStatus === "error" ? "重试" : "生成摘要";
  view("memory-tags").replaceChildren(...(memory.tags || []).map(tag => node("span", "memory-tag", "# " + tag)));
}

let previewMode = 'card';
let embedTimer;
function showEmbed(url) {
  const frame = view('web-embed-frame');
  if (frame.getAttribute('src') === url) return;
  frame.setAttribute('src', url);
  view('web-embed-hint').hidden = true;
  clearTimeout(embedTimer);
  embedTimer = setTimeout(() => { view('web-embed-hint').hidden = false; }, 8000);
}
function renderPreview() {
  const image = MemoryDetail.preview(memory);
  const url = MemoryDetail.sourceUrl(memory.url);
  const canEmbed = memory.type !== 'region' && Boolean(url);
  const useEmbed = canEmbed && previewMode === 'embed';
  view('preview-mode').hidden = !canEmbed;
  for (const button of view('preview-mode').querySelectorAll('button[data-mode]')) {
    button.setAttribute('aria-pressed', String(button.dataset.mode === previewMode));
  }
  view('web-embed').hidden = !useEmbed;
  view('preview-enlarge').hidden = useEmbed || !image;
  view('preview-empty').hidden = useEmbed || Boolean(image);
  if (useEmbed) showEmbed(url);
  if (!useEmbed && image) view('preview-image').src = image;
  view('preview-dialog-kind').textContent = MemoryDetail.previewKind(memory) === 'cover' ? '网页封面' : '保存时的截图';
  const sourceLink = view('open-source');
  sourceLink.hidden = !url;
  if (url) sourceLink.href = url;
  else sourceLink.removeAttribute('href');
  view('open-source-label').textContent = MemoryDetail.mediaKind(memory) === 'video' ? '打开原视频' : '打开原网页';
}
function renderSource() {
  const source = MemoryDetail.sourceIdentity(memory.url, memory.sourceIcon, memory.sourceName);
  view('memory-site').textContent = source.displayName;
  view('preview-site-name').textContent = source.displayName;
  for (const id of ['source-logo', 'preview-site-icon']) {
    const logo = view(id);
    if (logo.getAttribute('src') !== source.icon) logo.src = source.icon;
  }
}
function render() {
  document.title=(memory.title||'记忆详情')+' · 记忆夹';
  view('memory-title').textContent=memory.title||'未命名网页';
  renderSource();
  view('memory-time').textContent=MemoryDetail.timestamp(memory.createdAt);
  if(!Number.isNaN(Date.parse(memory.createdAt)))view('memory-time').dateTime=memory.createdAt;
  view('detail-actions').hidden=false;
  view('share-jump').href='share.html?id='+encodeURIComponent(memory.id);
  view('ask-memory').hidden=false;
  view('ask-memory').href='memory-dialogue.html?id='+encodeURIComponent(memory.id);
  renderPreview();
  if(!dirty)view('memory-note').value=memory.note||'';updateNoteState();
  if (memory.aiStatus === 'error') status('ai-status', '模型整理未完成，可以重试。', true);
  renderCollections();renderSummary();renderRelated();
  view('page-error').hidden=true;view('detail-layout').hidden=false;
}
for (const id of ['source-logo', 'preview-site-icon']) view(id).addEventListener('error', event=>{
  const fallback = MemoryDetail.sourceIdentity('').icon;
  if (event.currentTarget.src !== fallback) event.currentTarget.src = fallback;
});
view('preview-image').addEventListener('error',()=>{
  if(view('preview-enlarge').hidden)return;
  view('preview-enlarge').hidden=true;view('preview-empty').hidden=false;
});
view('memory-note').addEventListener('input',()=>{dirty=true;updateNoteState();status('note-status','尚未保存。');});
view('save-note').addEventListener('click',saveNote);
window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
view('preview-enlarge').addEventListener('click',()=>{
  view('large-preview').src = view('preview-image').src;
  view('preview-dialog').showModal();
});
view('web-embed-frame').addEventListener('load',()=>{
  clearTimeout(embedTimer);
  view('web-embed-hint').hidden=true;
});
view('preview-mode').addEventListener('click',async event=>{
  const button=event.target.closest('button[data-mode]');
  if(!button||!memory)return;
  previewMode=button.dataset.mode;
  renderPreview();
  try{await updatePreviewSettings({embed:previewMode==='embed'});}catch{}
});
view('close-preview').addEventListener('click',()=>view('preview-dialog').close());
view('preview-dialog').addEventListener('click',event=>{if(event.target===view('preview-dialog'))view('preview-dialog').close();});
view('collection-select').addEventListener('change',async event=>{
  const collectionId=event.target.value;if(!collectionId)return;
  event.target.disabled=true;
  try {const result=await send({type:'UPDATE_MEMORY',id:memory.id,toggleCollection:collectionId});if(!result?.ok)throw Error(result?.error||'更新失败');memory=result.memory;renderCollections();renderRelated();collectionDialog.close();}
  catch(error){status('collection-status',error.message,true);}finally{event.target.disabled=false;}
});
view('analyze-memory').addEventListener('click',async()=>{
  const button=view('analyze-memory');button.disabled=true;status('ai-status','正在整理…');
  try{const result=await send({type:'ANALYZE_MEMORY',id:memory.id});if(!result?.ok)throw Error(result?.aiError||result?.error||'整理失败');data=await store.read();const latest=data.memories.find(m=>m.id===memoryId);if(!latest)throw Error('记忆已被删除');memory=latest;view('memory-title').textContent=memory.title;renderSummary();renderCollections();renderRelated();status('ai-status',result.aiStatus==='insufficient'?'':'整理完成。');}
  catch(error){status('ai-status',error.message,true);}finally{button.disabled=false;}
});
for (const id of ['share-jump', 'ask-memory']) view(id).addEventListener('click',async event=>{
  if(!dirty || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)return;
  event.preventDefault();
  if(await saveNote())location.href=view(id).href;
});
document.addEventListener('click', event=>{
  if(detailMenu.open && !detailMenu.contains(event.target))detailMenu.open=false;
});
document.addEventListener('keydown', event=>{
  if(event.key==='Escape' && detailMenu.open){detailMenu.open=false;detailMenu.querySelector('summary').focus();}
});
view('note-jump').addEventListener('click',()=>{
  detailMenu.open=false;
  view('note-area').scrollIntoView({block:'center'});
  view('memory-note').focus({preventScroll:true});
});
view('open-collections').addEventListener('click',()=>{
  detailMenu.open=false;
  status('collection-status','');
  collectionDialog.showModal();
});
view('close-collections').addEventListener('click',()=>collectionDialog.close());
collectionDialog.addEventListener('close',()=>detailMenu.querySelector('summary').focus({preventScroll:true}));
view('delete-memory').addEventListener('click',async()=>{
  detailMenu.open=false;
  if(!confirm('确定删除这条记忆及其备注吗？'))return;
  try{const result=await send({type:'DELETE_MEMORY',id:memory.id});if(!result?.ok)throw Error(result?.error||'删除失败');dirty=false;location.href='library.html';}
  catch(error){status('note-status',error.message,true);}
});
store.read().then(result=>{
  data=result;memory=data.memories.find(m=>m.id===memoryId);
  if(!memory){view('page-error').textContent='这条记忆不存在或已被删除。请返回全部记忆。';return;}
  previewMode=data.previewSettings.embed?'embed':'card';
  render();
}).catch(()=>{view('page-error').textContent='暂时无法读取记忆，请刷新页面后重试。';});
let storageRevision=0;
api.storage.onChanged.addListener(async(changes,area)=>{
  if(area!=='local'||!memory)return;
  if(changes.previewSettings&&!changes.memories&&!changes.memoryAssets&&!changes.collections){
    previewMode=changes.previewSettings.newValue?.embed===false?'card':'embed';
    renderPreview();
    return;
  }
  if(!changes.memories&&!changes.memoryAssets&&!changes.collections)return;
  const revision=++storageRevision;
  try{
    const latestData=await store.read();if(revision!==storageRevision)return;
    const latest=latestData.memories.find(item=>item.id===memoryId);
    if(!latest){view('detail-layout').hidden=true;view('detail-actions').hidden=true;view('ask-memory').hidden=true;if(collectionDialog.open)collectionDialog.close();view('page-error').hidden=false;view('page-error').textContent='这条记忆已被移除。请返回全部记忆。';return;}
    data=latestData;memory=latest;view('memory-title').textContent=memory.title;renderSource();renderPreview();renderSummary();renderCollections();renderRelated();
    if(!dirty){view('memory-note').value=memory.note||'';updateNoteState();}
  }catch{status('note-status','本地数据刷新失败，请稍后刷新页面。',true);}
});
