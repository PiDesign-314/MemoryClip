const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ext = path.join(__dirname, '../extension');
function worker({ tabUrl = 'https://www.xiaohongshu.com/explore/aaaaaaaaaaaaaaaaaaaaaaaa', tabError = false } = {}) {
  let data = { memories: [], aiSettings: { enabled: false } }, onMessage;
  const runtime = { getURL:p=>'chrome-extension://fixture/'+p,onMessage: { addListener: fn => onMessage = fn } };
  const context = vm.createContext({ console, URL, setTimeout, clearTimeout, btoa, AbortController, crypto: require('node:crypto').webcrypto,
    chrome: { runtime,
      tabs: { get: (id, callback) => setTimeout(() => {
        if (tabError) runtime.lastError = { message: 'No tab with id: ' + id };
        callback(tabError ? undefined : { id, url: tabUrl });
        delete runtime.lastError;
      }, 2) },
      storage: { local: {
        get: (_keys, callback) => setTimeout(() => callback(structuredClone(data)), 2),
        set: (values, callback) => setTimeout(() => { data = { ...data, ...structuredClone(values) }; callback(); }, 2)
      } } }, fetch: () => { throw Error('network forbidden in tests'); } });
  context.importScripts = (...files) => files.forEach(file => vm.runInContext(fs.readFileSync(path.join(ext,file),'utf8'), context));
  context.importScripts('background.js');
  return { run: code => vm.runInContext(code, context), get rawData() { return data; }, get data() { return {...data,memories:data.memories.map(item=>({...data.memoryAssets?.[item.id],...item}))}; },
    message: (...args) => onMessage(...args),
    command: action => new Promise(resolve => onMessage({type:'RUN_MEMORY_SHORTCUT',action},
      {tab:{id:1},frameId:0,url:'https://example.com/page'},resolve)),
    request: (message, sender) => new Promise(resolve => onMessage(message, sender, resolve)) };
}
test('同一笔记不同入口和访问参数去重，保留原始可访问链接', async () => {
  const w=worker();
  await w.run(`Promise.all([
    saveMemory({type:'page',url:'https://www.xiaohongshu.com/explore/682ec3060000000022026724?xsec_token=first',title:'第一篇'}),
    saveMemory({type:'page',url:'https://www.xiaohongshu.com/discovery/item/682ec3060000000022026724?xsec_token=second',title:'重复入口'})])`);
  assert.equal(w.data.memories.length,1);
  assert.match(w.data.memories[0].url,/xsec_token=first/);
});
test('并行保存两篇帖子均持久化', async () => {
  const w=worker(); await w.run(`Promise.all(['aaaaaaaaaaaaaaaaaaaaaaaa','bbbbbbbbbbbbbbbbbbbbbbbb'].map(id=>saveMemory({type:'page',url:'https://www.xiaohongshu.com/explore/'+id,title:id})))`);
  assert.equal(w.data.memories.length,2);
});
test('拒绝其他域名发来的收藏保存消息', async () => {
  const w=worker();
  const response=await w.request({type:'SAVE_XHS_FAVORITE',memory:{url:'https://www.xiaohongshu.com/explore/aaaaaaaaaaaaaaaaaaaaaaaa'}},
    {tab:{id:1},url:'https://example.com/'});
  assert.equal(response.ok,false);assert.equal(w.data.memories.length,0);
});
test('从首页 SPA 打开笔记时，sender.url 仍是首页也能保存', async () => {
  const url='https://www.xiaohongshu.com/explore/aaaaaaaaaaaaaaaaaaaaaaaa?xsec_token=keep';
  const w=worker({tabUrl:url});
  const result=await w.request({type:'SAVE_XHS_FAVORITE',memory:{url,title:'首页打开的笔记'}},
    {tab:{id:1,url:'https://www.xiaohongshu.com/explore'},url:'https://www.xiaohongshu.com/explore'});
  assert.equal(result.ok,true);assert.equal(w.data.memories.length,1);
  assert.equal(w.data.memories[0].url,url);
});
test('从搜索页或另一笔记切换，不以旧 sender.url 的笔记 ID 拒绝保存', async () => {
  for(const oldUrl of ['https://www.xiaohongshu.com/search_result_ai?keyword=AI',
    'https://www.xiaohongshu.com/explore/bbbbbbbbbbbbbbbbbbbbbbbb']) {
    const url='https://www.xiaohongshu.com/explore/aaaaaaaaaaaaaaaaaaaaaaaa';
    const w=worker({tabUrl:url});
    const result=await w.request({type:'SAVE_XHS_FAVORITE',memory:{url,title:'当前笔记'}},{tab:{id:1},url:oldUrl});
    assert.equal(result.ok,true);assert.equal(w.data.memories.length,1);
  }
});
test('当前标签已经切到另一篇笔记时拒绝串存', async () => {
  const w=worker({tabUrl:'https://www.xiaohongshu.com/explore/bbbbbbbbbbbbbbbbbbbbbbbb'});
  const url='https://www.xiaohongshu.com/explore/aaaaaaaaaaaaaaaaaaaaaaaa';
  const result=await w.request({type:'SAVE_XHS_FAVORITE',memory:{url,title:'过期笔记'}},{tab:{id:1},url});
  assert.equal(result.ok,false);assert.equal(w.data.memories.length,0);
});
test('标签关闭、离开网站、退回列表均不放行来源校验', async () => {
  for(const options of [{tabError:true},{tabUrl:'https://example.com/'},{tabUrl:'https://www.xiaohongshu.com/explore'}]) {
    const w=worker(options),url='https://www.xiaohongshu.com/explore/aaaaaaaaaaaaaaaaaaaaaaaa';
    const result=await w.request({type:'SAVE_XHS_FAVORITE',memory:{url,title:'旧笔记'}},{tab:{id:1},url});
    assert.equal(result.ok,false);assert.equal(w.data.memories.length,0);
  }
});
test('云端结果与新收藏同时写入时不丢记忆', async () => {
  const w=worker();
  await w.run(`store.write({aiSettings:{enabled:true}})`);
  w.run(`analyzeViaCloud = async () => ({summary:'AI摘要',tags:[],collectionNames:[]})`);
  await w.run(`Promise.all(['aaaaaaaaaaaaaaaaaaaaaaaa','bbbbbbbbbbbbbbbbbbbbbbbb','cccccccccccccccccccccccc'].map(id=>saveMemory({type:'page',url:'https://www.xiaohongshu.com/explore/'+id,title:id})))`);
  assert.equal(w.data.memories.length,3);
  assert.ok(w.data.memories.every(memory=>memory.aiStatus==='ready'));
});
test('本地保存立即响应，不等待云端整理', async () => {
  for (const type of ['SAVE_XHS_FAVORITE','SAVE_MEMORY']) {
  const w=worker();
  await w.run(`store.write({aiSettings:{enabled:true}})`);
  w.run(`analyzeViaCloud = () => new Promise(() => {})`);
  const url='https://www.xiaohongshu.com/explore/aaaaaaaaaaaaaaaaaaaaaaaa';
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('local response blocked by AI')),300);
    w.message({type,memory:{url,title:'保存成功'}},{tab:{id:1},url},result=>{clearTimeout(timer);assert.equal(result.ok,true);assert.equal(result.aiPending,true);resolve();});
  });
  assert.equal(w.data.memories[0].source,type==='SAVE_XHS_FAVORITE'?'xiaohongshu-favorite':'manual');
  }
});
test('弹窗手动保存成功与重复保存会提示对应网页，通知失败时仍返回保存结果', async () => {
  const w = worker();
  w.run(`globalThis.notices = [];
    chrome.tabs.sendMessage = (id, message, cb) => {
      if (id === 2) { chrome.runtime.lastError = {message:'tab closed'}; cb(); delete chrome.runtime.lastError; return; }
      notices.push({tabId:id, ...message}); cb({ok:true});
    };
  `);
  const popup = {url:'chrome-extension://fixture/popup.html'};
  const request = {type:'SAVE_MEMORY',tabId:1,memory:{type:'page',url:'https://example.com/one',title:'网页'}};
  const saved = await w.request(request,popup);
  const duplicate = await w.request(request,popup);
  assert.equal(saved.ok,true);
  assert.equal(duplicate.duplicate,true);
  const notices = JSON.parse(w.run('JSON.stringify(notices)'));
  assert.deepEqual(notices.map(({tabId,kind,silent})=>[tabId,kind,silent]),[[1,'success',true],[1,'duplicate',true]]);
  assert.equal(notices[0].type,'SHOW_SAVE_FEEDBACK');
  assert.equal(notices[0].id,saved.memory.id);
  assert.equal((await w.request({...request,tabId:2,memory:{...request.memory,url:'https://example.com/two'}},popup)).ok,true);
  assert.equal(w.data.memories.length,2);
});
test('快捷键设置检查重复键并支持恢复默认', async () => {
  const w = worker();
  const sender = {url:'chrome-extension://fixture/settings.html#shortcuts'};
  const change = {type:'SET_MEMORY_SHORTCUT',action:'remember-page'};
  const result = await w.request({...change,key:'Ctrl+Shift+7'},sender);
  assert.equal(result.ok,true);
  assert.equal(w.data.memoryShortcuts['remember-page'],'Ctrl+Shift+7');
  assert.equal((await w.request({...change,key:'Alt+Shift+C'},sender)).ok,false);
  assert.equal((await w.request({...change,key:null},sender)).ok,true);
  assert.equal(w.data.memoryShortcuts['remember-page'],'Alt+Shift+M');
});
test('并行保存积累三条同主题记忆后才自动创建合集', async () => {
  const w = worker();
  await w.run(`store.write({collections:[],aiSettings:{enabled:true,model:'m',apiKey:'k',endpoint:'https://api.example.com/chat/completions'}})`);
  w.run(`fetch=async (_url, options) => {
    const request = JSON.parse(options.body).messages[1].content;
    const name = request.includes('现有合集：AI 应用') ? {collections:['ＡＩ应用']}
      : {newCollection:request.includes('/two') ? 'ＡＩ应用' : 'AI 应用'};
    return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify(name)}}]})};
  }`);
  await w.run(`Promise.all(['one','two'].map(part => saveMemory({type:'page',url:'https://example.com/'+part,title:'AI 应用'})))`);
  assert.equal(w.data.collections.length, 0);
  assert.equal(w.data.memories.length, 2);
  assert.ok(w.data.memories.every(memory => memory.collectionIds.length === 0));
  await w.run(`saveMemory({type:'page',url:'https://example.com/three',title:'AI 应用'})`);
  assert.equal(w.data.collections.length, 1);
  await w.run(`saveMemory({type:'page',url:'https://example.com/four',title:'AI 应用'})`);
  assert.ok(w.data.memories.every(memory => memory.aiStatus === 'ready' &&
    memory.collectionIds[0] === w.data.collections[0].id));
});
test('重新打开首页只恢复中断的 AI 整理，手动合集和旧记忆仍保留', async () => {
  const w = worker();
  await w.run(`store.write({
    aiSettings:{enabled:true}, collections:[{id:'manual',name:'我的合集'}],
    memories:[{id:'pending',aiStatus:'pending',collectionIds:['manual']},{id:'legacy',aiStatus:'local'}]
  })`);
  w.run(`analyzeViaCloud = async () => ({summary:'归类后',tags:[],points:[],collectionNames:[],newCollection:'户外活动'})`);
  const sender = {url:'chrome-extension://fixture/library.html'};
  await Promise.all([
    w.request({type:'RESUME_PENDING_ANALYSIS'}, sender),
    w.request({type:'CREATE_COLLECTION',name:'手动新增'}, sender)
  ]);
  assert.equal(w.data.collections.length, 2);
  assert.deepEqual(w.data.memories[0].collectionIds, ['manual']);
  assert.equal(w.data.memories[1].aiStatus, 'local');
  assert.equal((await w.request({type:'CREATE_COLLECTION',name:'手动 新增'}, sender)).ok, false);
});

