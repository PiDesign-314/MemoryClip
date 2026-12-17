const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ctx=vm.createContext({URL,Intl,Date});vm.runInContext(fs.readFileSync(path.join(__dirname,'../extension/detail-model.js'),'utf8'),ctx);
const m=ctx.MemoryDetail;

test('预览仅使用本地图片，拒绝远程与危险地址',()=>{
  assert.equal(m.preview({previewImage:'data:image/jpeg;base64,AAAA',previewUrl:'https://example.org/cover.jpg'}),'data:image/jpeg;base64,AAAA');
  assert.equal(m.preview({previewUrl:'https://example.org/cover.jpg'}),'');
  assert.equal(m.preview({previewUrl:'javascript:alert(1)'}),'');assert.equal(m.preview({previewUrl:'https://u:p@example.org/image'}),'');
});

test('来源显示站名和已缓存本地图标，拒绝远程图标',()=>{
  assert.equal(m.sourceIdentity('https://www.xiaohongshu.com/explore/123').name,'小红书');assert.equal(m.sourceIdentity('https://www.xiaohongshu.com/explore/123').icon,'icons/sites/xiaohongshu.png');assert.equal(m.sourceIdentity('https://xiaohongshu.com.evil.test/a').icon,'icons/sites/website.svg');assert.equal(m.sourceIdentity('https://example.com/','data:image/png;base64,AAAA').icon,'data:image/png;base64,AAAA');
  assert.equal(m.sourceIdentity('https://xiaohongshu.com.evil.test/a').name,'xiaohongshu.com.evil.test');
  assert.equal(m.sourceIdentity('https://example.com/a','javascript:alert(1)').icon,'icons/sites/website.svg');
  assert.equal(m.sourceIdentity('https://example.com/a','https://user:pass@example.com/icon').icon,'icons/sites/website.svg');
  assert.equal(m.sourceIdentity('https://example.com/a','https://cdn.example.com/icon.png').icon,'icons/sites/website.svg');
});
test('旧记忆缺少图片、标签及合集时仍可导出',()=>{
  const text=m.markdown({title:'旧记忆',url:'https://example.com/',content:'保存的正文',createdAt:'bad date'});
  assert.ok(text.includes('保存的正文'));assert.ok(text.includes('未知时间'));assert.equal(m.image(undefined),'');
});
test('导出只包含当前记忆，个人备注默认不分享',()=>{
  const memory={title:'示例',url:'https://example.com/note',summary:'摘要',content:'正文',note:'私人计划'};
  assert.ok(!m.markdown(memory).includes('私人计划'));
  assert.ok(m.markdown(memory,[],{includeNote:true}).includes('私人计划'));
});
test('危险链接和 SVG 预览不会被作为可执行内容呈现',()=>{
  assert.equal(m.sourceUrl('javascript:alert(1)'), '');assert.equal(m.sourceUrl('file:///secret'), '');
  assert.equal(m.image('data:image/svg+xml;base64,AAAA'), '');assert.equal(m.image('https://tracker.example/pixel'), '');
  const text=m.markdown({title:'<script>alert(1)</script>',content:'[click](javascript:evil)',url:'javascript:evil'});
  assert.ok(!text.includes('<script>'));assert.ok(!text.includes('[click](javascript:evil)'));
});
test('相关记忆排除自身及不相关项，共同标签优先',()=>{
  const current={id:'a',title:'AI设计参考',tags:['设计'],collectionIds:['c']};
  const candidates=[current,{id:'b',title:'排版',tags:['设计'],createdAt:'2026-11-28'},
    {id:'c',title:'日程',collectionIds:['c'],createdAt:'2026-11-28'},
    {id:'d',title:'糖醋排骨',summary:'锅铲调料'}];
  const result=m.related(current,candidates,[{id:'c',name:'项目资料'}]);
  assert.equal(result.length,2);assert.equal(result[0].memory.id,'b');assert.ok(result[1].reason.includes('项目资料'));
});
test('缺少文本的记忆不会凭 undefined 被推荐',()=>{
  assert.equal(m.related({id:'a'},[{id:'b'}]).length,0);
});
test('相关记忆完整返回，并复用同站已缓存图标',()=>{
  const current={id:'a',url:'https://pro.reactbits.dev/component',collectionIds:['related']};
  const icon='data:image/png;base64,AAAA';
  const candidates=Array.from({length:10},(_,i)=>({id:String(i),url:'https://reactbits.dev/'+i,collectionIds:['related'],sourceIcon:i===0?icon:null}));
  assert.equal(m.related(current,[current,...candidates]).length,10);
  assert.equal(m.cachedSources(candidates)(current).icon,icon);
  assert.equal(m.cachedSources(candidates)({url:'https://example.com'}).icon,'icons/sites/website.svg');
});
test('Markdown 文件名安全并保留正文换行',()=>{
  assert.equal(m.filename('../CON:*?'),'.._CON___.md');assert.equal(m.filename('CON'),'_CON.md');
  assert.equal(m.filename('..'),'记忆.md');
  assert.ok(m.markdown({content:'第一段\n\n第二段'}).includes('第一段\n\n第二段'));
});
test('媒体类型按链接内容判断，旧记录不再一律是网页',()=>{
  const page=(url,extra={})=>({type:'page',url,...extra});
  assert.equal(m.mediaKind(page('https://www.bilibili.com/video/BV1xx411c7mD')),'video');
  assert.equal(m.mediaKind(page('https://youtu.be/abc')),'video');
  assert.equal(m.mediaKind(page('https://www.douyin.com/video/123')),'video');
  assert.equal(m.mediaKind(page('https://www.xiaohongshu.com/explore/66f')),'image');
  assert.equal(m.mediaKind(page('https://www.xiaohongshu.com/user/profile/me')),'page');
  assert.equal(m.mediaKind(page('https://www.bilibili.com/')),'page');
  assert.equal(m.mediaKind(page('https://example.org/post')),'page');
  assert.equal(m.mediaKind(page('https://www.bilibili.com/video/BV1',{mediaKind:'video'})),'video');
  assert.equal(m.mediaKind({type:'region',url:'https://www.bilibili.com/video/BV1'}),'image');
  assert.equal(m.mediaLabel(m.mediaKind(page('https://www.bilibili.com/video/BV1'))),'视频');
});
