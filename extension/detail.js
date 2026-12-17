const view = id => document.getElementById(id);
const memoryId = new URLSearchParams(location.search).get('id');
let data, memory, dirty = false, saving = false;
const fallbackIcon = MemoryDetail.sourceIdentity('').icon;
let sourceFor = MemoryDetail.cachedSources([]);
let requestedIcon = false, showAllRelated = false;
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
  view('collection-tags').replaceChildren(...data.collections.filter(c=>(memory.collectionIds||[]).includes(c.id)).map(c=>node('span','collection-chip',c.name)));
  const select=view('collection-select');select.replaceChildren(new Option('选择合集…',''));
  data.collections.forEach(c=>select.append(new Option(((memory.collectionIds||[]).includes(c.id)?'✓ ':'')+c.name,c.id)));
}
function renderRelated() {
  const items=MemoryDetail.related(memory,data.memories,data.collections);
  view('related-empty').hidden=items.length>0;
  view('related-count').textContent=items.length ? items.length+' 条' : '';
  const more = view('related-more');
  more.hidden=items.length<=6;
  more.setAttribute('aria-expanded', String(showAllRelated && !more.hidden));
  more.textContent=showAllRelated ? '收起相关记忆' : '查看全部 '+items.length+' 条';
  view('related-list').replaceChildren(...(showAllRelated ? items : items.slice(0,6)).map(item=>{
    const link=MemoryCard.create(item.memory,sourceFor(item.memory));link.title=item.reason;
    link.addEventListener('click',async event=>{
      if(!dirty||event.ctrlKey||event.metaKey||event.shiftKey)return;
      event.preventDefault();if(await saveNote())location.href=link.href;
    });return link;
  }));
}
view('related-more').addEventListener('click',()=>{
  showAllRelated=!showAllRelated;
  renderRelated();
  if (showAllRelated) view('related-list').children[6]?.focus();
  else view('related-more').focus();
});
function analysisPoint({label, text}) {
  const li = node('li');
  if (label) li.append(node('strong', '', label.replace(/[：:]\s*$/, '') + '：'));
  li.append(text);
  return li;
}
function renderSummary(sections = normalizeAnalysisSections(memory.analysisSections)) {
  const ai = memory.aiStatus === 'ready' || sections.length > 0;
  const kind = memory.type === 'region' ? '截图' : ({video:'视频', image:'图文', page:'网页'})[MemoryDetail.mediaKind(memory)];
  const title = view('summary-title');
  if (title) title.textContent = ai ? '帮你总结' + kind : '内容摘要';
  const points = !sections.length && Array.isArray(memory.points)
    ? memory.points.filter(point => typeof point === 'string' && point.trim() && point !== memory.summary).slice(0, 5) : [];
  const summary = view('memory-summary');
  summary.hidden = (!ai && points.length > 0) || (!memory.summary && (ai || points.length > 0));
  summary.classList.toggle('ai-lead', ai);
  summary.textContent = memory.summary || '暂无摘要。';
  view('summary-origin').textContent = ai ? 'AI 总结' : memory.summary || points.length ? '本地提要' : '';
  const list = view('memory-points');
  list.hidden = points.length === 0;
  list.replaceChildren(...points.map(point => {
    const parts = point.match(/^([^：:]{1,14})[：:]\s*(.+)$/);
    return analysisPoint(parts ? {label:parts[1], text:parts[2]} : {text:point});
  }));
  view('memory-tags').replaceChildren(...(memory.tags||[]).map(tag=>node('span','memory-tag','# '+tag)));
}
function chapterHeader(time, index, count) {
  const row = node('div', 'chapter-time');
  const source = MemoryDetail.sourceUrl(memory.url);
  const url = source && new URL(source);
  const bili = url && /(^|\.)bilibili\.com$/.test(url.hostname) && url.pathname.startsWith('/video/');
  const youtube = url && ((/(^|\.)youtube\.com$/.test(url.hostname) && url.pathname === '/watch') || url.hostname === 'youtu.be');
  const stamp = node(bili || youtube ? 'a' : 'span', '', time);
  if (bili || youtube) {
    url.searchParams.set('t', chapterSeconds(time) + (youtube ? 's' : ''));
    stamp.href = url.href;
    stamp.target = '_blank';
    stamp.rel = 'noopener noreferrer';
    stamp.title = '从 ' + time + ' 打开原视频';
  }
  const bar = node('span', 'chapter-progress');
  bar.setAttribute('aria-hidden', 'true');
  for (let i=0; i<count; i++) bar.append(node('i', i === index ? 'current' : ''));
  row.append(stamp, bar);
  return row;
}
function renderChapter(section, index, sections) {
  const block = node('section', 'analysis-chapter');
  const video = MemoryDetail.mediaKind(memory) === 'video';
  if (video && section.time) block.append(chapterHeader(section.time, index, sections.length));
  const heading = node('h3');
  heading.append(node('span', '', section.title));
  const list = node('ul');
  list.append(...section.points.map(analysisPoint));
  block.append(heading, list);
  const second = memory.previewSecond;
  if (video && Number.isFinite(second) && sections.every(item => item.time) &&
      second >= chapterSeconds(section.time) && (!sections[index+1] || second < chapterSeconds(sections[index+1].time))) {
    const image = MemoryDetail.preview(memory);
    if (image) {
      const frame = node('img', 'chapter-frame');
      frame.src = image;
      frame.alt = '保存时的视频画面';
      block.append(frame);
    }
  }
  return block;
}
function renderAnalysis(sections = normalizeAnalysisSections(memory.analysisSections)) {
  const detail = memory.analysisDetail?.trim();
  const hasAnalysis = detail || sections.length || memory.aiStatus === 'ready';
  view('detail-origin').textContent = hasAnalysis ? (memory.type !== 'page' ? '基于保存的截图' : memory.analysisSource === 'live' ? '基于原网页' : '基于保存的内容') : '';
  const paragraphs = (detail || '').split(/\n+/).filter(text => text && text.trim() !== memory.summary);
  view('analysis-detail').replaceChildren(...(sections.length ? sections.map(renderChapter) : paragraphs.map(text => node('p', '', text))));
  view('saved-content-section').hidden = !memory.content;
  view('saved-content').textContent = memory.content || '';
  view('analyze-memory').hidden = !data.aiSettings.enabled;
  view('analyze-memory').textContent = hasAnalysis ? '重新整理' : '模型整理';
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
  const image=MemoryDetail.preview(memory);
  const kind=MemoryDetail.previewKind(memory);
  const isPage=memory.type!=='region';
  const url=MemoryDetail.sourceUrl(memory.url);
  const canEmbed=isPage&&!!url;
  const useEmbed=canEmbed&&previewMode==='embed';
  view('preview-mode').hidden=!canEmbed;
  if(canEmbed){
    for(const button of view('preview-mode').querySelectorAll('button[data-mode]'))
      button.setAttribute('aria-pressed',String(button.dataset.mode===previewMode));
  }
  view('web-embed').hidden=!useEmbed;
  view('web-preview').hidden=!isPage||useEmbed;
  view('preview-enlarge').hidden=isPage||!image;
  view('preview-empty').hidden=isPage||!!image;
  view('preview-eyebrow').textContent=isPage?'LINK PREVIEW':'SAVED REGION';
  if(isPage){
    if(useEmbed)showEmbed(url);
    const source=sourceFor(memory);
    view('web-preview-host').textContent=source.host||source.name;
    view('web-preview-host').title=source.host||'';
    view('web-preview-title').textContent=memory.title||'未命名网页';
    view('web-preview-desc').textContent=memory.summary||'';
    const logo=view('web-preview-icon');
    setSourceLogo(logo,source.icon);
    // Only a real cover may fill the hero; an old viewport screenshot stays
    // behind an explicit action so it cannot dominate the page.
    const cover=kind==='cover'?image:'';
    view('web-preview-cover').hidden=!cover;
    const coverImage=view('web-preview-image');
    if(cover){coverImage.src=cover;coverImage.alt=memory.title||'网页封面';}
    else coverImage.removeAttribute('src');
    view('preview-legacy').hidden=kind!=='snapshot';
    view('preview-legacy-hint').hidden=kind!=='snapshot';
  }
  if(image){view('preview-image').src=image;view('large-preview').src=image;}
  view('preview-dialog-kind').textContent=memory.type==='region'?'保存时的可见区域':'保存时的页面截图';
  view('preview-image').alt='保存时的网页内容';view('preview-image').referrerPolicy='no-referrer';view('large-preview').referrerPolicy='no-referrer';
}
function renderSource() {
  const source=sourceFor(memory);
  view('memory-site').textContent=source.name;view('memory-site').title=source.host;
  setSourceLogo(view('source-logo'),source.icon);
  if (!requestedIcon && source.icon === fallbackIcon && source.host && globalThis.MemoryCoverFetch) {
    requestedIcon = true;
    MemoryCoverFetch.resolveIcon(memory.url).then(sourceIcon => {
      if (sourceIcon) return send({type:'UPDATE_MEMORY',id:memoryId,sourceIcon});
    }).catch(()=>{});
  }
}
function setSourceLogo(logo, icon) {
  if (logo.dataset.source === icon) return;
  logo.dataset.source = icon;
  logo.hidden = false;
  logo.src = icon;
}
function render() {
  document.title=(memory.title||'记忆详情')+' · 记忆夹';
  view('memory-title').textContent=memory.title||'未命名网页';
  view('memory-kind').textContent=memory.type==='region'?'REGION MEMORY':'PAGE MEMORY';
  const mediaKind=MemoryDetail.mediaKind(memory);
  view('memory-media').innerHTML=MemoryDetail.mediaIcon(mediaKind);
  view('memory-media').append(node('span','',MemoryDetail.mediaLabel(mediaKind)));
  view('memory-media').setAttribute('aria-label',MemoryDetail.mediaLabel(mediaKind));
  const url=MemoryDetail.sourceUrl(memory.url);
  renderSource();
  view('memory-time').textContent='保存于 '+MemoryDetail.timestamp(memory.createdAt);
  if(!Number.isNaN(Date.parse(memory.createdAt)))view('memory-time').dateTime=memory.createdAt;
  view('open-source').hidden=!url;view('open-source').href=url||'#';view('copy-link').disabled=!url;
  renderPreview();
  const sections = normalizeAnalysisSections(memory.analysisSections);
  renderAnalysis(sections);
  if(!dirty)view('memory-note').value=memory.note||'';updateNoteState();
  renderCollections();renderSummary(sections);renderRelated();
  view('page-error').hidden=true;view('detail-layout').hidden=false;
}
for (const id of ['source-logo','web-preview-icon']) view(id).addEventListener('error', event => {
  const logo = event.currentTarget;
  if (logo.src !== fallbackIcon) logo.src = fallbackIcon;
});
view('preview-image').addEventListener('error',()=>{
  if(memory?.type!=='region')return;
  view('preview-enlarge').hidden=true;view('preview-empty').hidden=false;
});
view('memory-note').addEventListener('input',()=>{dirty=true;updateNoteState();status('note-status','尚未保存。');});
view('save-note').addEventListener('click',saveNote);
window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
view('preview-enlarge').addEventListener('click',()=>view('preview-dialog').showModal());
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
view('preview-legacy').addEventListener('click',()=>{
  const image=MemoryDetail.preview(memory||{});
  if(!image)return;
  view('large-preview').src=image;
  view('preview-dialog-kind').textContent='保存时的页面截图';
  view('preview-dialog').showModal();
});
view('close-preview').addEventListener('click',()=>view('preview-dialog').close());
view('preview-dialog').addEventListener('click',event=>{if(event.target===view('preview-dialog'))view('preview-dialog').close();});
view('collection-select').addEventListener('change',async event=>{
  const collectionId=event.target.value;if(!collectionId)return;
  event.target.disabled=true;
  try {const result=await send({type:'UPDATE_MEMORY',id:memory.id,toggleCollection:collectionId});if(!result?.ok)throw Error(result?.error||'更新失败');memory=result.memory;renderCollections();renderRelated();status('note-status','合集已更新。');}
  catch(error){status('note-status',error.message,true);}finally{event.target.disabled=false;}
});
async function readOriginalPage(item) {
  const url = MemoryDetail.sourceUrl(item.url);
  if (!url || item.type !== 'page') return '';
  const key = memoryPageKey(url);
  try {
    const tabs = await extensionCall(api.tabs.query.bind(api.tabs), {});
    const tab = tabs.find(tab => Number.isInteger(tab.id) && memoryPageKey(tab.url) === key);
    if (tab) {
      const result = await extensionCall(api.tabs.sendMessage.bind(api.tabs), tab.id, {type:'EXTRACT_PAGE'});
      const page = result?.page;
      if (result?.ok && memoryPageKey(page?.url) === key && page.content?.trim()) return page.content;
    }
  } catch {}
  try { return await globalThis.MemoryCoverFetch?.readArticle(url) || ''; } catch { return ''; }
}
async function organizeMemory() {
  const button=view('analyze-memory');
  if (!memory || button.disabled) return;
  const item = memory;
  button.disabled=true;
  status('ai-status',item.type === 'page' ? '正在读取原网页…' : '正在整理截图…');
  try {
    const pageText = await readOriginalPage(item);
    if (item.type === 'page' && !pageText && !item.content?.trim()) throw Error('未能读取原网页，且没有保存的正文。打开原网页后重试。');
    status('ai-status',pageText ? '正在提炼网页内容…' : '正在整理保存的内容…');
    const result=await send({type:'ANALYZE_MEMORY',id:item.id,pageText});
    if(!result?.ok)throw Error(result?.aiError||result?.error||'整理失败');
    const latest=await store.read();
    const updated=latest.memories.find(m=>m.id===memoryId);
    if(!updated)throw Error('记忆已被删除');
    data=latest;memory=updated;sourceFor=MemoryDetail.cachedSources(data.memories);render();
    status('ai-status', '整理完成。');
  } catch(error){status('ai-status',error.message,true);}
  finally{button.disabled=false;}
}
view('analyze-memory').addEventListener('click',organizeMemory);
for(const [id,format] of [['export-pdf','print'],['export-markdown','markdown']])view(id).addEventListener('click',async()=>{
  if(!await saveNote())return;
  location.href='export.html?id='+encodeURIComponent(memory.id)+'&format='+format;
});
view('copy-link').addEventListener('click',async()=>{
  const url=MemoryDetail.sourceUrl(memory.url);if(!url)return;
  try{await navigator.clipboard.writeText(url);status('share-status','来源链接已复制。');view('copy-fallback').hidden=true;}
  catch{view('copy-fallback').hidden=false;view('copy-fallback').value=url;view('copy-fallback').select();status('share-status','请选中下方链接手动复制。');}
});
view('delete-memory').addEventListener('click',async()=>{
  if(!confirm('确定删除这条记忆及其备注吗？'))return;
  try{const result=await send({type:'DELETE_MEMORY',id:memory.id});if(!result?.ok)throw Error(result?.error||'删除失败');dirty=false;location.href='library.html';}
  catch(error){status('share-status',error.message,true);}
});
store.read().then(result=>{
  data=result;memory=data.memories.find(m=>m.id===memoryId);
  if(!memory){view('page-error').textContent='这条记忆不存在或已被删除。请返回全部记忆。';return;}
  previewMode=data.previewSettings.embed?'embed':'card';
  sourceFor=MemoryDetail.cachedSources(data.memories);
  render();
  if (memory.type === 'page' && !memory.analysisDetail && !Array.isArray(memory.analysisSections) && !['ready','error'].includes(memory.aiStatus) &&
      data.aiSettings.enabled && data.aiSettings.endpoint && data.aiSettings.model) organizeMemory();
}).catch(()=>{view('page-error').textContent='暂时无法读取记忆，请刷新页面后重试。';});
let storageRevision=0;
api.storage.onChanged.addListener(async(changes,area)=>{
  if(area!=='local'||!memory)return;
  if(changes.previewSettings&&!changes.memories&&!changes.memoryAssets&&!changes.collections){
    previewMode=changes.previewSettings.newValue?.embed===false?'card':'embed';
    renderPreview();
    return;
  }
  if(!changes.memories&&!changes.memoryAssets&&!changes.collections&&!changes.aiSettings)return;
  const revision=++storageRevision;
  try{
    const latestData=await store.read();if(revision!==storageRevision)return;
    const latest=latestData.memories.find(item=>item.id===memoryId);
    if(!latest){view('detail-layout').hidden=true;view('page-error').hidden=false;view('page-error').textContent='这条记忆已被移除。请返回全部记忆。';return;}
    data=latestData;memory=latest;sourceFor=MemoryDetail.cachedSources(data.memories);render();
  }catch{status('note-status','本地数据刷新失败，请稍后刷新页面。',true);}
});