test('合集颜色可保存和还原，未分类的颜色单独保存', async () => {
  const w = worker(), sender = {url:'chrome-extension://fixture/library.html'};
  await w.run(`store.write({collections:[{id:'c',name:'参考'}]})`);
  const change = {type:'SET_COLLECTION_COLOR',id:'c',color:'#F47D8C'};
  assert.equal((await w.request(change,{url:'https://example.com'})).ok,false);
  assert.equal((await w.request(change,sender)).ok,true);
  assert.equal(w.data.collections[0].color,'#f47d8c');
  assert.equal((await w.request({...change,id:'unfiled',color:'#779ff4'},sender)).ok,true);
  assert.equal(w.data.unfiledColor,'#779ff4');
  assert.equal((await w.request({...change,color:'black'},sender)).ok,false);
  assert.equal((await w.request({...change,color:''},sender)).ok,true);
  assert.equal(w.data.collections[0].color,undefined);
});

test('重命名保留颜色和合集引用，删除只解除目标合集关系', async () => {
  const w = worker(), sender = {url:'chrome-extension://fixture/library.html'};
  await w.run(`store.write({
    collections:[{id:'design',name:'设计',color:'#779ff4'},{id:'research',name:'调研'}],
    memories:[{id:'a',title:'文章 A',collectionIds:['design','research']},
      {id:'b',title:'文章 B',collectionIds:['design']},{id:'c',title:'文章 C',collectionIds:['research']}]
  })`);
  const rename = {type:'RENAME_COLLECTION',id:'design',name:'视觉设计'};
  assert.equal((await w.request(rename,{url:'https://example.com'})).ok,false);
  assert.equal((await w.request({...rename,name:'调 研'},sender)).ok,false);
  assert.equal((await w.request(rename,sender)).ok,true);
  assert.equal(w.data.collections[0].name,'视觉设计');
  assert.equal(w.data.collections[0].color,'#779ff4');
  assert.deepEqual(w.data.memories[0].collectionIds,['design','research']);
  const remove = {type:'DELETE_COLLECTION',id:'design'};
  assert.equal((await w.request({...remove,id:'unfiled'},sender)).ok,false);
  assert.equal((await w.request(remove,sender)).ok,true);
  assert.equal((await w.request(remove,sender)).ok,true);
  assert.deepEqual(w.data.collections.map(item=>item.id),['research']);
  assert.deepEqual(w.data.memories.map(item=>[item.title,item.collectionIds]),[
    ['文章 A',['research']],['文章 B',[]],['文章 C',['research']]
  ]);
});
test('备注更新与新记忆并发时保留两者，保留段落',async()=>{
  const w=worker();await w.run(String.raw`saveMemory({type:'page',url:'https://example.com/one',title:'第一条',content:'第一段\n\n第二段'})`);
  await w.run(String.raw`(async()=>Promise.all([updateMemory({id:(await store.read()).memories[0].id,note:'备注一\n备注二'}),saveMemory({type:'page',url:'https://example.com/two',title:'第二条'})]))()`);
  assert.equal(w.data.memories.length,2);const first=w.data.memories.find(m=>m.title==='第一条');
  assert.equal(first.note,'备注一\n备注二');assert.equal(first.content,'第一段\n\n第二段');
});
test('合集切换和删除只更新目标记忆',async()=>{
  const w=worker();await w.run(`store.write({collections:[{id:'c',name:'参考'}]})`);
  await w.run(`saveMemory({type:'page',url:'https://example.com/one',title:'一'})`);
  const id=w.data.memories[0].id;
  const changed=await w.request({type:'UPDATE_MEMORY',id,toggleCollection:'c'},{});assert.equal(changed.memory.collectionIds[0],'c');
  const invalid=await w.request({type:'UPDATE_MEMORY',id,toggleCollection:'missing'},{});assert.equal(invalid.ok,false);
  const deleted=await w.request({type:'DELETE_MEMORY',id},{});assert.equal(deleted.ok,true);assert.equal(w.data.memories.length,0);
});
test('批量整理把选中的记忆加入合集，保留原有合集',async()=>{
  const w=worker();await w.run(`store.write({collections:[{id:'c',name:'参考'}]})`);
  for(const [url,title] of [['https://example.com/a','A'],['https://example.com/b','B'],['https://example.com/c','C']])await w.run(`saveMemory({type:'page',url:'${url}',title:'${title}'})`);
  const ids=title=>w.data.memories.find(m=>m.title===title).id;
  const result=await w.request({type:'BATCH_MEMORIES',action:'collect',ids:[ids('A'),ids('B')],collectionId:'c'},{});
  assert.equal(result.ok,true);assert.equal(result.changed,2);
  assert.deepEqual(w.data.memories.filter(m=>m.collectionIds?.includes('c')).map(m=>m.title).sort(),['A','B']);
  const again=await w.request({type:'BATCH_MEMORIES',action:'collect',ids:[ids('A')],collectionId:'c'},{});
  assert.equal(again.ok,true);assert.equal(again.changed,0);
  const missing=await w.request({type:'BATCH_MEMORIES',action:'collect',ids:[ids('A')],collectionId:'missing'},{});
  assert.equal(missing.ok,false);
});
test('批量删除只移除选中的记忆，空选择被拒绝',async()=>{
  const w=worker();
  await w.run(`saveMemory({type:'page',url:'https://example.com/a',title:'A'})`);
  await w.run(`saveMemory({type:'page',url:'https://example.com/b',title:'B'})`);
  const drop=w.data.memories.find(m=>m.title==='A').id,keep=w.data.memories.find(m=>m.title==='B').id;
  const result=await w.request({type:'BATCH_MEMORIES',action:'delete',ids:[drop]},{});
  assert.equal(result.ok,true);assert.equal(result.changed,1);assert.deepEqual(w.data.memories.map(m=>m.id),[keep]);
  const empty=await w.request({type:'BATCH_MEMORIES',action:'delete',ids:[]},{});assert.equal(empty.ok,false);
  const unknown=await w.request({type:'BATCH_MEMORIES',action:'archive',ids:[keep]},{});assert.equal(unknown.ok,false);
});
test('页面预览只取原文封面，不再截当前视口',async()=>{
  const w=worker();
  w.run(`chrome.tabs.query=(_query,cb)=>cb([{id:1,url:'https://www.xiaohongshu.com/explore/aaaaaaaaaaaaaaaaaaaaaaaa',windowId:2}]);chrome.tabs.captureVisibleTab=()=>{throw Error('page preview must not capture the viewport')}`);
  const page=`{type:'page',url:'https://www.xiaohongshu.com/explore/aaaaaaaaaaaaaaaaaaaaaaaa'}`;
  const first=await w.run(`preparePreview(${page},1)`);
  assert.equal(first.previewImage,null);assert.equal(first.previewOrigin,'cover');
  assert.equal((await w.run(`preparePreview(${page},2)`)).previewImage,null);
  const region=await w.run(`preparePreview({type:'region',url:'https://example.org/',image:'data:image/jpeg;base64,AAAA'},1)`);
  assert.equal(region.image,'data:image/jpeg;base64,AAAA');
});
test('快照保存空间不足时仍保留正文',async()=>{
  const w=worker();w.run(`const originalWrite=store.write.bind(store);store.write=values=>values.memories?.some(m=>m.previewImage)?Promise.reject(Error('quota')):originalWrite(values)`);
  const result=await w.run(`saveMemory({type:'page',url:'https://example.com/',content:'重要正文',previewImage:'data:image/jpeg;base64,AAAA'})`);
  assert.equal(result.ok,true);assert.equal(w.data.memories[0].content,'重要正文');assert.equal(w.data.memories[0].previewImage,null);
});

