const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
function content(errorText) {
  let listener, save;
  const context=vm.createContext({
    document:{addEventListener(){},querySelector(){return null;}},
    chrome:{runtime:{onMessage:{addListener:fn=>listener=fn},sendMessage:()=>{throw Error(errorText);}}},
    MemoryXhs:{install:options=>save=options.save},
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../extension/content.js'),'utf8'),context);
  return {listener,save};
}
test('内容脚本返回实际代码版本，供弹窗核对',()=>{
  const c=content();let response;
  c.listener({type:'GET_PAGE_STATUS'},null,r=>response=r);
  const version=JSON.parse(fs.readFileSync(path.join(__dirname,'../extension/manifest.json'),'utf8')).version;
  assert.equal(response.ok,true);assert.equal(response.version,version);
});
test('收藏保存遇到扩展失效时转换为刷新指引',async()=>{
  for(const text of ['Extension context invalidated.','Could not establish connection. Receiving end does not exist.']) {
    await assert.rejects(content(text).save({}),error=>error.message.includes('刷新当前网页')&&!error.message.includes(text));
  }
});

test('取消同步偏好读取并随设置变化应用到当前网页',()=>{
  let options,onChange;
  const context=vm.createContext({document:{addEventListener(){}},chrome:{runtime:{onMessage:{addListener(){}}},storage:{local:{get:(_k,cb)=>cb({favoriteSettings:{syncUncollect:true}})},onChanged:{addListener:fn=>onChange=fn}}},MemoryXhs:{install:value=>options=value}});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../extension/content.js'),'utf8'),context);
  assert.equal(options.shouldSyncUncollect(),true);
  onChange({favoriteSettings:{newValue:{syncUncollect:false}}},'local');assert.equal(options.shouldSyncUncollect(),false);
});

test('网页接收自定义快捷键更新，并忽略原组合键和输入区域',async()=>{
  const listeners=[];
  const requested=[];
  let onChange;
  const context=vm.createContext({
    document:{addEventListener(type,fn){if(type==='keydown')listeners.push(fn);}},
    chrome:{
      runtime:{onMessage:{addListener(){}},sendMessage(message,callback){requested.push(message);callback({ok:true});}},
      storage:{local:{get(_keys,callback){callback({});}},onChanged:{addListener(fn){onChange=fn;}}}
    }
  });
  for(const file of ['memory-shortcuts.js','content.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../extension',file),'utf8'),context);
  }
  const press=(options,path=[])=>{
    const event={...options,composedPath:()=>path,preventDefault(){this.defaultPrevented=true;},stopPropagation(){}};
    for(const listener of listeners)listener(event);
    return Boolean(event.defaultPrevented);
  };
  onChange({memoryShortcuts:{newValue:{'remember-page':'Ctrl+Shift+7'}}},'local');
  assert.equal(press({code:'KeyM',altKey:true,shiftKey:true}),false);
  const changed={code:'Digit7',key:'&',ctrlKey:true,shiftKey:true};
  assert.equal(press(changed,[{isContentEditable:true}]),false);
  assert.equal(press(changed),true);
  assert.equal(press({...changed,repeat:true}),true);
  assert.equal(requested.length,1);
  assert.equal(requested[0].type,'RUN_MEMORY_SHORTCUT');
  assert.equal(requested[0].action,'remember-page');
});
