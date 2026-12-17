const soundPlayer = MemorySound.createPlayer();
const soundForm = document.getElementById('sound-form');
const aiForm=document.getElementById('ai-form');
const aiProvider=document.getElementById('ai-provider');
const aiEndpoint=document.getElementById('ai-endpoint');
const aiModel=document.getElementById('ai-model');
const aiKey=document.getElementById('ai-key');
const aiEnabled=document.getElementById('ai-enabled');
const aiStatus=document.getElementById('ai-status');
const aiTestStatus=document.getElementById('ai-test-status');
const modelList=document.getElementById('model-list');
const modelEmpty=document.getElementById('model-empty');
const modelAdd=document.getElementById('model-add');
const modelCancel=document.getElementById('model-cancel');
const modelProviderField=document.getElementById('model-provider-field');
const modelTabHint=document.getElementById('model-tab-hint');
const modelTabs=[...document.querySelectorAll('input[name="model-tab"]')];
const providers=globalThis.MemoryProviders||[];
const catalogProviders=providers.filter(provider=>provider.id!=='custom');
for(const provider of catalogProviders)aiProvider.append(new Option(provider.name,provider.id));
const soundStatus = document.getElementById('sound-status');
const volume = document.getElementById('sound-volume');
let loaded = false;
let savedModel = normalizeAiSettings(null);
let loadedHost = '';
let formTrigger = null;
let draftKeepsKey = false;
const saveSound = document.getElementById('save-sound');
const saveAi = document.getElementById('save-ai');
const favoriteForm = document.getElementById('favorite-form');
const favoriteStatus = document.getElementById('favorite-status');
const saveFavorite = document.getElementById('save-favorite');
saveSound.disabled = saveAi.disabled = saveFavorite.disabled = modelAdd.disabled = true;
function status(node, text, error = false) { node.textContent = text; node.classList.toggle('error', error); }
favoriteForm.addEventListener('change', () => status(favoriteStatus, '尚未保存修改。'));
favoriteForm.addEventListener('submit', async event => {
  event.preventDefault();if (!loaded) return;
  saveFavorite.disabled=true;status(favoriteStatus,'正在保存…');
  try {
    await updateFavoriteSettings({ syncUncollect: document.getElementById('sync-uncollect').checked });
    await updatePreviewSettings({ embed: document.getElementById('embed-preview').checked,
      autoCover: document.getElementById('auto-cover').checked });
    status(favoriteStatus,'收藏设置已保存。');
  }
  catch(error){status(favoriteStatus,'设置保存失败：'+error.message,true);}
  finally{saveFavorite.disabled=false;}
});
function soundConfig() {
  return MemorySound.normalize({ enabled: document.getElementById('sound-enabled').checked,
    sound: soundForm.querySelector('input[name="sound"]:checked').value, volume: Number(volume.value) / 100 });
}
volume.addEventListener('input', () => { document.getElementById('volume-value').textContent = volume.value + '%'; });
soundForm.addEventListener('change', () => status(soundStatus, '尚未保存修改。'));
document.querySelectorAll('[data-preview]').forEach(button => button.addEventListener('click', async () => {
  soundPlayer.prime();
  const played = await soundPlayer.play({ preview: { ...soundConfig(), sound: button.dataset.preview } });
  status(soundStatus, played ? '正在试听。设置会在点击保存后生效。' : '暂时无法播放，请检查音量和浏览器的声音设置。', !played);
}));
soundForm.addEventListener('submit', async event => {
  event.preventDefault(); if (!loaded) return;
  saveSound.disabled = true; status(soundStatus, '正在保存…');
  try { await store.write({ soundSettings: soundConfig() }); status(soundStatus, '音效设置已保存。'); }
  catch (error) { status(soundStatus, '设置保存失败：' + error.message, true); }
  finally { saveSound.disabled = false; }
});

/* Model — one active provider record per browser profile, shown as a list row
   and edited inline. Provider fields keep the OpenAI-compatible shape, so the
   background worker needs no new storage keys. */