test('AI 连接测试支持本地地址并拒绝非本地 HTTP',async()=>{
  const w=worker();
  const sender = {url: 'chrome-extension://fixture/settings.html'};
  w.run(`fetch=async(url,options)=>{
    if(url!=='http://localhost:11434/v1/chat/completions'||options.redirect!=='manual')throw Error('unexpected request');
    return {ok:true,status:200,json:async()=>({choices:[{message:{content:'OK'}}]})};
  }`);
  const local=await w.request({type:'TEST_AI_CONNECTION',settings:{endpoint:'http://localhost:11434/v1/',model:'llama3',apiKey:''}},sender);
  assert.equal(local.ok,true);
  w.run(`fetch=async()=>({ok:false,status:401})`);
  const remote=await w.request({type:'TEST_AI_CONNECTION',settings:{endpoint:'https://api.deepseek.com/chat/completions',model:'x',apiKey:'k'}},sender);
  assert.equal(remote.ok,false);
  assert.match(remote.error,/401.*API Key/);
  const blocked=await w.request({type:'TEST_AI_CONNECTION',settings:{endpoint:'http://example.com/v1',model:'x',apiKey:''}},sender);
  assert.equal(blocked.ok,false);
});

test('后台对话仅接受记忆库的请求，并使用已保存的服务配置', async () => {
  const w = worker();
  const endpoint = 'https://ai.example.com/v1/';
  await w.run(`store.write({aiSettings:{endpoint:'${endpoint}',model:'fixture',apiKey:'saved-key'}})`);
  w.run(`fetch=async(url,options)=>{
    const data=JSON.parse(options.body);
    if(url!=='https://ai.example.com/v1/chat/completions'||options.headers.Authorization!=='Bearer saved-key'||data.model!=='fixture') throw Error('wrong settings');
    return {ok:true,status:200,json:async()=>({choices:[{message:{content:'基于记忆的回复'}}]})};
  }`);
  const message = {type:'ASK_MEMORY_AI',requestId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    service:'default',endpoint,model:'fixture',question:'总结',history:[],context:{sources:[]}};
  const sender = {url:'chrome-extension://fixture/library.html'};
  assert.equal((await w.request(message,{url:'https://web.example.com'})).ok,false);
  assert.match((await w.request({...message,endpoint:'https://wrong.example.com/v1'},sender)).error,/设置已变化/);
  const result = await w.request(message,sender);
  assert.equal(result.ok,true,result.error);
  assert.equal(result.text,'基于记忆的回复');
});

