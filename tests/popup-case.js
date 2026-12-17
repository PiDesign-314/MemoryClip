(async () => {
  if (scenario === 'preview') return;
  const assert = (ok, text) => { if (!ok) throw Error(text); };
  const pause = () => new Promise(resolve => setTimeout(resolve, 5));
  async function until(check) {
    for (let count=0;count<100;count++) { if (check()) return; await pause(); }
    throw Error('Timed out waiting for popup state');
  }
  const save = document.getElementById('save-page');
  const region = document.getElementById('save-region');
  const refresh = document.getElementById('refresh-page');
  const statusNode = document.getElementById('status');
  try {
    if (scenario === 'unsupported') {
      await until(() => document.getElementById('current-page').textContent.includes('普通网页'));
      assert(save.disabled && region.disabled && refresh.hidden, 'unsupported page enabled actions');
    } else if (['missing','invalidated','refresh-fail','switch-tab'].includes(scenario)) {
      await until(() => !refresh.hidden);
      assert(save.disabled && region.disabled, 'stale page still saves');
      assert(statusNode.textContent.includes('刷新'), 'no recovery instruction');
      assert(!/invalidated|Receiving end|establish connection/.test(statusNode.textContent), 'raw English error');
      assert(mock.saves.length === 0 && mock.reloads.length === 0, 'automatic save/reload');
      if (scenario === 'switch-tab') { mock.activeId=2; mock.connected=true; }
      refresh.click();
      if (scenario === 'refresh-fail') {
        await until(() => statusNode.textContent.includes('手动刷新'));
        assert(mock.closed===0, 'closed popup on failed reload');
      } else if (scenario === 'switch-tab') {
        await until(() => !save.disabled);
        assert(mock.reloads.length===0 && mock.closed===0, 'reloaded a different tab');
        assert(document.getElementById('current-page').textContent==='测试网页 2','stale title');
      } else {
        await until(() => mock.closed===1);
        assert(mock.reloads.length===1 && mock.reloads[0]===1, 'wrong reload target');
        // Reopening the popup after navigation runs this same startup check.
        await updateCurrentPage();
        assert(!save.disabled && refresh.hidden, 'not ready after refresh');
        save.click(); await until(() => statusNode.textContent.includes('已保存'));
        assert(mock.saves.length===1,'refresh did not restore manual saving');
      }
    } else {
      await until(() => !save.disabled);
      if (scenario === 'race-region') region.click(); else save.click();
      if (scenario.startsWith('race-')) {
        await until(() => !refresh.hidden && !refresh.disabled);
        assert(save.disabled && region.disabled && mock.saves.length===0,'failed read was saved');
        assert(statusNode.textContent.includes('刷新'),'race recovery missing');
      } else if (scenario === 'quota') {
        await until(() => statusNode.textContent==='存储空间不足');
        assert(refresh.hidden && !save.disabled,'storage error mislabeled as disconnection');
      } else if (scenario.startsWith('preview-')) {
        await until(()=>statusNode.textContent.includes(scenario==='preview-updated'?'预览已自动更新':'原有记忆仍保留'));
        assert(mock.saves[0].refreshPreview===true,'manual save did not request fresh preview');
        assert(!save.disabled&&refresh.hidden,'preview update broke save readiness');
      } else {
        await until(() => statusNode.textContent.includes('已保存'));
        assert(mock.saves.length===1 && refresh.hidden,'healthy save failed');
        assert(mock.healthRequests===0,'save still gated on version handshake');
      }
    }
    parent.postMessage({ type: 'popup-test', scenario, ok: true }, '*');
  } catch (error) { parent.postMessage({type:'popup-test',scenario,ok:false,error:error.message},'*'); }
})();
