(() => {
  const get=id=>document.getElementById(id);let ready=false;
  const notice=(target,value,error=false)=>{get(target).textContent=value;get(target).classList.toggle('error',error);};
  const exportNotice=(value,error=false)=>notice('export-status',value,error);
  const importNotice=(value,error=false)=>notice('import-status',value,error);
  async function usage(){const data=await store.read();const bytes=new TextEncoder().encode(JSON.stringify({memories:data.memories,collections:data.collections})).length;get('storage-usage').textContent=`${data.memories.length} 条记忆 · ${data.collections.length} 个合集 · 内容约 ${(bytes/1024/1024).toFixed(2)} MB\n文字与图片分开保存在本浏览器，不自动跨设备同步。`;}
  usage().then(()=>{ready=true;get('export-backup').disabled=false;}).catch(()=>exportNotice('本地数据读取失败，请刷新后重试。',true));
  api.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&(changes.memories||changes.memoryAssets||changes.collections))usage().catch(()=>exportNotice('数据用量刷新失败，请稍后重试。',true));});
  const encryption=get('backup-encrypted'),exportPassword=get('backup-password');
  const syncEncryption=()=>{exportPassword.disabled=!encryption.checked;};
  encryption.addEventListener('change',()=>{syncEncryption();exportNotice('');});syncEncryption();
  get('export-backup').addEventListener('click',async()=>{
    if(!ready)return;get('export-backup').disabled=true;exportNotice('正在准备本地备份…');
    try{
      const result=await send({type:'EXPORT_MEMORIES'});if(!result?.ok)throw Error(result?.error||'无法读取备份');
      const password=encryption.checked?exportPassword.value:'';
      if(encryption.checked&&password.length<8)throw Error('请填写至少 8 位的备份密码，或关闭「为备份设置密码」。');
      const text=await MemoryBackup.pack(result.backup,password);
      get('backup-text-label').hidden=false;get('backup-text').value=text;
      let linkUrl;try{linkUrl=URL.createObjectURL(new Blob([text],{type:'application/json'}));const link=document.createElement('a');link.href=linkUrl;link.download='memory-clip-'+new Date().toISOString().slice(0,10)+(password?'-encrypted':'')+'.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(linkUrl),30000);exportNotice('已发起备份下载。请确认文件已保存，再到另一台设备导入；也可复制下方备份文本。');}catch{if(linkUrl)URL.revokeObjectURL(linkUrl);exportNotice('当前浏览器无法下载，请复制下方备份文本并保存为 .json。');}
    }catch(error){exportNotice(error.message,true);}finally{get('export-backup').disabled=false;}
  });

  // Import reads the picked file, opens an encrypted backup's password sheet only
  // when the file asks for one, then merges straight away.
  const fileInput=get('backup-file'),dialog=get('import-dialog'),passwordField=get('import-password'),
    dialogError=get('import-dialog-error'),dialogSubmit=get('import-dialog-submit'),dialogForm=get('import-dialog-form');
  const encryptedFormat='memory-space-encrypted';
  let pendingText='';
  const showDialogError=value=>{dialogError.textContent=value;};
  const closeDialog=()=>{if(dialog.open)dialog.close();passwordField.value='';showDialogError('');};
  async function commitImport(staged){
    importNotice('正在合并到本机…');
    try{
      const result=await send({type:'IMPORT_MEMORIES',backup:staged});if(!result?.ok)throw Error(result?.error||'导入失败');
      importNotice(`迁移完成：备份含 ${staged.memories.length} 条记忆、${staged.collections.length} 个合集；新增 ${result.added} 条，合并重复 ${result.duplicates} 条。本机 API Key 和其他设置保持原样。`);
      await usage().catch(()=>{});
    }catch(error){importNotice('导入失败：'+error.message+'。请保留备份文件。',true);}
    finally{fileInput.value='';}
  }
  fileInput.addEventListener('change',async()=>{
    const file=fileInput.files[0];if(!file||!ready)return;
    importNotice('');
    if(file.size>40000000){importNotice('备份文件请小于 40 MB。',true);fileInput.value='';return;}
    let text;try{text=await file.text();}catch{importNotice('无法读取备份文件。',true);fileInput.value='';return;}
    let encrypted=false;try{encrypted=JSON.parse(text)?.format===encryptedFormat;}catch{}
    if(encrypted){pendingText=text;passwordField.value='';showDialogError('');importNotice('');dialog.showModal();return;}
    importNotice('正在校验备份…');
    let staged;try{staged=await MemoryBackup.unpack(text,'');}catch(error){importNotice(error.message,true);fileInput.value='';return;}
    await commitImport(staged);
  });
  dialogForm.addEventListener('submit',async event=>{
    event.preventDefault();
    if(!pendingText)return;
    if(!passwordField.value){showDialogError('请输入备份密码。');passwordField.focus();return;}
    dialogSubmit.disabled=true;showDialogError('');importNotice('正在校验备份…');
    try{const staged=await MemoryBackup.unpack(pendingText,passwordField.value);closeDialog();pendingText='';await commitImport(staged);}
    catch(error){showDialogError(error.message);importNotice('');}
    finally{dialogSubmit.disabled=false;}
  });
  const cancelImport=()=>{pendingText='';importNotice('');fileInput.value='';closeDialog();};
  get('import-dialog-cancel').addEventListener('click',cancelImport);
  dialog.addEventListener('cancel',event=>{event.preventDefault();cancelImport();});
})();
