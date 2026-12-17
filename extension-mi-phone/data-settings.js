(() => {
  const get=id=>document.getElementById(id);let staged=null,ready=false;
  const notice=(value,error=false)=>{get('data-status').textContent=value;get('data-status').classList.toggle('error',error);};
  const collectionSelect = get('default-memory-collection');
  let backupFile;
  let backupRevision = 0;
  async function usage() {
    const data = await store.read();
    const bytes = new TextEncoder().encode(JSON.stringify({memories:data.memories,collections:data.collections})).length;
    get('storage-usage').textContent = `${data.memories.length} 条记忆 · ${data.collections.length} 个合集 · 内容约 ${(bytes/1024/1024).toFixed(2)} MB`;
    collectionSelect.replaceChildren(new Option('暂不归类', ''), ...data.collections.map(
      collection => new Option(collection.name, collection.id)
    ));
    collectionSelect.value = data.defaultCollectionId;
  }
  async function refreshLibrary() {
    try {
      await usage();
      ready = true;
      collectionSelect.disabled = get('export-backup').disabled = get('preview-import').disabled = false;
    } catch (error) {
      ready = false;
      get('storage-usage').textContent = "暂时无法读取记忆数据";
      collectionSelect.disabled = get('export-backup').disabled = get('preview-import').disabled = true;
      notice(error.message || "无法读取本地资料库。", true);
    }
  }
  void refreshLibrary();
  collectionSelect.addEventListener('change', async () => {
    const status = get('default-memory-status');
    collectionSelect.disabled = true;
    try {
      const result = await send({ type: "SET_DEFAULT_COLLECTION", id: collectionSelect.value });
      if (!result?.ok) throw new Error(result?.error);
      status.textContent = '已更新默认保存合集。';
    } catch {
      status.textContent = '未能更新默认保存合集，请重试。';
      await usage().catch(() => {});
    } finally {
      collectionSelect.disabled = false;
    }
  });
  function clearBackup() {
    backupRevision++;
    backupFile = undefined;
    get('backup-actions').hidden = get('backup-text-label').hidden = true;
    get('backup-text').value = '';
  }
  api.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.memories || changes.memoryAssets || changes.collections || changes.defaultCollectionId) {
      if (backupFile) notice('记忆有变动，请重新生成备份。');
      clearBackup();
      void refreshLibrary();
    }
  });
  const clearPreview=()=>{staged=null;get('confirm-import').disabled=true;get('import-preview').textContent='先预览备份，再确认合并。';};
  get('backup-file').addEventListener('change', clearPreview);
  get('backup-password').addEventListener('input', () => { clearPreview(); clearBackup(); });
  get('backup-encrypted').addEventListener('change', clearBackup);
  get('export-backup').addEventListener('click', async () => {
    if (!ready) return;
    clearBackup();
    const revision = backupRevision;
    get('export-backup').disabled = true;
    notice('正在准备本地备份…');
    try {
      const encrypted = get('backup-encrypted').checked;
      const password = encrypted ? get('backup-password').value : '';
      if (encrypted && password.length < 8) throw Error('请填写至少 8 位的备份密码，或取消加密选项。');
      const result = await send({type:'EXPORT_MEMORIES'});
      if (!result?.ok) throw Error(result?.error || '无法读取备份');
      const text = await MemoryBackup.pack(result.backup, password);
      if (revision !== backupRevision) {
        notice('记忆或备份设置有变动，请重新生成。');
        return;
      }
      const date = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      const name = `memory-clip-${date}${encrypted ? '-encrypted' : ''}.json`;
      backupFile = new File([text], name, {type:'application/json'});
      get('share-backup').hidden = typeof navigator.share !== 'function' || !navigator.canShare?.({files:[backupFile]});
      get('backup-actions').hidden = get('backup-text-label').hidden = false;
      get('backup-text').value = text;
      notice('备份已生成。请保存到设备后再更新扩展。');
    } catch (error) {
      notice(error.message, true);
    } finally {
      get('export-backup').disabled = false;
    }
  });
  get('share-backup').addEventListener('click', async () => {
    if (!backupFile) return;
    try {
      await navigator.share({files:[backupFile], title:'记忆夹备份'});
      notice('请在选中的应用中确认备份已保存。');
    } catch (error) {
      if (error.name !== 'AbortError') notice('系统分享不可用，请下载或复制备份文本。', true);
    }
  });
  get('download-backup').addEventListener('click', () => {
    if (!backupFile) return;
    const url = URL.createObjectURL(backupFile);
    const link = document.createElement('a');
    link.href = url;
    link.download = backupFile.name;
    document.body.append(link);
    try {
      link.click();
      notice('已开始下载，请在文件管理器中确认备份文件。');
    } catch {
      notice('下载不可用，请复制下方备份文本并保存为 .json。', true);
    } finally {
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }
  });
  get('preview-import').addEventListener('click',async()=>{
    clearPreview();const file=get('backup-file').files[0];if(!file){notice('请选择本地备份文件。',true);return;}
    if(file.size>40000000){notice('备份文件请小于 40 MB。',true);return;}
    get('preview-import').disabled=true;notice('正在本地校验备份…');
    try{staged=await MemoryBackup.unpack(await file.text(),get('backup-password').value);get('import-preview').textContent=`备份包含 ${staged.memories.length} 条记忆、${staged.collections.length} 个合集。合并保留本机已有正文和备注，补齐图片并合并合集；不会导入密钥或启用 AI。`;get('confirm-import').disabled=false;notice('校验完成，尚未修改本机数据。');}
    catch(error){staged=null;notice(error.message,true);}finally{get('preview-import').disabled=false;}
  });
  get('confirm-import').addEventListener('click',async()=>{
    if(!staged)return;get('confirm-import').disabled=true;get('preview-import').disabled=true;notice('正在合并到本机…');
    try{const result=await send({type:'IMPORT_MEMORIES',backup:staged});if(!result?.ok)throw Error(result?.error||'导入失败');staged=null;await usage();notice(`恢复完成，新增 ${result.added} 条，合并重复 ${result.duplicates} 条。`);}
    catch(error){notice('导入失败：'+error.message+'。请保留备份文件。',true);get('confirm-import').disabled=!staged;}
    finally{get('preview-import').disabled=false;}
  });
})();
