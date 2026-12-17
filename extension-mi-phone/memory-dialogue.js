const get = id => document.getElementById(id);
const memoryId = new URLSearchParams(location.search).get('id');
const welcome = get('dialogue-welcome');
const composer = get('dialogue-input');
const log = get('dialogue-log');
const main = get('dialogue-main');
const questionSets = [
  ['这条记忆最值得记住什么？', '提炼这条记忆里的三个要点', '里面有哪些值得留意的细节？'],
  ['用一句话总结这条记忆', '哪些信息可以直接用起来？', '哪些信息还需要核实？']
];
let questionSet = 0;
let history = [];
let memory = null;
let active;
const status = get('dialogue-status');
const conversations = MemoryConversations.mount({
  space: 'memory:' + memoryId,
  historyButton: get('dialogue-history'),
  newButton: get('new-dialogue'),
  isBusy: () => Boolean(active) || !memory,
  isStarted: () => Boolean(log.childElementCount),
  onOpen: restoreConversation,
  onNew: startConversation,
  report: text => { status.textContent = text; }
});

function showSuggestions() {
  const group = get('suggestions');
  const questions = [...questionSets[questionSet]];
  const tag = Array.isArray(memory?.tags) && memory.tags.find(item => typeof item === 'string' && item.trim());
  if (tag) questions[1] = questionSet === 0
    ? '这条记忆中关于「' + tag.trim().slice(0, 24) + '」的要点是什么？'
    : '这条记忆里「' + tag.trim().slice(0, 24) + '」相关的信息能怎么用？';
  group.replaceChildren(...questions.map(question => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = question;
    button.addEventListener('click', () => {
      composer.value = question;
      updateControls();
      composer.focus();
    });
    return button;
  }));
}

function updateControls() {
  get('dialogue-send').disabled = !memory || !composer.value.trim() || Boolean(active);
  get('dialogue-send').hidden = Boolean(active);
  get('dialogue-stop').hidden = !active;
  for (const button of log.querySelectorAll('.dialogue-retry')) button.disabled = Boolean(active);
  conversations.update();
}

function message(parent, className, text, label) {
  const entry = document.createElement('article');
  entry.className = className;
  entry.textContent = text;
  entry.setAttribute('aria-label', label);
  parent.append(entry);
  return entry;
}

get('rotate-suggestions').addEventListener('click', () => {
  questionSet = (questionSet + 1) % questionSets.length;
  showSuggestions();
});
composer.addEventListener('input', updateControls);
composer.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
    event.preventDefault();
    get('dialogue-form').requestSubmit();
  }
});
get('dialogue-stop').addEventListener('click', () => active?.abort());

function startConversation() {
  history = [];
  log.replaceChildren();
  welcome.hidden = !memory;
  status.textContent = '';
  composer.value = '';
  updateControls();
  main.scrollTop = 0;
  composer.focus();
}

function addTurn(question) {
  const group = document.createElement('section');
  group.className = 'dialogue-turn';
  log.append(group);
  return message(group, 'question', question, '你的问题');
}

function restoreConversation(turns) {
  history = [];
  log.replaceChildren();
  welcome.hidden = true;
  status.textContent = '';
  composer.value = '';
  for (const turn of turns) presentTurn(turn, addTurn(turn.question));
  updateControls();
  main.scrollTop = main.scrollHeight;
}

function presentTurn(turn, question, process = MemoryConversations.showProcess(question)) {
  process.finish(turn);
  const group = question.parentNode;
  const plain = MemoryConversations.plain(turn.answer || '');
  if (plain) message(group, 'answer', plain, '记忆夹回答');
  if (plain && !turn.error) {
    history.push({ role: 'user', content: turn.question }, { role: 'assistant', content: plain.slice(0, 2500) });
    history = history.slice(-8);
    return;
  }
  const notice = message(group, 'answer answer-error', turn.error || '回答已中断，可以重试。', '回答状态');
  if (turn.settingsLink) {
    const link = document.createElement('a');
    link.href = 'settings.html#model';
    link.textContent = '打开模型设置';
    notice.append(' ', link);
  }
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'text-button dialogue-retry';
  retry.textContent = '重试';
  retry.addEventListener('click', () => requestReply(turn, question));
  notice.append(' ', retry);
}

