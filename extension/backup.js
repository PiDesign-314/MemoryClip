/* Versioned local migration format. No network; credentials never enter backups. */
(() => {
  const text = (value,max) => typeof value === 'string' ? value.slice(0,max) : '';
  const image = value => typeof value === 'string' && value.length<=6000000 && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value) ? value : null;
  function normalize(input) {
    if (!input || input.format!=='memory-space-backup' || input.version!==1 || !Array.isArray(input.memories) || !Array.isArray(input.collections)) throw Error('不是受支持的记忆备份文件。');
    if(input.memories.length>10000||input.collections.length>1000)throw Error('备份条目过多。');
    const ids=new Set(),collections=input.collections.map(c=>{
      if(!c||typeof c.id!=='string'||!c.id||c.id.length>200||ids.has(c.id)||!text(c.name,36).trim())throw Error('合集数据不完整或重复。');ids.add(c.id);
      const color=collectionColor(c.color);
      return {id:text(c.id,200),name:text(c.name,36),...(color?{color}:{})};
    });
    const memoryIds=new Set();
    const memories=input.memories.map(m=>{
      if(!m||typeof m.id!=='string'||!m.id||m.id.length>200||memoryIds.has(m.id)||!['page','region'].includes(m.type))throw Error('记忆数据不完整或重复。');
      memoryIds.add(m.id);let url;try{url=new URL(m.url);if(!/^https?:$/.test(url.protocol))throw Error();}catch{throw Error('备份含无效来源链接。');}
      for(const field of ['image','previewImage'])if(m[field]&&!image(m[field]))throw Error('备份图片损坏或过大。');
      if(m.type==='region'&&!image(m.image))throw Error('区域记忆缺少图片。');
      return {id:m.id,type:m.type,title:text(m.title,180)||'未命名网页',url:url.href,site:url.hostname.replace(/^www\./,''),createdAt:Number.isNaN(Date.parse(m.createdAt))?new Date(0).toISOString():m.createdAt,
        content:text(m.content,20000),summary:text(m.summary,1000),points:Array.isArray(m.points)?m.points.map(p=>text(p,80)).filter(Boolean).slice(0,5):[],note:text(m.note,2000),tags:Array.isArray(m.tags)?m.tags.map(t=>text(t,24)).filter(Boolean).slice(0,20):[],
        ...(m.analysisDetail || m.analysisSections ? {
          analysisDetail:text(m.analysisDetail,650), analysisSections:normalizeAnalysisSections(m.analysisSections),
          analysisSource:m.analysisSource==='live'?'live':'saved'
        } : {}),
        ...(Number.isInteger(m.previewSecond) && m.previewSecond >= 0 ? {previewSecond:m.previewSecond} : {}),
        collectionIds:Array.isArray(m.collectionIds)?[...new Set(m.collectionIds.filter(id=>ids.has(id)))]:[],mediaKind:['video','image','page'].includes(m.mediaKind)?m.mediaKind:'page',aiStatus:m.aiStatus==='ready'?'ready':'local',source:m.source==='xiaohongshu-favorite'||m.source==='site-favorite'?m.source:'manual',
        image:image(m.image),previewImage:image(m.previewImage),sourceIcon:m.sourceIcon?.length<=90000?image(m.sourceIcon):null,previewOrigin:text(m.previewOrigin,30)};
    });
    const unfiledIndex=Number.isInteger(input.unfiledIndex)?Math.max(0,Math.min(input.unfiledIndex,collections.length)):0;
    return {format:'memory-space-backup',version:1,exportedAt:text(input.exportedAt,50),memories,collections,unfiledIndex};
  }
  function create(data) { return normalize({format:'memory-space-backup',version:1,exportedAt:new Date().toISOString(),memories:data.memories,collections:data.collections,unfiledIndex:data.unfiledIndex}); }
  function merge(local, incoming, pageKey, uuid) {
    const backup=normalize(incoming),collections=local.collections.map(c=>({...c})),memories=local.memories.map(m=>({...m}));const map=new Map();
    for(const c of backup.collections){let target=collections.find(x=>x.name===c.name);if(!target){target={...c,id:uuid()};collections.push(target);}else if(c.color&&!collectionColor(target.color)){target.color=c.color;}map.set(c.id,target.id);}
    let added=0,duplicates=0;
    for(const m of backup.memories){const duplicate=memories.find(x=>x.type===m.type&&pageKey(x.url)===pageKey(m.url)&&(m.type==='page'||x.image===m.image));const links=m.collectionIds.map(id=>map.get(id)).filter(Boolean);
      if(duplicate){duplicates++;duplicate.collectionIds=[...new Set([...(duplicate.collectionIds||[]),...links])];if(!duplicate.previewImage&&m.previewImage)duplicate.previewImage=m.previewImage;if(!duplicate.sourceIcon&&m.sourceIcon)duplicate.sourceIcon=m.sourceIcon;continue;}
      memories.push({...m,id:uuid(),collectionIds:links});added++;
    }
    const unfiledIndex=local.collections.length ? local.unfiledIndex || 0 : backup.unfiledIndex;
    return {memories,collections,unfiledIndex,added,duplicates};
  }
  const encode = bytes => {let s='';for(const b of bytes)s+=String.fromCharCode(b);return btoa(s);};
  const decode = value => Uint8Array.from(atob(value),c=>c.charCodeAt(0));
  async function key(password,salt,usage){const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:210000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,usage);}
  async function pack(data,password='') {
    const backup=create(data);if(!password)return JSON.stringify(backup);
    if(password.length<8)throw Error('备份密码至少 8 位。');
    const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
    const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(password,salt,['encrypt']),new TextEncoder().encode(JSON.stringify(backup)));
    return JSON.stringify({format:'memory-space-encrypted',version:1,iterations:210000,salt:encode(salt),iv:encode(iv),data:encode(new Uint8Array(encrypted))});
  }
  async function unpack(value,password='') {
    if(typeof value!=='string'||value.length>80000000)throw Error('文件过大。');
    let parsed;try{parsed=JSON.parse(value);}catch{throw Error('无法读取备份文件。');}
    if(parsed?.format==='memory-space-encrypted'){
      if(parsed.version!==1||parsed.iterations!==210000||typeof parsed.data!=='string'||typeof parsed.salt!=='string'||typeof parsed.iv!=='string')throw Error('加密备份格式不正确。');
      try{const salt=decode(parsed.salt),iv=decode(parsed.iv);if(salt.length!==16||iv.length!==12)throw Error();const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv},await key(password,salt,['decrypt']),decode(parsed.data));parsed=JSON.parse(new TextDecoder().decode(plain));}catch{throw Error('密码错误或备份文件已损坏。');}
    }
    return normalize(parsed);
  }
  globalThis.MemoryBackup={normalize,create,merge,pack,unpack};
})();