test('视频页面优先使用视频区域截图作为预览',async()=>{
  const w=worker(),url='https://www.bilibili.com/video/BV1xx411c7mD';
  w.run(`chrome.tabs.query=(_q,cb)=>cb([{id:1,url:'${url}',windowId:2}]);chrome.tabs.captureVisibleTab=(_w,_o,cb)=>cb('data:image/jpeg;base64,AAAA');chrome.tabs.sendMessage=(_id,message,cb)=>cb({ok:message.type==='COMPRESS_VIDEO_PREVIEW',image:'data:image/jpeg;base64,VIDEO'})`);
  const prepared=await w.run(`preparePreview({type:'page',url:'${url}',mediaKind:'video',videoRect:{x:0,y:0,width:300,height:500}},1)`);
  assert.equal(prepared.previewImage,'data:image/jpeg;base64,VIDEO');
});

test('记忆媒体类型随保存写入',async()=>{
  const w=worker();
  await w.run(`saveMemory({type:'page',url:'https://example.org/video',mediaKind:'video'})`);
  await w.run(`saveMemory({type:'region',url:'https://example.org/clip',image:'data:image/jpeg;base64,AAAA'})`);
  assert.equal(w.data.memories.find(m=>m.url.endsWith('/video')).mediaKind,'video');
  assert.equal(w.data.memories.find(m=>m.url.endsWith('/clip')).mediaKind,'image');
});

test('清除错误的封面时保留记录',async()=>{
  const w=worker();
  await w.run("saveMemory({type:'page',url:'https://example.org/x',previewImage:'data:image/jpeg;base64,AAAA',previewOrigin:'cover'})");
  const id=(await w.run('store.read()')).memories[0].id;
  const result=await w.request({type:'UPDATE_MEMORY',id,clearPreview:true},{});
  assert.equal(result.ok,true);
  assert.equal(w.data.memories[0].previewImage,null);
  assert.equal(w.data.memories[0].previewOrigin,'source-image');
});

test('网页提示只能打开扩展内的记忆页',async()=>{
  const w=worker();
  w.run(`globalThis.__opened=[];chrome.tabs.create=(options,callback)=>{globalThis.__opened.push(options);callback({id:9})}`);
  const ok=await w.request({type:'OPEN_MEMORY',id:'11111111-2222-3333-4444-555555555555'},{});
  assert.equal(ok.ok,true);
  assert.match(w.run('globalThis.__opened[0].url'),/^chrome-extension:\/\/fixture\/detail\.html\?id=11111111-2222-3333-4444-555555555555$/);
  const fallback=await w.request({type:'OPEN_MEMORY',id:'../../settings.html'},{});
  assert.equal(fallback.ok,true);
  assert.match(w.run('globalThis.__opened[1].url'),/library\.html$/);
});

test('再次保存同一页面时用原文封面替换旧截图',async()=>{
  const w=worker();
  await w.run(`saveMemory({type:'page',url:'https://example.org/post',previewImage:'data:image/jpeg;base64,OLD',previewOrigin:'capture'})`);
  const again=await w.run(`saveMemory({type:'page',url:'https://example.org/post',previewImage:'data:image/jpeg;base64,NEW',previewOrigin:'cover'})`);
  assert.equal(again.duplicate,true);
  assert.equal(again.memory.previewImage,'data:image/jpeg;base64,NEW');
  assert.equal(again.memory.previewOrigin,'cover');
  assert.equal(w.data.memories.length,1);
});

test('补全旧记忆的图标会写入本地素材并保留记忆正文和预览', async () => {
  const w = worker();
  await w.run(`saveMemory({type:'page',url:'https://github.com/example/project',content:'原正文',previewImage:'data:image/jpeg;base64,AAAA',previewOrigin:'capture'})`);
  const original = w.data.memories[0];
  const library = {url:'chrome-extension://fixture/library.html'};
  const update = {type:'UPDATE_MEMORY',id:original.id,sourceIcon:'data:image/png;base64,ICON'};
  assert.equal((await w.request(update,{url:original.url})).ok,false);
  assert.equal((await w.request({...update,sourceIcon:'https://github.com/favicon.ico'},library)).ok,false);
  assert.equal((await w.request(update,library)).ok,true);
  assert.equal(w.rawData.memoryAssets[original.id].sourceIcon,update.sourceIcon);
  assert.deepEqual(w.data.memories[0],{...original,sourceIcon:update.sourceIcon});
});

test('重复保存可补充截图，保留原始时间、正文、备注和合集',async()=>{
  const w=worker();await w.run(`saveMemory({type:'page',url:'https://example.com/note',content:'原正文'})`);
  const original=w.data.memories[0];
  await w.run(`updateMemory({id:'${original.id}',note:'我的备注'})`);
  const result=await w.run(`saveMemory({type:'page',url:'https://example.com/note',content:'新正文',previewImage:'data:image/jpeg;base64,AAAA',sourceIcon:'https://example.com/favicon.ico',refreshPreview:true})`);
  assert.equal(result.previewUpdated,true);assert.equal(w.data.memories.length,1);
  const memory=w.data.memories[0];assert.equal(memory.createdAt,original.createdAt);assert.equal(memory.content,'原正文');assert.equal(memory.note,'我的备注');assert.equal(memory.sourceIcon,'https://example.com/favicon.ico');
  await w.run(`updateMemory({id:'${original.id}',previewImage:'data:image/jpeg;base64,BBBB'})`);
  const auto=await w.run(`saveMemory({type:'page',url:'https://example.com/note',previewImage:'data:image/jpeg;base64,CCCC'})`);
  assert.equal(auto.memory.previewOrigin,'uploaded');assert.equal(auto.memory.previewImage,'data:image/jpeg;base64,BBBB');
});

