const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const ctx=vm.createContext({URL,Date,TextEncoder,TextDecoder,Uint8Array,btoa,atob,crypto:require('node:crypto').webcrypto});
for(const file of ['shared.js','backup.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../extension',file),'utf8'),ctx);
const backup=ctx.MemoryBackup;
const fixture=()=>({memories:[{id:'m',type:'page',title:'我的记忆',url:'https://example.com/a',createdAt:'2026-11-28T00:00:00Z',content:'正文',note:'私密备注',collectionIds:['c'],previewImage:'data:image/jpeg;base64,AAAA',apiKey:'leaked-secret'}],collections:[{id:'c',name:'灵感'}],aiSettings:{apiKey:'real-key',enabled:true}});
test('备份迁移保留合集颜色，已有自定义颜色优先',()=>{
 const data=fixture();data.collections[0].color='#F47D8C';
 const incoming=backup.create(data);
 assert.equal(incoming.collections[0].color,'#f47d8c');
 assert.equal(backup.merge({memories:[],collections:[]},incoming,u=>u,()=>'new').collections[0].color,'#f47d8c');
 data.collections[0].color='#779ff4';
 assert.equal(backup.merge(data,incoming,u=>u,()=>'new').collections[0].color,'#779ff4');
});
test('整库序列化包含图片和备注，始终排除密钥、AI 设置及远程图像',async()=>{
 const data=fixture();data.memories[0].previewUrl='https://remote.example/image';const packed=await backup.pack(data);
 assert.ok(!packed.includes('secret')&&!packed.includes('real-key')&&!packed.includes('aiSettings')&&!packed.includes('remote.example'));
 const restored=await backup.unpack(packed);assert.equal(restored.memories[0].note,'私密备注');assert.equal(restored.memories[0].previewImage,'data:image/jpeg;base64,AAAA');
});
test('加密备份正确密码可恢复，错误密码和篡改密文无法导入',async()=>{
 const packed=await backup.pack(fixture(),'test-password');assert.ok(!packed.includes('私密备注'));
 assert.equal((await backup.unpack(packed,'test-password')).memories[0].content,'正文');await assert.rejects(backup.unpack(packed,'wrong-password'));
 const corrupt=JSON.parse(packed);corrupt.data='AAAA'+corrupt.data.slice(4);await assert.rejects(backup.unpack(JSON.stringify(corrupt),'test-password'));
 await assert.rejects(backup.pack(fixture(),'short'));
});
test('校验版本、来源和损坏图片，拒绝未验证备份',()=>{
 const data=backup.create(fixture());assert.throws(()=>backup.normalize({...data,version:99}));
 assert.throws(()=>backup.normalize({...data,memories:[{...data.memories[0],url:'javascript:alert(1)'}]}));
 assert.throws(()=>backup.normalize({...data,memories:[{...data.memories[0],previewImage:'data:image/svg+xml;base64,AAAA'}]}));
 assert.throws(()=>backup.normalize({...data,memories:[data.memories[0],data.memories[0]]}));
});
test('重复导入保留本机正文和备注，补齐本地图片并按名称合并合集',()=>{
 const local=fixture();local.memories[0].note='本机备注';local.memories[0].previewImage=null;local.collections[0].id='local';local.memories[0].collectionIds=['local'];
 const incoming=backup.create(fixture());let serial=0;const result=backup.merge(local,incoming,u=>u,()=>String(++serial));
 assert.equal(result.added,0);assert.equal(result.duplicates,1);assert.equal(result.memories[0].note,'本机备注');assert.equal(result.memories[0].previewImage,'data:image/jpeg;base64,AAAA');assert.equal(result.collections.length,1);
 assert.equal(local.memories[0].previewImage,null);assert.equal(result.memories[0].collectionIds[0],'local');
});
test('跨设备导入重建 ID 和合集关系，重复导入不复制记录',()=>{
 let id=0;const incoming=backup.create(fixture());const first=backup.merge({memories:[],collections:[]},incoming,u=>u,()=>String(++id));
 assert.equal(first.added,1);assert.notEqual(first.memories[0].id,'m');assert.equal(first.memories[0].collectionIds[0],first.collections[0].id);
 const again=backup.merge(first,incoming,u=>u,()=>String(++id));assert.equal(again.added,0);assert.equal(again.memories.length,1);
});
test('区域图片和多行备注迁移保留，空库备份也可恢复',async()=>{
 const data=fixture();data.memories[0].type='region';data.memories[0].image='data:image/jpeg;base64,BBBB';data.memories[0].note='第一行\n第二行';
 const restored=await backup.unpack(await backup.pack(data));assert.equal(restored.memories[0].image,'data:image/jpeg;base64,BBBB');assert.equal(restored.memories[0].note,'第一行\n第二行');
 assert.equal((await backup.unpack(await backup.pack({memories:[],collections:[]}))).memories.length,0);
});

test('AI 要点随备份迁移，非字符串和空值被清理',async()=>{
 const data=fixture();data.memories[0].points=['要点一','要点二','要点三'];
 const restored=await backup.unpack(await backup.pack(data));assert.equal(restored.memories[0].points.join('|'),'要点一|要点二|要点三');
 data.memories[0].points=['要点一',42,'','要点二'];assert.equal(backup.create(data).memories[0].points.join('|'),'要点一|要点二');
});