function originOf(value){try{return new URL(value).origin;}catch{return '';}}
function isLocalAi(url) {
  return url.protocol === 'http:' && ['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname);
}
function isLocalEndpoint(value){try{return isLocalAi(new URL(value));}catch{return false;}}
function providerIdFor(config) {
  const endpoint = String(config?.endpoint || '').trim();
  const direct = catalogProviders.find(provider => provider.id === config?.provider && provider.endpoint === endpoint);
  if (direct) return direct.id;
  const byEndpoint = catalogProviders.find(provider => provider.endpoint && provider.endpoint === endpoint);
  return byEndpoint ? byEndpoint.id : 'custom';
}
function providerLabel(config) {
  return catalogProviders.find(provider => provider.id === providerIdFor(config))?.name || '自定义模型 API';
}
function currentTab(){return modelTabs.find(input => input.checked)?.value || 'catalog';}
function currentProvider(){return currentTab() === 'custom' ? 'custom' : aiProvider.value;}
function providerHint() {
  const provider = providers.find(entry => entry.id === currentProvider()) || providers[0];
  document.getElementById('provider-hint').textContent = provider?.hint || '';
  const link = document.getElementById('provider-docs');
  link.hidden = !provider?.docs;
  link.href = provider?.docs || '#';
}
function setTab(tab) {
  for (const input of modelTabs) input.checked = input.value === tab;
  modelProviderField.hidden = tab === 'custom';
  modelTabHint.textContent = tab === 'catalog'
    ? '从内置目录中选择 OpenAI、Kimi、通义千问等提供商，填入其 API 密钥即可使用。'
    : '填写 OpenAI 兼容的 Chat Completions 完整地址与模型名称；本地服务可留空密钥。';
  if (tab === 'catalog') {
    const matched = providerIdFor({ provider: aiProvider.value, endpoint: aiEndpoint.value });
    if (matched !== 'custom') aiProvider.value = matched;
    else if (!aiProvider.value) aiProvider.value = catalogProviders[0]?.id || '';
  }
  providerHint();
}
function renderModelList() {
  const configured = Boolean(savedModel.endpoint && savedModel.model);
  modelEmpty.hidden = configured;
  modelList.textContent = '';
  if (!configured) return;
  const item = document.createElement('li'); item.className = 'model-card';
  const copy = document.createElement('span'); copy.className = 'model-card-copy';
  const name = document.createElement('span'); name.className = 'model-card-name';
  name.textContent = providerLabel(savedModel);
  name.title = savedModel.model + ' · ' + savedModel.endpoint;
  const state = document.createElement('span'); state.className = 'model-status';
  state.dataset.state = savedModel.enabled ? 'on' : 'off';
  const dot = document.createElement('span'); dot.className = 'model-dot';
  dot.setAttribute('aria-hidden', 'true');
  state.append(dot, document.createTextNode(savedModel.enabled ? '已启用' : '未启用'));
  copy.append(name, state);
  const edit = document.createElement('button');
  edit.type = 'button'; edit.className = 'model-edit'; edit.textContent = '编辑';
  edit.setAttribute('aria-label', '编辑' + providerLabel(savedModel));
  edit.addEventListener('click', () => openEditor(savedModel, edit));
  item.append(copy, edit);
  modelList.append(item);
}
function openEditor(config, trigger) {
  if (!loaded) return;
  formTrigger = trigger || modelAdd;
  const preset = catalogProviders[0];
  const draft = normalizeAiSettings(config && (config.endpoint || config.model)
    ? config : { endpoint: preset?.endpoint || '', model: preset?.model || '' });
  aiEndpoint.value = draft.endpoint;
  aiModel.value = draft.model;
  // The stored key never enters the field: a blank field keeps it, typing replaces it.
  aiKey.value = '';
  draftKeepsKey = Boolean(draft.apiKey);
  aiEnabled.checked = savedModel.enabled === true;
  const provider = providerIdFor(draft);
  setTab(provider === 'custom' ? 'custom' : 'catalog');
  if (provider !== 'custom') aiProvider.value = provider;
  providerHint();
  syncKeyHint();
  aiForm.hidden = false;
  modelAdd.hidden = true;
  modelAdd.setAttribute('aria-expanded', 'true');
  status(aiStatus, '');
  status(aiTestStatus, '');
  document.getElementById('model-form-title').focus({ preventScroll: true });
}
function closeEditor() {
  aiForm.hidden = true;
  modelAdd.hidden = false;
  modelAdd.setAttribute('aria-expanded', 'false');
  aiEnabled.checked = savedModel.enabled === true;
  aiKey.value = '';
  draftKeepsKey = Boolean(savedModel.apiKey);
  syncKeyHint();
  status(aiTestStatus, '');
  const trigger = formTrigger;
  formTrigger = null;
  trigger?.focus?.({ preventScroll: true });
}
function pendingKey() {
  return aiKey.value.trim() || (draftKeepsKey ? savedModel.apiKey : '');
}
function syncKeyHint() {
  const keeping = draftKeepsKey && !aiKey.value.trim();
  aiKey.placeholder = keeping ? '已保存密钥，留空则继续使用' : '输入服务密钥';
  document.getElementById('ai-key-hint').textContent = keeping
    ? '本机已保存该提供商的密钥：留空继续使用，填写则替换。'
    : '密钥保存在本浏览器扩展的本地存储中，不跨设备同步；本地服务可留空。';
  document.getElementById('model-key-clear').hidden = !draftKeepsKey || Boolean(aiKey.value.trim());
}
function modelConfig() {
  return { provider: providerIdFor({ provider: currentProvider(), endpoint: aiEndpoint.value.trim() }),
    endpoint: aiEndpoint.value.trim(), model: aiModel.value.trim(), apiKey: pendingKey(),
    enabled: aiEnabled.checked };
}
function validateModel(config, requireKey) {
  let url;
  try { url = new URL(config.endpoint); } catch { return '请输入有效的 Chat Completions URL。'; }
  if (url.protocol !== 'https:' && !isLocalAi(url)) return '接口地址需使用 HTTPS；本地模型可使用 http://localhost。';
  if (url.username || url.password) return '接口地址不能包含账号或密码。';
  if (!config.model) return '请填写模型名称。';
  if (requireKey && !config.apiKey && !isLocalAi(url)) return '请填写 API 密钥。';
  return '';
}
function applyModelSettings(raw) {
  savedModel = normalizeAiSettings(raw);
  aiEndpoint.value = savedModel.endpoint;
  aiModel.value = savedModel.model;
  aiKey.value = '';
  draftKeepsKey = Boolean(savedModel.apiKey);
  aiEnabled.checked = savedModel.enabled === true;
  const provider = providerIdFor(savedModel);
  setTab(provider === 'custom' ? 'custom' : 'catalog');
  if (provider !== 'custom') aiProvider.value = provider;
  providerHint();
  syncKeyHint();
  loadedHost = originOf(savedModel.endpoint);
  renderModelList();
}
modelAdd.addEventListener('click', () => openEditor(savedModel, modelAdd));
modelCancel.addEventListener('click', () => { closeEditor(); status(aiStatus, ''); });
for (const input of modelTabs) input.addEventListener('change', () => {
  if (!input.checked) return;
  setTab(input.value);
  status(aiStatus, '');
});
aiProvider.addEventListener('change', () => {
  const provider = catalogProviders.find(entry => entry.id === aiProvider.value);
  if (!provider) return;
  aiEndpoint.value = provider.endpoint;
  aiModel.value = provider.model;
  aiKey.value = '';
  draftKeepsKey = false;
  syncKeyHint();
  aiEnabled.checked = false;
  providerHint();
  status(aiStatus, isLocalEndpoint(provider.endpoint)
    ? '已切换为本地服务，API 密钥可留空；保存后可开启自动整理。'
    : '提供商已切换，请填写对应密钥后保存。');
});
aiKey.addEventListener('input', syncKeyHint);
document.getElementById('model-key-clear').addEventListener('click', () => {
  aiKey.value = '';
  draftKeepsKey = false;
  syncKeyHint();
  aiKey.focus({ preventScroll: true });
  status(aiStatus, '保存后会清除这台设备上已保存的密钥。');
});
aiEndpoint.addEventListener('change', () => {
  const host = originOf(aiEndpoint.value);
  if (host !== loadedHost) {
    draftKeepsKey = false;
    if (aiKey.value) {
      aiKey.value = '';
      aiEnabled.checked = false;
      status(aiStatus, '服务地址已变化，请重新填写对应密钥。');
    }
    syncKeyHint();
  }
  loadedHost = host;
  const matched = providerIdFor({ provider: aiProvider.value, endpoint: aiEndpoint.value });
  if (matched !== 'custom') aiProvider.value = matched;
  providerHint();
});
aiForm.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  closeEditor();
  status(aiStatus, '');
});
aiEnabled.addEventListener('change', async () => {
  if (!loaded) return;
  const next = aiEnabled.checked;
  if (next) {
    if (!savedModel.endpoint || !savedModel.model) {
      aiEnabled.checked = false;
      status(aiStatus, '请先添加模型提供商，再开启自动整理。', true);
      return;
    }
    const problem = validateModel(savedModel, true);
    if (problem) { aiEnabled.checked = false; status(aiStatus, problem, true); return; }
  }
  aiEnabled.disabled = true;
  try {
    savedModel = normalizeAiSettings(await updateAiSettings({ enabled: next }));
    status(aiStatus, next ? '已开启保存后自动整理。' : '已关闭保存后自动整理。');
    renderModelList();
  } catch (error) {
    aiEnabled.checked = !next;
    status(aiStatus, '设置保存失败：' + error.message, true);
  } finally { aiEnabled.disabled = false; }
});
const testAi = document.getElementById('test-ai');
testAi.addEventListener('click', async () => {
  if (!loaded) return;
  const config = modelConfig();
  const problem = validateModel(config, true);
  if (problem) { status(aiTestStatus, problem, true); return; }
  testAi.disabled = true; status(aiTestStatus, '正在连接…');
  try {
    const result = await send({ type: 'TEST_AI_CONNECTION', settings: config });
    if (!result?.ok) throw new Error(result?.error || '连接失败');
    status(aiTestStatus, '连接成功，模型 ' + config.model + ' 可用。');
  } catch (error) { status(aiTestStatus, '连接失败：' + error.message, true); }
  finally { testAi.disabled = false; }
});
aiForm.addEventListener('submit', async event => {
  event.preventDefault(); if (!loaded) return;
  const config = modelConfig();
  const problem = validateModel(config, config.enabled);
  if (problem) { status(aiStatus, problem, true); return; }
  saveAi.disabled = true; status(aiStatus, '正在保存…');
  try {
    savedModel = normalizeAiSettings(await updateAiSettings(config));
    loadedHost = originOf(savedModel.endpoint);
    renderModelList(); closeEditor(); status(aiStatus, '模型设置已保存。');
  }
  catch (error) { status(aiStatus, '设置保存失败：' + error.message, true); }
  finally { saveAi.disabled = false; }
});
store.read().then(data => {
  document.getElementById('sync-uncollect').checked = data.favoriteSettings.syncUncollect;
  document.getElementById('embed-preview').checked = data.previewSettings.embed;
  document.getElementById('auto-cover').checked = data.previewSettings.autoCover;
  const config = MemorySound.normalize(data.soundSettings);
  document.getElementById('sound-enabled').checked = config.enabled;
  soundForm.querySelector(`input[value="${config.sound}"]`).checked = true;
  volume.value = String(Math.round(config.volume * 100));
  document.getElementById('volume-value').textContent = volume.value + '%';
  applyModelSettings(data.aiSettings);
  loaded = true; saveSound.disabled = saveAi.disabled = saveFavorite.disabled = modelAdd.disabled = false;
}).catch(() => { status(favoriteStatus, '设置读取失败，请刷新后重试。', true);status(soundStatus, '设置读取失败，请刷新后重试。', true); status(aiStatus, '设置读取失败，请刷新后重试。', true); });