test('补图空间不足或格式无效时不破坏已有截图和备注',async()=>{
  const w=worker();await w.run(`saveMemory({type:'page',url:'https://example.com/',previewImage:'data:image/jpeg;base64,AAAA'})`);
  const id=w.data.memories[0].id;
  const invalid=await w.request({type:'UPDATE_MEMORY',id,previewImage:'data:image/svg+xml;base64,AAAA'},{});
  assert.equal(invalid.ok,false);assert.equal(w.data.memories[0].previewImage,'data:image/jpeg;base64,AAAA');
  w.run(`store.write=()=>Promise.reject(Error('quota'))`);
  const failed=await w.run(`saveMemory({type:'page',url:'https://example.com/',previewImage:'data:image/jpeg;base64,BBBB',refreshPreview:true})`);
  assert.equal(failed.duplicate,true);assert.ok(failed.previewError);assert.equal(w.data.memories[0].previewImage,'data:image/jpeg;base64,AAAA');
  const upload=await w.request({type:'UPDATE_MEMORY',id,previewImage:'data:image/jpeg;base64,CCCC'},{});
  assert.equal(upload.ok,false);assert.equal(w.data.memories[0].previewImage,'data:image/jpeg;base64,AAAA');
});

test('取消收藏同步默认关闭，开启后只移除对应笔记网页记忆',async()=>{
  const w=worker(),url='https://www.xiaohongshu.com/explore/aaaaaaaaaaaaaaaaaaaaaaaa',sender={tab:{id:1},url};
  await w.run(`saveMemory({type:'page',url:'${url}',title:'目标',content:'正文'})`);
  let result=await w.request({type:'REMOVE_XHS_FAVORITE',memory:{url}},sender);
  assert.equal(result.skipped,true);assert.equal(w.data.memories.length,1);
  await w.run(`store.write({favoriteSettings:{syncUncollect:true}})`);
  await w.run(`saveMemory({type:'region',url:'${url}',image:'data:image/jpeg;base64,AAAA'})`);
  await w.run(`saveMemory({type:'page',url:'https://example.com/other',title:'其他记忆'})`);
  result=await w.request({type:'REMOVE_XHS_FAVORITE',memory:{url:url.replace('/explore/','/discovery/item/')}},sender);
  assert.equal(result.removed,1);assert.equal(w.data.memories.length,2);assert.ok(w.data.memories.some(m=>m.type==='region'));
  assert.equal((await w.request({type:'REMOVE_XHS_FAVORITE',memory:{url}},sender)).removed,0);
});

test('拒绝取消动作的错误发送方、笔记 ID 与子 frame',async()=>{
  const url='https://www.xiaohongshu.com/explore/aaaaaaaaaaaaaaaaaaaaaaaa';
  for(const sender of [{tab:{id:1},url:'https://evil.example/'},{tab:{id:1},url,frameId:1}]){
    const w=worker();await w.run(`store.write({favoriteSettings:{syncUncollect:true}});saveMemory({type:'page',url:'${url}'})`);
    assert.equal((await w.request({type:'REMOVE_XHS_FAVORITE',memory:{url}},sender)).ok,false);assert.equal(w.data.memories.length,1);
  }
  const w=worker({tabUrl:'https://www.xiaohongshu.com/explore/bbbbbbbbbbbbbbbbbbbbbbbb'});
  assert.equal((await w.request({type:'REMOVE_XHS_FAVORITE',memory:{url}},{tab:{id:1},url})).ok,false);
});

test('收藏截图尚未完成时取消操作仍按顺序移除，AI 不阻塞取消',async()=>{
  const w=worker(),url='https://www.xiaohongshu.com/explore/aaaaaaaaaaaaaaaaaaaaaaaa',sender={tab:{id:1},url};
  await w.run(`store.write({favoriteSettings:{syncUncollect:true},aiSettings:{enabled:true}})`);
  w.run(`analyzeViaCloud=()=>new Promise(()=>{});chrome.tabs.query=(_q,cb)=>cb([{id:1,url:'${url}',windowId:2}]);chrome.tabs.captureVisibleTab=(_w,_o,cb)=>setTimeout(()=>cb('data:image/jpeg;base64,AAAA'),30)`);
  const [saved,removed]=await Promise.all([w.request({type:'SAVE_XHS_FAVORITE',memory:{url}},sender),w.request({type:'REMOVE_XHS_FAVORITE',memory:{url}},sender)]);
  assert.equal(saved.ok,true);assert.equal(removed.removed,1);assert.equal(w.data.memories.length,0);
  const recollected=await w.request({type:'SAVE_XHS_FAVORITE',memory:{url}},sender);assert.equal(recollected.ok,true);assert.equal(w.data.memories.length,1);
});

test('取消写入失败保留记忆，关闭开关后不移除',async()=>{
  const w=worker(),url='https://www.xiaohongshu.com/explore/aaaaaaaaaaaaaaaaaaaaaaaa',sender={tab:{id:1},url};
  await w.run(`store.write({favoriteSettings:{syncUncollect:true}});saveMemory({type:'page',url:'${url}'})`);
  w.run(`const previousWrite=store.write;store.write=()=>Promise.reject(Error('quota'))`);
  assert.equal((await w.request({type:'REMOVE_XHS_FAVORITE',memory:{url}},sender)).ok,false);assert.equal(w.data.memories.length,1);
  await w.run(`store.write=previousWrite;store.write({favoriteSettings:{syncUncollect:false}})`);
  assert.equal((await w.request({type:'REMOVE_XHS_FAVORITE',memory:{url}},sender)).skipped,true);assert.equal(w.data.memories.length,1);
});

test('原文封面经内容脚本压缩，查看时不保留远程地址',async()=>{
  const w=worker(),url='https://www.xiaohongshu.com/explore/aaaaaaaaaaaaaaaaaaaaaaaa';
  w.run(`chrome.tabs.query=(_q,cb)=>cb([{id:1,url:'${url}',windowId:2}]);chrome.tabs.sendMessage=(_id,message,cb)=>cb({ok:message.type==='COMPRESS_PREVIEW',image:'data:image/jpeg;base64,BBBB'})`);
  w.run(`fetch=async()=>({ok:true,headers:{get:n=>n==='content-type'?'image/png':null},body:null,arrayBuffer:async()=>new Uint8Array([137,80,78,71]).buffer})`);
  const prepared=await w.run(`preparePreview({type:'page',url:'${url}',previewUrl:'https://www.xiaohongshu.com/cover.jpg'},1)`);
  assert.equal(prepared.previewImage,'data:image/jpeg;base64,BBBB');
  assert.equal(prepared.previewOrigin,'cover');
  assert.equal(prepared.previewUrl,null);
  assert.equal(prepared.previewImage.includes('http'),false);
});

