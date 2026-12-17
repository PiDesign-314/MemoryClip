/* Settings entry for the storage path: one row that shows where memories live and
   a single contextual action (choose, switch, or re-authorize). Writing itself is
   automatic, so this page never forces a save or a disconnect. */
(() => {
  const get = id => document.getElementById(id);
  const statusNode = get('folder-status'), pathNode = get('folder-path'), action = get('folder-connect');
  const dialog = get('folder-dialog'), dialogNote = get('folder-dialog-note'), dialogUse = get('folder-dialog-use'), dialogCancel = get('folder-dialog-cancel');
  const supported = typeof globalThis.showDirectoryPicker === 'function';
  const notice = (value, error = false) => { statusNode.textContent = value; statusNode.classList.toggle('error', error); };
  const errorText = error => (error && error.message) || String(error || '未知错误');
  let mode = 'pick';

  function render(status) {
    if (!supported) {
      pathNode.textContent = '浏览器本地存储';
      pathNode.title = '';
      action.textContent = '选择文件夹';
      action.disabled = true;
      notice('当前浏览器不支持选择本地文件夹。');
      return;
    }
    action.disabled = false;
    if (!status?.connected) {
      mode = 'pick';
      pathNode.textContent = '浏览器本地存储';
      pathNode.title = '';
      action.textContent = '选择文件夹';
      notice('');
      return;
    }
    pathNode.textContent = status.folderName || '已选文件夹';
    pathNode.title = status.folderName || '';
    if (status.permission === 'granted') {
      mode = 'pick';
      action.textContent = '更换';
      notice('');
    } else {
      mode = 'grant';
      action.textContent = '重新授权';
      notice('这个文件夹需要重新授权后才能继续写入。', true);
    }
  }

  async function refresh() {
    try { render(await send({ type: 'FOLDER_STATUS' })); }
    catch (error) { notice('读取存储路径失败：' + errorText(error), true); }
  }

  async function writeNow() {
    const result = await send({ type: 'FOLDER_WRITE' });
    if (!result?.ok) throw new Error(result?.error || '写入失败。');
    return result;
  }

  action.addEventListener('click', async () => {
    action.disabled = true;
    try {
      if (mode === 'grant') {
        if (await FolderStore.requestPermission() !== 'granted') throw new Error('没有获得写入授权。');
        await writeNow();
        await FolderStore.commitPick();
      } else {
        const picked = await FolderStore.pick();
        if (picked.existing?.memories) {
          dialogNote.textContent = `这个文件夹里已有 ${picked.existing.memories} 条记忆、${picked.existing.collections} 个合集。用它替换浏览器里现在的记忆？浏览器里多出来的记忆不会进入文件夹。`;
          dialog.showModal();
          return;
        }
        await writeNow();
        await FolderStore.commitPick();
      }
      await refresh();
    } catch (error) {
      if (error?.name === 'AbortError') { notice(''); action.disabled = false; return; }
      await refresh();
      notice(errorText(error), true);
    } finally { action.disabled = !supported; }
  });

  dialogUse.addEventListener('click', async () => {
    dialogUse.disabled = true;
    try {
      const result = await send({ type: 'FOLDER_SYNC' });
      if (!result?.ok) throw new Error(result?.error || '读取失败。');
      await FolderStore.commitPick();
      dialog.close();
      await refresh();
      notice(`已从「${result.folderName}」读取 ${result.memories} 条记忆、${result.collections} 个合集。`);
    } catch (error) { notice(errorText(error), true); }
    finally { dialogUse.disabled = false; }
  });

  const cancelPick = async () => {
    dialog.close();
    await FolderStore.restorePrevious().catch(() => {});
    await refresh();
    notice('已取消，保存位置没有变化。');
  };
  dialogCancel.addEventListener('click', cancelPick);
  dialog.addEventListener('cancel', event => { event.preventDefault(); cancelPick(); });

  refresh();
})();
