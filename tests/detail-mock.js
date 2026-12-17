globalThis.detailMock={data:structuredClone(detailFixtureData),fail:false,copied:[],clipboardFails:false,printed:0,downloaded:[]};
const fixtureFetch = window.fetch.bind(window);
window.fetch = async (url, options) => String(url).startsWith('blob:')
  ? fixtureFetch(url, options) : new Response(null, { status: 404 });
if(new URLSearchParams(location.search).get('site')==='xhs'){detailMock.data.memories[0].url='https://www.xiaohongshu.com/explore/aaaaaaaaaaaaaaaaaaaaaaaa';detailMock.data.memories[0].site='xiaohongshu.com';}
const fixtureAnchorClick=HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click=function(){
  if(this.href.startsWith('blob:')){detailMock.downloaded.push({name:this.download,url:this.href});return;}
  return fixtureAnchorClick.call(this);
};
Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{
  if(detailMock.clipboardFails)throw Error('clipboard blocked');detailMock.copied.push(text);
}}});
const storageListeners=[];
detailMock.change=(changes,area)=>storageListeners.forEach(listener=>listener(changes,area));
globalThis.chrome={runtime:{sendMessage:(message,callback)=>{
  if(detailMock.fail){callback({ok:false,error:'测试存储失败'});return;}
  if(message.type==='SUGGEST_COLLECTIONS'){
    const ids=detailMock.data.memories.map(memory=>memory.id);
    const suggestions=[
      {name:'AI 测试建议',reason:'Mock AI 按内容归类',memoryIds:ids.slice(0,2)},
      {name:'网页灵感',reason:'来自同一来源的连续保存',memoryIds:ids.slice(1,3)}
    ].filter(item=>item.memoryIds.length>=2);
    callback({ok:true,suggestions});
    return;
  }
  if(message.type==='CREATE_COLLECTION_WITH_MEMORIES'){
    if(detailMock.data.collections.some(collection=>collectionNameKey(collection.name)===collectionNameKey(message.name))){
      callback({ok:false,error:'合集名称已存在'});return;
    }
    const ids=new Set(Array.isArray(message.memoryIds)?message.memoryIds:[]);
    const members=detailMock.data.memories.filter(memory=>ids.has(memory.id));
    if(!members.length){callback({ok:false,error:'请至少选择一条记忆'});return;}
    const collection={id:crypto.randomUUID(),name:message.name};
    detailMock.data.collections.push(collection);
    for(const memory of members)memory.collectionIds=[...new Set([...(memory.collectionIds||[]),collection.id])];
    callback({ok:true,collection,added:members.length});return;
  }
  if(message.type==='REORDER_COLLECTIONS'){
    const ids=Array.isArray(message.ids)?message.ids:[];
    const byId=new Map(detailMock.data.collections.map(collection=>[collection.id,collection]));
    if(ids.length!==byId.size||new Set(ids).size!==ids.length||ids.some(id=>!byId.has(id))){
      callback({ok:false,error:'合集顺序无效'});return;
    }
    detailMock.data.collections=ids.map(id=>byId.get(id));
    callback({ok:true});return;
  }
  if(message.type==='CREATE_COLLECTION'){
    if(detailMock.data.collections.some(collection=>collectionNameKey(collection.name)===collectionNameKey(message.name))){
      callback({ok:false,error:'合集名称已存在'});return;
    }
    const collection={id:crypto.randomUUID(),name:message.name};
    detailMock.data.collections.push(collection);
    callback({ok:true,collection});return;
  }
  if(message.type==='BATCH_MEMORIES'){
    const ids=new Set(Array.isArray(message.ids)?message.ids:[]);
    if(message.action==='delete')detailMock.data.memories=detailMock.data.memories.filter(m=>!ids.has(m.id));
    else if(message.action==='collect')detailMock.data.memories.forEach(m=>{if(ids.has(m.id)&&!(m.collectionIds||[]).includes(message.collectionId))m.collectionIds=[...(m.collectionIds||[]),message.collectionId];});
    else{callback({ok:false,error:'Unsupported batch action'});return;}
    callback({ok:true,changed:ids.size});return;
  }
  const memory=detailMock.data.memories.find(m=>m.id===message.id);
  if(!memory){callback({ok:false,error:'记忆不存在'});return;}
  if(message.type==='UPDATE_MEMORY'){
    if(Object.hasOwn(message,'note'))memory.note=message.note;
    if(Object.hasOwn(message,'previewImage')){memory.previewImage=message.previewImage;memory.previewOrigin=message.previewOrigin||'uploaded';}
    if(Object.hasOwn(message,'sourceIcon')){
      memory.sourceIcon=message.sourceIcon;
      detailMock.change?.({memories:{}},'local');
    }
    if(message.toggleCollection){const ids=memory.collectionIds||[];memory.collectionIds=ids.includes(message.toggleCollection)?ids.filter(id=>id!==message.toggleCollection):[...ids,message.toggleCollection];}
    callback({ok:true,memory:structuredClone(memory)});return;
  }
  callback({ok:false,error:'Unsupported fixture request'});
}},storage:{local:{get:(_keys,callback)=>callback(structuredClone(detailMock.data)),set:(value,callback)=>{detailMock.data={...detailMock.data,...structuredClone(value)};if(callback)callback();}},onChanged:{addListener:listener=>storageListeners.push(listener)}}};
window.print=()=>{detailMock.printed++;};