test('配额不足时保留正文且不使用远程图片回补',async()=>{
  const w=worker();w.run(`const writeWithoutImage=store.write;store.write=values=>values.memories?.some(m=>m.previewImage)?Promise.reject(Error('quota')):writeWithoutImage(values)`);
  const result=await w.run(`saveMemory({type:'page',url:'https://example.org/note',previewImage:'data:image/jpeg;base64,AAAA',previewUrl:'https://example.org/cover.jpg'})`);
  assert.equal(result.memory.previewImage,null);assert.equal(result.memory.previewUrl,null);
  await w.run(`saveMemory({type:'page',url:'https://example.org/old'})`);
  const updated=await w.run(`saveMemory({type:'page',url:'https://example.org/old',refreshPreview:true,previewImage:'data:image/jpeg;base64,AAAA',previewUrl:'https://example.org/old-cover.jpg'})`);
  assert.equal(updated.previewUpdated,undefined);assert.equal(updated.memory.previewUrl,null);assert.equal(updated.memory.previewImage,null);
});

test('文字与图片分开落盘，读取兼容旧记录且删除时清理图片',async()=>{
 const w=worker();await w.run(`saveMemory({type:'page',url:'https://example.org/local',previewImage:'data:image/jpeg;base64,AAAA'})`);
 assert.equal(w.rawData.storageVersion,2);assert.equal(w.rawData.memories[0].previewImage,undefined);assert.equal(Object.values(w.rawData.memoryAssets)[0].previewImage,'data:image/jpeg;base64,AAAA');assert.equal(w.data.memories[0].previewImage,'data:image/jpeg;base64,AAAA');
 await w.request({type:'DELETE_MEMORY',id:w.data.memories[0].id},{});assert.equal(Object.keys(w.rawData.memoryAssets).length,0);
});

test('整库导出限定设置页且不携带 API Key',async()=>{
 const w=worker();await w.run(`store.write({aiSettings:{apiKey:'private-key',enabled:false}});saveMemory({type:'page',url:'https://example.org/local'})`);
 const denied=await w.request({type:'EXPORT_MEMORIES'},{url:'https://example.org/'});assert.equal(denied.ok,false);
 const result=await w.request({type:'EXPORT_MEMORIES'},{url:'chrome-extension://fixture/settings.html'});assert.equal(result.ok,true);assert.equal(result.backup.memories.length,1);assert.ok(!JSON.stringify(result.backup).includes('private-key'));
});

test('迁移导入与新增记忆并行时都保留，重复导入与失败都不覆盖备注',async()=>{
 const w=worker();await w.run(`store.write({aiSettings:{enabled:false,apiKey:'keep-key'}})`);
 const backup={format:'memory-space-backup',version:1,collections:[],memories:[{id:'m',type:'page',url:'https://example.org/import',title:'导入',note:'备注',createdAt:'2026-11-28T00:00:00Z'}]};const sender={url:'chrome-extension://fixture/settings.html'};
 const [imported]=await Promise.all([w.request({type:'IMPORT_MEMORIES',backup},sender),w.run(`saveMemory({type:'page',url:'https://example.org/new',title:'新增'})`)]);
 assert.equal(imported.added,1);assert.equal(w.data.memories.length,2);assert.equal(w.data.aiSettings.apiKey,'keep-key');
 const again=await w.request({type:'IMPORT_MEMORIES',backup},sender);assert.equal(again.duplicates,1);assert.equal(w.data.memories.length,2);
 w.run(`const beforeImportWrite=store.write;store.write=()=>Promise.reject(Error('quota'))`);
 const failed=await w.request({type:'IMPORT_MEMORIES',backup:{...backup,memories:[{...backup.memories[0],url:'https://example.org/other'}]}},sender);assert.equal(failed.ok,false);assert.equal(w.data.memories.length,2);assert.equal(w.data.memories.find(m=>m.title==='导入').note,'备注');
});


test('截图快捷键压缩截图并写入截图记忆合集', async () => {
  const w = worker();
  w.run(`chrome.tabs.query=(_q,cb)=>cb([{id:1,url:'https://example.com/page',windowId:2,title:'示例页面'}]);
    chrome.tabs.captureVisibleTab=(_w,_o,cb)=>cb('data:image/png;base64,SHOT');
    chrome.tabs.sendMessage=(_id,message,cb)=>{ if(message.type==='COMPRESS_CAPTURE') cb({ok:true,image:'data:image/jpeg;base64,COMPRESSED'}); else cb({ok:true}); };
    chrome.action={setBadgeText:(_o,cb)=>{if(cb)cb();}};`);
  await w.command('capture-memory');
  assert.equal(w.data.memories.length, 1);
  const memory = w.data.memories[0];
  assert.equal(memory.type, 'region');
  assert.equal(memory.image, 'data:image/jpeg;base64,COMPRESSED');
  assert.equal(memory.title, '示例页面');
  assert.equal(memory.url, 'https://example.com/page');
  const collection = w.data.collections.find(item => item.name === '截图记忆');
  assert.ok(collection, '截图记忆 collection should be created');
  assert.deepEqual(memory.collectionIds, [collection.id]);
});

test('记住此页快捷键提取正文并保存', async () => {
  const w = worker();
  w.run(`chrome.tabs.query=(_q,cb)=>cb([{id:1,url:'https://example.com/page',windowId:2,title:'示例页面'}]);
    chrome.tabs.sendMessage=(_id,message,cb)=>{ if(message.type==='EXTRACT_PAGE') cb({ok:true,page:{type:'page',url:'https://example.com/page',title:'示例页面',content:'页面正文'}}); else cb({ok:true}); };
    chrome.action={setBadgeText:(_o,cb)=>{if(cb)cb();}};`);
  await w.command('remember-page');
  assert.equal(w.data.memories.length, 1);
  assert.equal(w.data.memories[0].type, 'page');
  assert.equal(w.data.memories[0].content, '页面正文');
  const collection = w.data.collections.find(item => item.name === '网页速记');
  assert.ok(collection, '网页速记 collection should be created');
  assert.deepEqual([...w.data.memories[0].collectionIds], [collection.id]);
});

test('AI 返回标题、要点、标签和已有合集', async () => {
  const w = worker();
  w.run(`fetch=async (_url, options)=>{ body=options.body; return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({title:'AI 标题',summary:'摘要',points:['要点一','要点二','要点三'],tags:['设计','参考'],collections:['设计参考']})}}]})}; };`);
  const result = await w.run(`analyzeViaCloud({type:'page',title:'原标题',url:'https://example.com/a',content:'正文'},{model:'m',apiKey:'k',endpoint:'https://api.example.com/v1/chat/completions'},[{id:'c1',name:'设计参考'}])`);
  const body = await w.run('body');
  assert.equal(result.title, 'AI 标题');
  assert.equal(result.summary, '摘要');
  assert.deepEqual([...result.points], ['要点一', '要点二', '要点三']);
  assert.deepEqual([...result.tags], ['设计', '参考']);
  assert.deepEqual([...result.collectionNames], ['设计参考']);
  assert.equal(body.includes('"image_url"'), false, 'page analysis must not send an image');
});

