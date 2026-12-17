const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
function player(settings={}, {blocked=false,broken=false,noAudio=false}={}) {
  const played=[],levels=[],fetched=[];let change;
  class AudioContext {
    state=blocked?'suspended':'running';destination={};
    resume(){return Promise.resolve();}
    decodeAudioData(){return broken?Promise.reject(Error('decode failed')):Promise.resolve({duration:.3});}
    createGain(){const node={gain:{value:0},connect(){}};levels.push(node.gain);return node;}
    createBufferSource(){return {connect(){},start(){played.push(this.buffer);},stop(){}};}
  }
  const ctx=vm.createContext({AudioContext:noAudio?undefined:AudioContext,
    fetch:async url=>{fetched.push(url);return {ok:true,arrayBuffer:async()=>new ArrayBuffer(8)};},
    chrome:{runtime:{getURL:file=>'chrome-extension://test/'+file},storage:{
      local:{get:(_keys,callback)=>callback({soundSettings:settings})},
      onChanged:{addListener:fn=>change=fn}}}});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../extension/sound.js'),'utf8'),ctx);
  const p=ctx.MemorySound.createPlayer();
  return {p,played,levels,fetched,normalize:ctx.MemorySound.normalize,
    change:value=>change({soundSettings:{newValue:value}},'local')};
}
test('音效配置缺失和损坏时采用有效默认值',()=>{
  const t=player();assert.equal(t.normalize(null).sound,'shutter');assert.equal(t.normalize({sound:'__proto__',volume:NaN}).volume,.6);
  assert.equal(t.normalize({volume:5}).volume,1);assert.equal(t.normalize({volume:-1}).volume,0);
});
test('所选开瓶资源及音量用于实际播放',async()=>{
  const t=player({enabled:true,sound:'bottle',volume:.25});assert.equal(await t.p.play(),true);
  assert.equal(t.played.length,1);assert.equal(t.levels[0].value,.25);assert.ok(t.fetched.every(u=>u.endsWith('bottle.mp3')));
});
test('关闭音效及零音量均不播放',async()=>{
  for(const config of [{enabled:false},{volume:0}]){const t=player(config);assert.equal(await t.p.play(),false);assert.equal(t.played.length,0);}
});
test('设置变化同步到已打开页面',async()=>{
  const t=player();await t.p.play();t.change({enabled:true,sound:'bottle',volume:.8});await t.p.play();
  assert.equal(t.levels.at(-1).value,.8);assert.ok(t.fetched.some(u=>u.endsWith('bottle.mp3')));
  t.change({enabled:false});assert.equal(await t.p.play(),false);assert.equal(t.played.length,2);
});
test('明确点击试听可试听未启用的音效而不修改全局设置',async()=>{
  const t=player({enabled:false});assert.equal(await t.p.play({preview:{sound:'bottle',volume:.3}}),true);
  assert.equal(await t.p.play(),false);assert.equal(t.played.length,1);
});
test('播放被限制、浏览器不支持或解码失败不阻断保存流程',async()=>{
  for(const options of [{blocked:true},{noAudio:true},{broken:true}]){
    const t=player({},options);assert.equal(await t.p.play(),false);assert.equal(t.played.length,0);
  }
});