window.addEventListener('pagehide', () => active?.abort());
const viewport = window.visualViewport;
function fitHeight() {
  if (viewport?.scale !== 1) return;
  get('dialogue').style.setProperty('--dialogue-height', Math.round(viewport.height) + 'px');
  if (active || document.activeElement === composer) main.scrollTop = main.scrollHeight;
}
viewport?.addEventListener('resize', fitHeight);
fitHeight();

get('dialogue-form').addEventListener('submit', event => {
  event.preventDefault();
  const question = composer.value.trim();
  if (!question || !memory || active) return;
  welcome.hidden = true;
  status.textContent = '';
  composer.value = '';
  requestReply(conversations.turn({ question, scopeLabel: '当前这条记忆' }), addTurn(question));
});

async function requestReply(turn, question) {
  if (active) return;
  const group = question.parentNode;
  group.replaceChildren(question);
  turn = { ...turn, answer: '', error: '', sourceCount: 0, elapsed: null, settingsLink: false };
  const request = new AbortController();
  active = request;
  const process = MemoryConversations.showProcess(question);
  const partial = message(group, 'answer', '', '正在生成的回答');
  partial.setAttribute('aria-live', 'off');
  updateControls();
  main.scrollTop = main.scrollHeight;
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; request.abort(); }, 60000);
  try {
    await conversations.save(turn);
    const config = await extensionCall(api.storage.local.get.bind(api.storage.local), ['aiSettings', 'chatServices', 'chatServiceId']);
    if (request.signal.aborted) throw request.signal.reason;
    const service = config.chatServiceId === 'custom' && config.chatServices?.custom ? 'custom' : 'default';
    const settings = service === 'custom' ? config.chatServices.custom : config.aiSettings;
    if (!settings?.endpoint || !settings?.model) {
      turn.settingsLink = true;
      throw new Error('请先配置 AI 服务。');
    }
    turn.sourceCount = 1;
    process.set('正在根据记忆准备回答…', '本轮参考当前这条记忆。');
    const text = await MemoryChat.askInBackground(service, {
      endpoint: settings.endpoint, model: settings.model, question: turn.question, history
    }, request.signal, text => {
      const follow = main.scrollHeight - main.scrollTop - main.clientHeight < 72;
      if (!turn.answer) process.set('正在输出回答…', '回答依据当前这条记忆逐段显示。');
      turn.answer = text;
      partial.textContent = MemoryConversations.plain(text);
      if (follow) main.scrollTop = main.scrollHeight;
    });
    if (!MemoryConversations.plain(text)) throw Error('AI 暂未返回可读回答，请重试。');
    turn.answer = text;
  } catch (error) {
    turn.error = timedOut ? '等待回答超时，请重试。'
      : request.signal.aborted ? '已停止生成。' : error?.message || '暂时无法回答，请重试。';
  } finally {
    clearTimeout(timer);
    const follow = main.scrollHeight - main.scrollTop - main.clientHeight < 72;
    partial.remove();
    presentTurn(turn, question, process);
    await conversations.save(turn, true);
    active = undefined;
    updateControls();
    if (follow) main.scrollTop = main.scrollHeight;
  }
}

store.read().then(data => {
  memory = data.memories.find(item => item.id === memoryId);
  if (!memory) {
    get('dialogue-status').textContent = '这条记忆不存在或已被删除。';
    return;
  }
  get('back-detail').href = 'detail.html?id=' + encodeURIComponent(memory.id);
  get('dialogue-brand').textContent = memory.title || '未命名记忆';
  get('dialogue-title').textContent = memory.title || '未命名记忆';
  showSuggestions();
  welcome.hidden = false;
  get('dialogue-bottom').hidden = false;
  get('dialogue-status').textContent = '';
  updateControls();
}).catch(() => { get('dialogue-status').textContent = '无法读取记忆，请刷新后重试。'; });