test('截图分析发送图片并允许字段缺失', async () => {
  const w = worker();
  w.run(`fetch=async (_url, options)=>{ body=options.body; return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({summary:'截图摘要'})}}]})}; };`);
  const result = await w.run(`analyzeViaCloud({type:'region',image:'data:image/jpeg;base64,AAAA',title:'截图',url:'https://example.com/a',content:''},{model:'m',apiKey:'k',endpoint:'https://api.example.com/v1/chat/completions'},[])`);
  const body = await w.run('body');
  assert.equal(result.title, '');
  assert.equal(result.points.length, 0);
  assert.equal(result.summary, '截图摘要');
  assert.ok(body.includes('"image_url"'), 'region analysis should send the image');
});

test('详情整理使用重新读取的正文，保存 AI 介绍并保留原始快照', async () => {
  const w = worker();
  await w.run(`store.write({
    memories:[{id:'m',type:'page',url:'https://example.com/page',content:'保存时的正文',aiStatus:'ready'}],
    aiSettings:{enabled:true,model:'m',apiKey:'k',endpoint:'https://api.example.com/v1/chat/completions'}
  })`);
  w.run(`globalThis.readTexts=[];
    fetch=async (_url, options)=>{
      readTexts.push(JSON.parse(options.body).messages[1].content);
      return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({detail:'整理介绍第一段。\\n\\n第二段。'})}}]})};
    }`);
  const message = {type:'ANALYZE_MEMORY',id:'m',pageText:'刚读取的网页正文'};
  const fresh = await w.request(message,{url:'chrome-extension://fixture/detail.html?id=m'});
  assert.equal(fresh.ok,true);
  assert.match(w.run('readTexts[0]'),/刚读取的网页正文/);
  assert.equal(w.data.memories[0].content,'保存时的正文');
  assert.equal(w.data.memories[0].analysisDetail,'整理介绍第一段。\n\n第二段。');
  assert.equal(w.data.memories[0].analysisSource,'live');
  await w.request(message,{url:'https://example.com/page'});
  assert.match(w.run('readTexts[1]'),/保存时的正文/);
  assert.doesNotMatch(w.run('readTexts[1]'),/刚读取的网页正文/);
  assert.equal(w.data.memories[0].analysisSource,'saved');
});

test('按章节整理视频，保留已有字幕，过滤编造及倒序时间并支持备份', async () => {
  const w = worker();
  const records=['video','page'].map((kind,i)=>({
    id:'m'+i,type:'page',mediaKind:kind,url:'https://example.org/'+i,title:'夜景摄影',
    content:'视频章节与字幕摘录\n00:00 选机位\n03:07 调曝光\n04:12 设快门'
  }));
  const sections=['00:00','03:07','06:25','00:00','04:12'].map((time,i)=>({
    title:'主题'+i,time,points:[{label:'要点',text:'拍摄建议'+i}]
  }));
  const payload={summary:'夜景摄影入门',sections:[...sections,{title:'空章节',points:[]}]};
  await w.run('store.write('+JSON.stringify({memories:records,collections:[{id:'a',name:'旅行'}],unfiledIndex:1,
    aiSettings:{enabled:true,model:'m',apiKey:'k',endpoint:'https://api.example.com/v1/chat/completions'}})+')');
  w.run('fetch=async(_url,options)=>{globalThis.input=JSON.parse(options.body).messages[1].content;return {ok:true,json:async()=>({choices:[{message:{content:'+JSON.stringify(JSON.stringify(payload))+'}}]})}}');
  for (const item of records) {
    const result=await w.request({type:'ANALYZE_MEMORY',id:item.id,pageText:'没有字幕的页面'},
      {url:'chrome-extension://fixture/detail.html?id='+item.id});
    assert.equal(result.ok,true);
    if(item.mediaKind==='video')assert.match(w.run('input'),/03:07 调曝光/);
  }
  const backup=await w.run('store.read().then(data=>MemoryBackup.create(data))');
  assert.equal(backup.unfiledIndex,1);
  const [video,page]=backup.memories;
  assert.deepEqual(Array.from(video.analysisSections,x=>x.time),['00:00','03:07',undefined,undefined,'04:12']);
  assert.equal(video.analysisSections[0].points[0].label,'要点');
  assert.equal(page.analysisSections.some(x=>x.time),false);
  assert.equal(video.analysisSource,'saved');
});

test('AI 没有返回摘要也没有要点时抛错，原记忆保留', async () => {
  const w = worker();
  w.run(`store.write({memories:[{id:'m1',type:'page',title:'旧标题',url:'https://example.com/a',summary:'旧摘要',collectionIds:[],tags:[],aiStatus:'local'}],aiSettings:{enabled:true,model:'m',apiKey:'k',endpoint:'https://api.example.com/v1/chat/completions'},collections:[{id:'c1',name:'设计参考'}]})`);
  w.run(`fetch=async()=>({ok:true,json:async()=>({choices:[{message:{content:'{}'}}]})})`);
  const result = await w.run(`enrichMemory('m1')`);
  assert.equal(result.aiStatus, 'error');
  assert.equal(w.data.memories[0].title, '旧标题');
  assert.equal(w.data.memories[0].summary, '旧摘要');
});

test('AI 成功时更新标题、要点和合集', async () => {
  const w = worker();
  w.run(`store.write({memories:[{id:'m2',type:'page',title:'旧标题',url:'https://example.com/b',collectionIds:[],tags:[],aiStatus:'local'}],aiSettings:{enabled:true,model:'m',apiKey:'k',endpoint:'https://api.example.com/v1/chat/completions'},collections:[{id:'c2',name:'设计参考'}]})`);
  w.run(`analyzeViaCloud=async()=>({title:'新标题',summary:'新摘要',points:['一','二','三'],tags:['标签'],collectionNames:['设计参考']})`);
  const result = await w.run(`enrichMemory('m2')`);
  assert.equal(result.aiStatus, 'ready');
  const memory = w.data.memories.find(item => item.id === 'm2');
  assert.equal(memory.title, '新标题');
  assert.deepEqual(memory.points, ['一', '二', '三']);
  assert.deepEqual(memory.collectionIds, ['c2']);
  assert.equal(memory.aiStatus, 'ready');
});

test('AI 失败时快捷键保存仍保留本地截图并提示降级', async () => {
  const w = worker();
  w.run(`store.write({aiSettings:{enabled:true,model:'m',apiKey:'k',endpoint:'https://api.example.com/v1/chat/completions'}})`);
  w.run(`analyzeViaCloud=async()=>{throw Error('视觉模型不可用')}`);
  w.run(`globalThis.kinds=[]; chrome.tabs.query=(_q,cb)=>cb([{id:1,url:'https://example.com/page',windowId:2,title:'示例页面'}]);
    chrome.tabs.captureVisibleTab=(_w,_o,cb)=>cb('data:image/png;base64,SHOT');
    chrome.tabs.sendMessage=(_id,message,cb)=>{ if(message.type==='COMPRESS_CAPTURE') cb({ok:true,image:'data:image/jpeg;base64,COMPRESSED'}); else if(message.type==='SHOW_SAVE_FEEDBACK'){ kinds.push(message.kind); cb({ok:true}); } else cb({ok:true}); };
    chrome.action={setBadgeText:(_o,cb)=>{if(cb)cb();}};`);
  await w.command('capture-memory');
  assert.equal(w.data.memories.length, 1);
  assert.equal(w.data.memories[0].image, 'data:image/jpeg;base64,COMPRESSED');
  assert.equal(await w.run('kinds.includes("local")'), true);
});


