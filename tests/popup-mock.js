/* Isolated local test doubles; no real browser tabs, storage or network. */
const scenario = new URLSearchParams(location.search).get('case');
const mock = { closed: 0, reloads: [], saves: [], activeId: 1, extracts: 0, healthRequests: 0,
  connected: !['missing', 'invalidated', 'refresh-fail', 'switch-tab', 'preview'].includes(scenario) };
window.close = () => { mock.closed++; };
function callbackError(callback, text) {
  chrome.runtime.lastError = { message: text };
  callback(undefined);
  delete chrome.runtime.lastError;
}
globalThis.chrome = {
  runtime: {
    getManifest: () => ({ version: '0.4.1' }),
    getURL: path => 'chrome-extension://test/' + path,
    sendMessage: (message, callback) => {
      if (scenario === 'quota') { callback({ ok: false, error: '存储空间不足' }); return; }
      mock.saves.push(message.memory);
      if(scenario==='preview-updated'){callback({ok:true,duplicate:true,previewUpdated:true});return;}
      if(scenario==='preview-quota'){callback({ok:true,duplicate:true,previewError:'截图未能保存，可能是本地空间不足。原有记忆仍保留。'});return;}
      callback({ ok: true });
    }
  },
  tabs: {
    query: (_query, callback) => callback([{ id: mock.activeId, title: '测试网页 ' + mock.activeId,
      url: scenario === 'unsupported' ? 'edge://extensions/' : 'https://www.xiaohongshu.com/explore/aaaaaaaaaaaaaaaaaaaaaaaa' }]),
    sendMessage: (_id, message, callback) => {
      if (message.type === 'GET_PAGE_STATUS') mock.healthRequests++;
      if (message.type === 'EXTRACT_PAGE') mock.extracts++;
      if (!mock.connected) {
        if (scenario === 'invalidated') throw Error('Extension context invalidated.');
        callbackError(callback, 'Could not establish connection. Receiving end does not exist.'); return;
      }
      if (message.type === 'GET_PAGE_STATUS') { callback({ ok: true, version: scenario === 'old' ? '0.3.3' : '0.3.5' }); return; }
      if ((scenario === 'race-extract' && message.type === 'EXTRACT_PAGE' && mock.extracts > 1) ||
          (scenario === 'race-region' && message.type === 'SELECT_REGION')) {
        callbackError(callback, 'Could not establish connection. Receiving end does not exist.'); return;
      }
      callback({ ok: true, page: { title: '测试正文标题', url: 'https://example.com/note', content: '测试正文' } });
    },
    reload: (id, callback) => {
      if (scenario === 'refresh-fail') { callbackError(callback, 'Cannot access tab'); return; }
      mock.reloads.push(id); mock.connected = true; callback();
    },
    create: (_options, callback) => callback({})
  }
};
