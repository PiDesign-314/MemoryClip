(() => {
  const get = id => document.getElementById(id);
  const root = get("memory-chat");
  const panel = get("chat-panel");
  const log = get("chat-log");
  const form = get("chat-form");
  const input = get("chat-question");
  const sendButton = get("chat-send");
  const stopButton = get("chat-stop");
  const expand = get("chat-expand");
  const pins = get("chat-pins");
  const collectionPicker = get("chat-collection");
  const collectionMenu = MemoryListbox.attach(collectionPicker, get("chat-collection-trigger"));
  const scopeLabel = get("chat-scope");
  const viewport = window.visualViewport;
  const intro = element("p", "chat-intro", "试试问「我最近收藏了什么？」");
  const threads = new Map();
  const pinned = new Map();
  let libraryScope = selectedCollection;
  let controller;
  log.append(intro);
  panel.inert = true;
  const conversations = MemoryConversations.mount({
    space: "library", historyButton: get("chat-history"), newButton: get("chat-new"),
    isBusy: () => Boolean(controller), isStarted: () => Boolean(log.querySelector(".chat-question")),
    onOpen: restoreConversation, onNew: startConversation,
    report: text => { log.append(element("p", "chat-notice", text)); scrollLog(); }
  });

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function scrollLog() {
    log.scrollTop = log.scrollHeight;
  }

  function setView(view) {
    const closed = view === "collapsed";
    root.dataset.view = view;
    expand.hidden = !closed;
    form.hidden = closed;
    panel.hidden = closed;
    panel.inert = closed;
    expand.setAttribute("aria-expanded", String(!closed));
    scrollLog();
  }

  function refreshScope() {
    const current = selectedCollection;
    const choice = current === libraryScope ? collectionPicker.value : "";
    libraryScope = current;
    const entries = [new Option("跟随当前合集", ""), new Option("全部记忆", "all"),
      new Option("未分类", "unfiled"), ...state.collections.map(item => new Option(item.name, item.id))];
    collectionPicker.replaceChildren(...entries);
    collectionPicker.value = entries.some(option => option.value === choice) ? choice : "";
    collectionMenu.sync();
    const scope = collectionPicker.value || current;
    const name = entries.find(option => option.value === scope)?.textContent || "全部记忆";
    scopeLabel.hidden = scope === "all" && !collectionPicker.value;
    scopeLabel.textContent = "范围 " + name;
    input.placeholder = scope === "all" ? "问问记忆夹…" : "问问这个合集…";
    for (const id of pinned.keys()) {
      if (!state.memories.some(memory => memory.id === id)) pinned.delete(id);
    }
    refreshPins();
  }

  function attach(ids) {
    let overflow = false;
    for (const id of ids) {
      const memory = state.memories.find(item => item.id === id);
      if (!memory || pinned.has(id)) continue;
      if (pinned.size >= 5) { overflow = true; break; }
      pinned.set(id, { id, title: memory.title || "未命名记忆" });
    }
    refreshPins();
    if (overflow) showStatus("最多可加入 5 条记忆。");
  }

  function updateControls() {
    const busy = Boolean(controller);
    sendButton.disabled = busy || !input.value.trim();
    sendButton.hidden = busy;
    stopButton.hidden = !busy;
    for (const button of log.querySelectorAll(".chat-retry")) button.disabled = busy;
    conversations.update();
  }

  function fitKeyboard() {
    const inset = viewport && viewport.scale === 1 && document.activeElement === input
      ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
      : 0;
    root.style.setProperty("--chat-keyboard", Math.round(inset) + "px");
  }

  function sourceLink(source, label, className) {
    const link = element("a", className, label);
    link.href = "detail.html?id=" + encodeURIComponent(source.id);
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return link;
  }

  function refreshPins() {
    pins.replaceChildren();
    pins.hidden = !pinned.size;
    for (const source of pinned.values()) {
      const button = element("button", "chat-pin", source.title + " ×");
      button.type = "button";
      button.setAttribute("aria-label", "取消固定 " + source.title);
      button.addEventListener("click", () => {
        pinned.delete(source.id);
        refreshPins();
        input.focus();
      });
      pins.append(button);
    }
    for (const button of log.querySelectorAll("[data-pin]")) {
      const active = pinned.has(button.dataset.pin);
      button.textContent = active ? "取消固定" : "固定";
      button.setAttribute("aria-pressed", String(active));
      button.disabled = !active && pinned.size >= 5;
      button.title = button.disabled ? "最多固定 5 条记忆" : "";
    }
  }

  function addInline(parent, text, byNumber, cited) {
    const parts = /\[\[(\d{1,5})\]\]|\*\*([^*\n]+)\*\*/g;
    let offset = 0;
    for (const match of text.matchAll(parts)) {
      parent.append(text.slice(offset, match.index));
      if (match[2]) {
        const bold = element("strong");
        addInline(bold, match[2], byNumber, cited);
        parent.append(bold);
      } else {
        const source = byNumber.get(Number(match[1]));
        if (source) {
          cited.add(source.number);
          const link = sourceLink(source, String(source.number), "chat-inline-citation");
          link.title = source.title;
          link.setAttribute("aria-label", "引用 " + source.number + "，" + source.title + "，在新标签页打开");
          parent.append(link);
        }
      }
      offset = match.index + match[0].length;
    }
    parent.append(text.slice(offset));
  }

  function renderReply(text, sources, after) {
    const reply = element("article", "chat-reply");
    reply.setAttribute("aria-label", "AI 回答");
    const byNumber = new Map(sources.map(source => [source.number, source]));
    const cited = new Set();
    let list;
    for (const raw of text.split("\n")) {
      const line = raw.trim();
      const bullet = line.match(/^([-*+]\s+|\d+[.)]\s+)(.+)/);
      if (bullet) {
        const type = /^\d/.test(bullet[1]) ? "ol" : "ul";
        if (list?.localName !== type) {
          list = element(type);
          reply.append(list);
        }
        const item = element("li");
        addInline(item, bullet[2], byNumber, cited);
        list.append(item);
        continue;
      }
      list = undefined;
      if (!line) continue;
      const heading = line.match(/^(#{1,6})\s+(.+)/);
      const block = element(heading ? (heading[1].length <= 2 ? "h3" : "h4") : "p");
      addInline(block, heading ? heading[2] : line, byNumber, cited);
      reply.append(block);
    }
    const references = cited.size ? sources.filter(source => cited.has(source.number)) : sources;
    const actions = element("div", "chat-answer-actions");
    const details = element("details", "chat-references");
    details.append(element("summary", "", (cited.size ? "引用记忆" : "本轮参考") + " · " + references.length + " 条"));
    const sourceList = element("div", "chat-source-list");
    for (const source of references) {
      const row = element("div", "chat-source");
      const label = "[" + source.number + "] " + source.title;
      const link = sourceLink(source, label, "chat-source-title");
      link.title = source.site;
      const pin = element("button", "chat-text-button", "固定");
      pin.type = "button";
      pin.dataset.pin = source.id;
      pin.addEventListener("click", () => {
        if (pinned.has(source.id)) pinned.delete(source.id);
        else if (pinned.size < 5) pinned.set(source.id, source);
        refreshPins();
      });
      row.append(link, pin);
      sourceList.append(row);
    }
    details.append(sourceList);
    const copy = element("button", "chat-text-button", "复制回答");
    copy.type = "button";
    copy.addEventListener("click", async () => {
      const clean = text.replace(/\[\[(\d{1,5})\]\]/g,
        (_, number) => byNumber.has(Number(number)) ? "[" + Number(number) + "]" : "");
      const appendix = references.map(source => "[" + source.number + "] " + source.title).join("\n");
      try {
        await navigator.clipboard.writeText(clean + "\n\n" + (cited.size ? "引用记忆" : "本轮参考") + "\n" + appendix);
        copy.textContent = "已复制";
      } catch {
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(reply);
        selection.removeAllRanges();
        selection.addRange(range);
        copy.textContent = "已选中，可手动复制";
      }
    });
    actions.append(details, copy);
    reply.append(actions);
    after.after(reply);
    refreshPins();
    return references.map(source => source.id);
  }

  function notice(after, message, settingsLink = false, turn = null) {
    const block = element("p", "chat-notice", message);
    if (settingsLink) {
      const link = element("a", "", "打开模型设置");
      link.href = "settings.html#model";
      link.target = "_blank";
      link.rel = "noopener";
      block.append(" ", link);
    }
    if (turn) {
      const retry = element("button", "chat-text-button chat-retry", "重试");
      retry.type = "button";
      retry.addEventListener("click", () => {
        const bubble = block.closest(".chat-turn").querySelector(".chat-question");
        requestReply(turn, bubble);
      });
      block.append(" ", retry);
    }
    after.after(block);
  }

  function addTurn(question) {
    const entry = element("section", "chat-turn");
    const bubble = element("p", "chat-question", question);
    bubble.setAttribute("aria-label", "你的问题");
    entry.append(bubble);
    log.append(entry);
    return bubble;
  }

  function clearConversation() {
    log.replaceChildren();
    input.value = "";
    threads.clear();
    pinned.clear();
  }

  function startConversation() {
    clearConversation();
    log.append(intro);
    refreshPins();
    updateControls();
    input.focus();
  }

  function restoreConversation(turns) {
    clearConversation();
    const last = turns.at(-1);
    collectionPicker.value = [...collectionPicker.options].some(option => option.value === last.scope) ? last.scope : "";
    attach(last.references || []);
    refreshScope();
    for (const turn of turns) presentTurn(turn, addTurn(turn.question));
    updateControls();
    scrollLog();
  }

  function presentTurn(turn, bubble, process = MemoryConversations.showProcess(bubble)) {
    const showProgress = Boolean(turn.sourceCount);
    process.finish(turn);
    let after = showProgress ? process.element : bubble;
    if (turn.answer && !turn.error) {
      const recent = renderReply(turn.answer, turn.sources || [], after);
      const thread = threads.get(turn.thread) || { history: [], recent: [] };
      thread.recent = recent;
      thread.history.push({ role: "user", content: turn.question }, {
        role: "assistant", content: MemoryConversations.plain(turn.answer).slice(0, 2500)
      });
      thread.history = thread.history.slice(-8);
      threads.set(turn.thread, thread);
      return;
    }
    if (turn.answer) {
      const partial = element("p", "chat-partial", MemoryConversations.plain(turn.answer));
      after.after(partial);
      after = partial;
    }
    notice(after, turn.error || "回答已中断，可以重试。", turn.settingsLink, turn);
  }

  function submit(question) {
    if (!question || controller) return;
    input.value = "";
    if (root.dataset.view === "collapsed") setView("open");
    intro.remove();
    const scope = collectionPicker.value || selectedCollection;
    const scopeLabel = [...collectionPicker.options].find(option => option.value === scope)?.textContent || "全部记忆";
    requestReply(conversations.turn({ question, scope, scopeLabel, references: [...pinned.keys()] }), addTurn(question));
  }

  async function requestReply(turn, bubble) {
    if (controller) return;
    bubble.parentNode.replaceChildren(bubble);
    const { question, scope, references } = turn;
    turn = { ...turn, answer: "", error: "", elapsed: null, sourceCount: 0, outsideCount: 0, sources: [], settingsLink: false };
    const service = MemoryChatServices.selected();
    const request = new AbortController();
    controller = request;
    const process = MemoryConversations.showProcess(bubble);
    const partial = element("p", "chat-partial");
    partial.setAttribute("aria-live", "off");
    process.element.after(partial);
    updateControls();
    scrollLog();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      request.abort();
    }, 60000);
    try {
      await conversations.save(turn);
      const [libraryData, services] = await Promise.all([
        store.read(), extensionCall(api.storage.local.get.bind(api.storage.local), ["chatServices"])
      ]);
      const data = { ...libraryData, ...services };
      if (request.signal.aborted) return;
      const settings = MemoryChatServices.resolve(service, data);
      const endpoint = settings?.endpoint && aiEndpoint(settings.endpoint);
      // Keep threads separate across server changes without saving the URL in history.
      const digest = endpoint && await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint.href));
      const key = JSON.stringify([scope, service, digest && Array.from(new Uint8Array(digest)), settings?.model]);
      turn.thread = key;
      const thread = threads.get(key) || { history: [], recent: [] };
      const { history } = thread;
      const previous = history.at(-2)?.content || "";
      const context = MemoryChat.prepare({
        memories: data.memories || [], collections: data.collections || []
      }, question, previous, references, thread.recent, scope);
      if (!context.sources.length) {
        throw new Error(scope === "all" ? "记忆夹里还没有可参考的记忆。先保存一条网页或截图，再来提问。"
          : "当前合集没有记忆。可选择别的合集，或加入一条记忆再提问。");
      }
      turn.sourceCount = context.sources.length;
      turn.outsideCount = context.sources.filter(source => source.范围外补充).length;
      turn.sources = context.sources.map(({ id, number, title, site }) => ({ id, number, title, site }));
      if (!settings?.endpoint || !settings?.model) throw new Error("请先填写 AI 服务地址和模型名称。");
      process.set("正在根据记忆准备回答…", "已按问题检索标题、标签、摘要和正文，共选取 " + turn.sourceCount + " 条记忆。");
      const onText = text => {
        const follow = log.scrollHeight - log.scrollTop - log.clientHeight < 72;
        if (!turn.answer) process.set("正在输出回答…", "已选取 " + turn.sourceCount + " 条记忆，回答将逐段显示。");
        turn.answer = text;
        partial.textContent = MemoryConversations.plain(text);
        if (follow) scrollLog();
      };
      // Local assistants can wait longer than an extension worker's fetch lifecycle.
      const text = aiLoopback(endpoint)
        ? await MemoryChat.ask({ settings, question, history, context, signal: request.signal, onText })
        : await MemoryChat.askInBackground(service, { endpoint: settings.endpoint, model: settings.model, question, history, context }, request.signal, onText);
      if (!request.signal.aborted) turn.answer = text;
    } catch (error) {
      if (!request.signal.aborted) {
        turn.error = error.message || "AI 请求中断，请重试。";
        turn.settingsLink = service === "default" && !turn.answer && !/没有/.test(turn.error);
      }
    } finally {
      clearTimeout(timer);
      if (request.signal.aborted) turn.error = timedOut ? "等待 AI 回复超时，请重试。" : "已停止生成。";
      const follow = log.scrollHeight - log.scrollTop - log.clientHeight < 72;
      partial.remove();
      presentTurn(turn, bubble, process);
      await conversations.save(turn, true);
      controller = undefined;
      updateControls();
      if (follow) scrollLog();
    }
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    submit(input.value.trim());
  });
  collectionPicker.addEventListener("change", refreshScope);
  document.addEventListener("memory-library-scope", refreshScope);
  document.addEventListener("memory-suggest-question", event => {
    if (selecting) setSelecting(false);
    setView("open");
    if (!input.value.trim()) input.value = event.detail;
    updateControls();
    input.focus();
  });
  refreshScope();
  updateControls();
  get("batch-chat").addEventListener("click", () => {
    attach(selected);
    setSelecting(false);
    if (root.dataset.view === "collapsed") setView("open");
    log.focus({ preventScroll: true });
  });
  input.addEventListener("input", updateControls);
  input.addEventListener("focus", fitKeyboard);
  input.addEventListener("blur", fitKeyboard);
  viewport?.addEventListener("resize", fitKeyboard);
  viewport?.addEventListener("scroll", fitKeyboard);
  input.addEventListener("keydown", event => {
    if (event.key !== "Enter" || event.shiftKey || event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    submit(input.value.trim());
  });
  stopButton.addEventListener("click", () => controller?.abort());
  window.addEventListener("pagehide", () => controller?.abort());
  expand.addEventListener("click", () => {
    setView("open");
    input.focus();
  });
  get("chat-collapse").addEventListener("click", () => {
    setView("collapsed");
    expand.focus();
  });
  root.addEventListener("keydown", event => {
    if (event.key === "Escape" && root.dataset.view !== "collapsed") get("chat-collapse").click();
  });
  function askSuggested(question, memoryIds = []) {
    if (!question || controller) return;
    if (selecting) setSelecting(false);
    const ids = Array.isArray(memoryIds) ? memoryIds.filter(id => state.memories.some(memory => memory.id === id)) : [];
    if (ids.length) attach(ids.slice(0, 5));
    setView("open");
    submit(question);
  }
  globalThis.MemoryChatUI = { ask: askSuggested };
  document.addEventListener("memory-ask-question", event => {
    const detail = event.detail;
    askSuggested(typeof detail === "string" ? detail : detail?.question, detail?.memoryIds);
  });
})();