test('AI 只返回标题时仍接受，摘要/要点留空并保留本地摘要', async () => {
  const w = worker();
  w.run(`store.write({memories:[{id:'m3',type:'page',title:'旧标题',url:'https://example.com/c',summary:'本地摘要',collectionIds:[],tags:[],aiStatus:'local'}],aiSettings:{enabled:true,model:'m',apiKey:'k',endpoint:'https://api.example.com/v1/chat/completions'},collections:[]})`);
  w.run(`analyzeViaCloud=async()=>({title:'仅标题',summary:'',points:[],tags:[],collectionNames:[]})`);
  const result = await w.run(`enrichMemory('m3')`);
  assert.equal(result.aiStatus, 'ready');
  const memory = w.data.memories.find(item => item.id === 'm3');
  assert.equal(memory.title, '仅标题');
  assert.equal(memory.summary, '本地摘要');
  assert.equal(memory.points.length, 0);
});


test('create a collection with suggested memories in one write', async () => {
  const w = worker();
  await w.run(`store.write({memories:[{id:'a',title:'A',collectionIds:[]},{id:'b',title:'B',collectionIds:[]}],collections:[]})`);
  const result = await w.request({type:'CREATE_COLLECTION_WITH_MEMORIES',name:'新主题',memoryIds:['a','b']},
    {url:'chrome-extension://fixture/library.html'});
  assert.equal(result.ok,true);
  assert.equal(result.added,2);
  assert.equal(w.data.memories.filter(memory=>memory.collectionIds.includes(result.collection.id)).length,2);
});

test('collection reorder requires a complete unique permutation', async () => {
  const w = worker();
  await w.run(`store.write({collections:[{id:'a',name:'A'},{id:'b',name:'B'},{id:'c',name:'C'}]})`);
  const good = await w.request({type:'REORDER_COLLECTIONS',ids:['c','a','b'],unfiledIndex:2},
    {url:'chrome-extension://fixture/library.html'});
  assert.equal(good.ok,true);
  assert.deepEqual(w.rawData.collections.map(item=>item.id),['c','a','b']);
  assert.equal((await w.run('store.read()')).unfiledIndex,2);
  const invalid = await w.request({type:'REORDER_COLLECTIONS',ids:['a','b','c'],unfiledIndex:4},
    {url:'chrome-extension://fixture/library.html'});
  assert.equal(invalid.ok,false);
  assert.equal(w.rawData.unfiledIndex,2);
  const bad = await w.request({type:'REORDER_COLLECTIONS',ids:['a','a','b']},
    {url:'chrome-extension://fixture/library.html'});
  assert.equal(bad.ok,false);
  assert.deepEqual(w.rawData.collections.map(item=>item.id),['c','a','b']);
});

test('AI home questions are validated, cached and limited to the library page', async () => {
  const w = worker();
  await w.run(`store.write({memories:[
    {id:'a',title:'动效组件文档',summary:'代码变形组件',tags:['动效'],collectionIds:['design'],createdAt:'2026-12-10T10:00:00Z'},
    {id:'b',title:'小票打印机组件',summary:'小票样式',tags:['动效'],collectionIds:['design'],createdAt:'2026-12-09T10:00:00Z'},
    {id:'c',title:'长沙骑行',summary:'湘江路线',tags:['旅行'],collectionIds:[],createdAt:'2026-11-20T10:00:00Z'}
  ],collections:[{id:'design',name:'VibeCoding设计'}],aiSettings:{enabled:true,endpoint:'https://api.example.com/v1/chat/completions',model:'m',apiKey:'k'}})`);
  w.run('globalThis.aiCalls=0');
  w.run('aiCompletion=(...args)=>{globalThis.aiCalls++; return Promise.resolve(JSON.stringify({cards:[' +
    '{kind:"recent",title:"刚夹的动效组件，最值得记住什么？",question:"帮我理一理刚收藏的动效组件文档。",reason:"今天保存",memoryIds:["a"]},' +
    '{kind:"digest",title:"设计合集的两条动效，有什么共同点？",question:"把设计合集的两条动效记忆串起来。",reason:"跨 2 条",memoryIds:["a","b","missing"]},' +
    '{kind:"guess",title:"你还在找哪类动效？",question:"根据这些收藏猜猜我还想知道什么。",reason:"从收藏推断",memoryIds:["b"]},' +
    '{kind:"resurface",title:"再看一眼长沙路线？",question:"重新看长沙骑行。",reason:"较早保存",memoryIds:["c"]}' +
    ']}))}');
  const denied = await w.request({type:'SUGGEST_MEMORY_QUESTIONS'}, {url:'https://example.com/'});
  assert.equal(denied.ok,false);
  const first = await w.request({type:'SUGGEST_MEMORY_QUESTIONS'}, {url:'chrome-extension://fixture/library.html'});
  assert.equal(first.ok,true);
  assert.equal(first.cards.length,4);
  assert.deepEqual(Array.from(first.cards[1].memoryIds),['a','b']);
  assert.equal(w.run('globalThis.aiCalls'),1);
  assert.ok(w.rawData.homeSuggestions?.cards?.length===4);
  const cached = await w.request({type:'SUGGEST_MEMORY_QUESTIONS'}, {url:'chrome-extension://fixture/library.html'});
  assert.equal(cached.ok,true);
  assert.equal(cached.cached,true);
  assert.equal(w.run('globalThis.aiCalls'),1);
  const forced = await w.request({type:'SUGGEST_MEMORY_QUESTIONS',force:true}, {url:'chrome-extension://fixture/library.html'});
  assert.equal(forced.ok,true);
  assert.equal(w.run('globalThis.aiCalls'),2);
});

test('AI collection suggestions keep only valid unique memory ids', async () => {
  const w = worker();
  await w.run(`store.write({memories:[{id:'a',title:'A',summary:'x',tags:[],collectionIds:[]},{id:'b',title:'B',summary:'y',tags:[],collectionIds:[]},{id:'c',title:'C',summary:'z',tags:[],collectionIds:[]}],collections:[{id:'d',name:'现有'}],aiSettings:{enabled:true,endpoint:'https://api.example.com/v1/chat/completions',model:'m',apiKey:'k'}})`);
  w.run(`aiCompletion=async()=>JSON.stringify({suggestions:[{name:'新组',reason:'同主题',memoryIds:['a','b','missing','a']},{name:'现有',reason:'重复名称',memoryIds:['a','c']},{name:'第三',reason:'只有一条',memoryIds:['c']}]})`);
  const result = await w.request({type:'SUGGEST_COLLECTIONS'},{url:'chrome-extension://fixture/library.html'});
  assert.equal(result.ok,true);
  assert.equal(result.suggestions.length,1);
  assert.equal(result.suggestions[0].memoryIds.join(','),'a,b');
});
