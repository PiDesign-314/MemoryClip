const settingsMock={fail:false,aiTestFail:false,previews:[],writes:[],data:{
  memories:[{id:'existing-memory',type:'page',title:'应保留的记忆',url:'https://example.com/note',createdAt:'2026-11-28T00:00:00Z',note:'本地备注',content:'正文',collectionIds:[]}],collections:[],
  aiSettings:{enabled:false,endpoint:'https://example.com/v1/chat/completions',model:'example-model',apiKey:'test-only-placeholder'},
  soundSettings:{enabled:false,sound:'bottle',volume:.25}}};
let soundChange;
function failSetting(callback){chrome.runtime.lastError={message:'test storage failure'};callback();delete chrome.runtime.lastError;}
globalThis.chrome={runtime:{getURL:file=>new URL('../extension/'+file,location.href).href,sendMessage:(message,callback)=>{
if(message.type==='FOLDER_STATUS'){callback({ok:true,connected:false});return;}
if(message.type==='SET_MEMORY_SHORTCUT'){
  const action=MemoryShortcuts.actions.find(item=>item.id===message.action);
  const bindings=MemoryShortcuts.read(settingsMock.data.memoryShortcuts);
  bindings[action.id]=message.key??action.defaultKey;
  store.write({memoryShortcuts:bindings}).then(()=>callback({ok:true,bindings}),error=>callback({ok:false,error:error.message}));
  return;
}
(async()=>{try{if(settingsMock.fail)throw Error('test storage failure');const data=await store.read();if(message.type==='EXPORT_MEMORIES'){callback({ok:true,backup:MemoryBackup.create(data)});return;}if(message.type==='IMPORT_MEMORIES'){const result=MemoryBackup.merge(data,message.backup,memoryPageKey,()=>crypto.randomUUID());await store.write({memories:result.memories,collections:result.collections});callback({ok:true,added:result.added,duplicates:result.duplicates});return;}if(message.type==='UPDATE_MEMORY'){const target=settingsMock.data.memories.find(item=>item.id===message.id);if(!target)throw Error('missing memory');if(message.previewImage){target.previewImage=message.previewImage;target.previewOrigin=message.previewOrigin||'uploaded';}callback({ok:true,memory:target});return;}if(message.type==='TEST_AI_CONNECTION'){if(settingsMock.aiTestFail)throw Error('HTTP 401 unauthorized');callback({ok:true,model:message.settings.model});return;}throw Error('Unsupported mock message');}catch(error){callback({ok:false,error:error.message});}})();
}},storage:{
  local:{get:(_keys,callback)=>callback(structuredClone(settingsMock.data)),set:(value,callback)=>{
    if(settingsMock.fail){failSetting(callback);return;}
    settingsMock.writes.push(structuredClone(value));settingsMock.data={...settingsMock.data,...structuredClone(value)};
    callback();if(value.soundSettings)soundChange?.({soundSettings:{newValue:value.soundSettings}},'local');
  }},onChanged:{addListener:callback=>soundChange=callback}}};

settingsMock.downloads=[];const originalSettingsClick=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.href.startsWith('blob:')){settingsMock.downloads.push({url:this.href,name:this.download});return;}originalSettingsClick.call(this);};

/* Layout previews: ?model=<provider id> fills a configured provider and
   ?open=1 opens its editor, so the page can be screenshotted without running
   the regression case list. */
const previewParams=new URLSearchParams(location.search);
if(previewParams.get('model'))settingsMock.data.aiSettings={provider:previewParams.get('model'),enabled:true,endpoint:'https://api.deepseek.com/chat/completions',model:'deepseek-flash',apiKey:'test-only-placeholder'};
if(previewParams.get('open'))addEventListener('load',()=>setTimeout(()=>document.getElementById('model-add')?.click(),60));
if(previewParams.get('scroll'))addEventListener('load',()=>setTimeout(()=>scrollTo(0,Number(previewParams.get('scroll'))),80));
