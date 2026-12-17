(() => {
  const get = id => document.getElementById(id);
  const root = get("memory-chat");
  const panel = get("chat-panel");
  const reveal = get("chat-composer-reveal");
  const composer = get("chat-composer");
  const log = get("chat-log");
  const form = get("chat-form");
  const input = get("chat-question");
  const sendButton = get("chat-send");
  const stopButton = get("chat-stop");
  const dock = get("chat-dock");
  const expand = get("chat-expand");
  const launcher = get("chat-launcher");
  const pins = get("chat-pins");
  const scopeTrigger = get("chat-scope-trigger");
  const scopePanel = get("chat-scope-panel");
  const scopeOptions = get("chat-scope-options");
  const scopeStatus = get("chat-scope-status");
  const wide = matchMedia("(min-width: 800px)");
  const viewport = window.visualViewport;
  const intro = element("p", "chat-intro", "试试问「我最近收藏了什么？」");
  const threads = new Map();
  const pinned = new Map();
  const scopeIds = new Set();
  let scopeCloseTimer;
  let controller;
  log.append(intro);
  panel.inert = true;
  reveal.inert = true;
  syncExpand();

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function scrollLog() {
    log.scrollTop = log.scrollHeight;
  }

  function collectionName(id) {
    if (id === "all") return "全部记忆";
    if (id === "unfiled") return "未分类";
    return state.collections.find(item => item.id === id)?.name || "已删除合集";
  }

  function collectionColor(id) {
    if (id === "unfiled") return "#c3c6d1";
    return state.collections.find(item => item.id === id)?.color || "#8d94c8";
  }

  function collectionCount(id) {
    return state.memories.filter(memory => memoryInCollection(memory, id)).length;
  }

  function scopeSelection() {
    return scopeIds.size ? [...scopeIds] : ["all"];
  }

  function scopeIsAll(scope) {
    return !Array.isArray(scope) || !scope.length || scope.includes("all");
  }

  function scopeDetail() {
    const names = [...scopeIds].map(collectionName);
    const list = names.length > 3
      ? names.slice(0, 3).join("、") + " 等 " + names.length + " 个记忆夹"
      : names.join("、");
    return "本次对话参考：" + (list || "全部记忆（默认）");
  }

  function announceScope(prefix) {
    scopeStatus.textContent = (prefix ? prefix + "，" : "") + scopeDetail();
  }

  function scopeCheck() {
    return element("span", "chat-scope-check");
  }

  function scopeRow(id, count) {
    const row = element("button", "chat-scope-option");
    row.type = "button";
    row.dataset.scope = id;
    row.setAttribute("aria-pressed", String(scopeIds.has(id)));
    const dot = element("span", "chat-scope-option-dot");
    dot.style.background = collectionColor(id);
    row.append(dot,
      element("span", "chat-scope-option-name", collectionName(id)),
      element("span", "chat-scope-option-count", String(count)),
      scopeCheck());
    return row;
  }

  function renderScopeOptions() {
    const rows = [];
    const all = element("button", "chat-scope-option chat-scope-option-all");
    all.type = "button";
    all.dataset.scope = "all";
    all.setAttribute("aria-pressed", String(!scopeIds.size));
    all.append(
      element("span", "chat-scope-option-dot"),
      element("span", "chat-scope-option-name", "全部记忆"),
      element("span", "chat-scope-option-count", String(collectionCount("all"))),
      scopeCheck());
    rows.push(all);
    const entries = [
      ...state.collections.map(item => item.id),
      ...(collectionCount("unfiled") ? ["unfiled"] : [])
    ];
    if (entries.length) rows.push(element("div", "chat-scope-divider"));
    for (const id of entries) rows.push(scopeRow(id, collectionCount(id)));
    scopeOptions.replaceChildren(...rows);
  }

  function refreshScopeUI() {
    for (const id of [...scopeIds]) {
      if (id !== "unfiled" && !state.collections.some(item => item.id === id)) scopeIds.delete(id);
    }
    const activeScope = scopePanel.contains(document.activeElement) ? document.activeElement.dataset.scope : "";
    renderScopeOptions();
    if (activeScope) {
      [...scopeOptions.querySelectorAll(".chat-scope-option")]
        .find(row => row.dataset.scope === activeScope)?.focus({ preventScroll: true });
    }
    const count = scopeIds.size;
    scopeTrigger.classList.toggle("has-scope", count > 0);
    scopeTrigger.setAttribute("aria-label", count ? "添加记忆夹，已选 " + count + " 个" : "添加记忆夹");
    scopeTrigger.title = count ? "添加记忆夹（已选 " + count + " 个）" : "添加记忆夹";
    input.placeholder = count ? "问问 " + count + " 个记忆夹…" : "问问记忆夹…";
    scopePanel.setAttribute("aria-label", "添加记忆夹，" + scopeDetail());
    if (scopePanel.dataset.open === "true") positionScopePanel();
  }

  function positionScopePanel() {
    if (scopePanel.dataset.open !== "true" || scopePanel.hidden) return;
    const rootRect = root.getBoundingClientRect();
    const triggerRect = scopeTrigger.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = window.visualViewport?.height || window.innerHeight;
    const pad = 12;
    const gap = 8;
    // Keep the popover inside the viewport; prefer opening above, but flip
    // below when the trigger is too close to the top edge.
    const width = Math.max(180, Math.min(300, viewportWidth - pad * 2));
    scopePanel.style.width = width + "px";
    const left = Math.min(Math.max(triggerRect.left, pad), viewportWidth - width - pad);
    scopePanel.style.left = (left - rootRect.left) + "px";
    const contentHeight = scopeOptions.scrollHeight + 10;
    const above = triggerRect.top - pad;
    const below = viewportHeight - triggerRect.bottom - pad;
    const desired = Math.min(contentHeight, 290);
    const up = above >= desired || above >= below;
    const available = (up ? above : below) - gap;
    const max = Math.min(290, Math.max(72, available));
    scopePanel.style.setProperty("--scope-max", Math.max(62, max - 10) + "px");
    scopePanel.style.bottom = up ? (rootRect.bottom - triggerRect.top + gap) + "px" : "auto";
    scopePanel.style.top = up ? "auto" : (triggerRect.bottom - rootRect.top + gap) + "px";
    scopePanel.dataset.side = up ? "above" : "below";
    const caret = Math.max(16, Math.min(width - 16, triggerRect.left + triggerRect.width / 2 - left));
    scopePanel.style.setProperty("--scope-caret", caret + "px");
  }

  function setScopePanel(open, { focusTrigger = false } = {}) {
    const current = scopePanel.dataset.open === "true";
    if (open === current) {
      if (focusTrigger) scopeTrigger.focus({ preventScroll: true });
      return;
    }
    clearTimeout(scopeCloseTimer);
    scopePanel.dataset.open = String(open);
    scopeTrigger.setAttribute("aria-expanded", String(open));
    if (open) {
      scopePanel.hidden = false;
      scopePanel.inert = false;
      refreshScopeUI();
      positionScopePanel();
      const selected = scopeOptions.querySelector('[aria-pressed="true"]');
      (selected || scopeOptions.querySelector(".chat-scope-option"))?.focus({ preventScroll: true });
      requestAnimationFrame(() => {
        if (scopePanel.dataset.open === "true") scopePanel.classList.add("is-open");
      });
    } else {
      scopePanel.classList.remove("is-open");
      scopePanel.inert = true;
      scopeCloseTimer = setTimeout(() => { scopePanel.hidden = true; }, 170);
      if (focusTrigger) scopeTrigger.focus({ preventScroll: true });
    }
  }

  function toggleScopePanel() {
    const open = scopePanel.dataset.open === "true";
    setScopePanel(!open, { focusTrigger: open });
  }

  function setView(view) {
    const collapsed = view === "collapsed";
    const docked = view === "docked";
    const showsPanel = view === "open" || docked;
    const changed = root.dataset.view !== view;
    root.dataset.view = view;
    document.body.classList.toggle("chat-docked", docked);
    panel.hidden = !showsPanel;
    panel.inert = !showsPanel;
    reveal.inert = collapsed;
    launcher.setAttribute("aria-expanded", String(!collapsed));
    expand.setAttribute("aria-expanded", String(showsPanel));
    syncExpand();
    dock.setAttribute("aria-pressed", String(docked));
    dock.title = docked ? "移回中央" : "移至右侧";
    dock.setAttribute("aria-label", dock.title);
    if (changed) setScopePanel(false);
    if (showsPanel) requestAnimationFrame(scrollLog);
  }

  function syncExpand() {
    const showsPanel = root.dataset.view === "open" || root.dataset.view === "docked";
    expand.hidden = showsPanel || !log.querySelector(".chat-question");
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
    syncExpand();
    for (const button of log.querySelectorAll(".chat-retry")) button.disabled = busy;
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
      retry.addEventListener("click", () => requestReply(turn, block));
      block.append(" ", retry);
    }
    after.after(block);
  }

  function submit(question) {
    if (!question || controller) return;
    input.value = "";
    if (root.dataset.view !== "open" && root.dataset.view !== "docked") setView("open");
    setScopePanel(false);
    intro.remove();
    const bubble = element("p", "chat-question", question);
    log.append(bubble);
    syncExpand();
    requestReply({ question, bubble, scope: scopeSelection(), references: [...pinned.keys()] });
  }

  function askInBackground(service, args, signal) {
    const requestId = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const cancel = () => {
        send({ type: "CANCEL_MEMORY_AI", requestId }).catch(() => {});
        reject(signal.reason);
      };
      if (signal.aborted) { reject(signal.reason); return; }
      signal.addEventListener("abort", cancel, { once: true });
      send({ type: "ASK_MEMORY_AI", requestId, service, ...args }).then(result => {
        if (result?.ok) resolve(result.text);
        else reject(new Error(result?.error || "AI 请求中断，请重试。"));
      }, () => reject(new Error("扩展后台请求中断，请重试。")))
        .finally(() => signal.removeEventListener("abort", cancel));
    });
  }

  async function requestReply(turn, previousNotice) {
    if (controller) return;
    previousNotice?.remove();
    const { question, scope, references, bubble } = turn;
    const service = MemoryChatServices.selected();
    const localAssistant = service === "codex" || service === "deepseek-harness";
    const request = new AbortController();
    controller = request;
    const pending = element("p", "chat-pending", "正在查找相关记忆…");
    bubble.after(pending);
    updateControls();
    scrollLog();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      request.abort();
    }, localAssistant ? 115000 : 60000);
    try {
      const data = await extensionCall(api.storage.local.get.bind(api.storage.local),
        ["memories", "collections", "aiSettings", "chatServices"]);
      if (request.signal.aborted) return;
      const settings = MemoryChatServices.resolve(service, data);
      const key = JSON.stringify([scope, service, settings?.endpoint, settings?.model]);
      const thread = threads.get(key) || { history: [], recent: [] };
      const { history } = thread;
      const previous = history.at(-2)?.content || "";
      const context = MemoryChat.prepare({
        memories: data.memories || [], collections: data.collections || []
      }, question, previous, references, thread.recent, scope);
      if (!context.sources.length) {
        notice(pending, scopeIsAll(scope) ? "记忆夹里还没有可参考的记忆。先保存一条网页或截图，再来提问。"
          : "所选合集里还没有记忆。可以换一个合集，或选择「全部记忆」再提问。");
        return;
      }
      if (!settings?.endpoint || !settings?.model) throw new Error("请先填写 AI 服务地址和模型名称。");
      const endpoint = aiEndpoint(settings.endpoint);
      pending.textContent = "正在根据记忆生成回答…";
      // Local assistants can wait longer than an extension worker's fetch lifecycle.
      const text = aiLoopback(endpoint)
        ? await MemoryChat.ask({ settings, question, history, context, signal: request.signal })
        : await askInBackground(service, { endpoint: settings.endpoint, model: settings.model, question, history, context }, request.signal);
      if (request.signal.aborted) return;
      thread.recent = renderReply(text, context.sources, pending);
      history.push({ role: "user", content: question }, {
        role: "assistant", content: text.replace(/\[\[\d+\]\]/g, "").slice(0, 2500)
      });
      if (history.length > 8) history.splice(0, 2);
      threads.set(key, thread);
    } catch (error) {
      if (!request.signal.aborted) {
        let message = error.message || "AI 请求中断，请重试。";
        if (localAssistant && /^无法连接本机服务/.test(message)) {
          message = "无法连接本机助手服务（127.0.0.1:18731）。请先在本机启动 tools/chat_bridge.py（或双击 tools/start_chat_bridge.bat），并确保已登录 Codex 或 DSH（无需填写 API Key）。";
        } else if (localAssistant && /HTTP 401\b/.test(message)) {
          message = "本机连接令牌无效，请在「管理对话服务」中更新或清空。";
        } else if (localAssistant && /HTTP 502\b/.test(message)) {
          message = "本机助手未返回结果，请检查本机 Codex 或 DSH 的安装与登录状态。";
        }
        notice(pending, message, service === "default", turn);
      }
    } finally {
      clearTimeout(timer);
      if (request.signal.aborted) notice(pending, timedOut ? "等待 AI 回复超时，请重试。" : "已停止生成。", false, turn);
      pending.remove();
      controller = undefined;
      updateControls();
      scrollLog();
    }
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    submit(input.value.trim());
  });
  launcher.addEventListener("click", () => {
    setView("compose");
    input.focus({ preventScroll: true });
  });
  scopeTrigger.addEventListener("click", toggleScopePanel);
  get("chat-service-trigger").addEventListener("click", () => setScopePanel(false));
  scopeOptions.addEventListener("click", event => {
    const row = event.target.closest(".chat-scope-option");
    if (!row) return;
    const id = row.dataset.scope;
    if (id === "all") {
      if (!scopeIds.size) return;
      scopeIds.clear();
      refreshScopeUI();
      announceScope("已恢复全部记忆");
      return;
    }
    if (scopeIds.has(id)) scopeIds.delete(id);
    else scopeIds.add(id);
    refreshScopeUI();
    announceScope(scopeIds.size ? "已选择 " + scopeIds.size + " 个记忆夹" : "已取消全部记忆夹");
  });
  scopePanel.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setScopePanel(false, { focusTrigger: true });
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const rows = [...scopeOptions.querySelectorAll(".chat-scope-option")];
    if (!rows.length) return;
    event.preventDefault();
    const index = rows.indexOf(document.activeElement);
    const next = event.key === "Home" ? 0 : event.key === "End" ? rows.length - 1
      : event.key === "ArrowDown" ? (index < 0 ? 0 : (index + 1) % rows.length)
      : (index <= 0 ? rows.length - 1 : index - 1);
    rows[next]?.focus();
  });
  document.addEventListener("pointerdown", event => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (target.closest(".popup-listbox, #chat-service-dialog")) return;
    // Outside the whole dialog: collapse the bar. Inside the dialog but
    // outside the picker: dismiss only the picker. Clicks inside the picker
    // (or on its trigger) never collapse the bar.
    if (!root.contains(target)) {
      if (root.dataset.view !== "collapsed") setView("collapsed");
      else if (scopePanel.dataset.open === "true") setScopePanel(false);
      return;
    }
    if (scopePanel.dataset.open !== "true") return;
    if (scopePanel.contains(target) || scopeTrigger.contains(target)) return;
    setScopePanel(false);
  });
  document.addEventListener("memory-library-scope", refreshScopeUI);
  window.addEventListener("resize", positionScopePanel);
  viewport?.addEventListener("resize", positionScopePanel);
  viewport?.addEventListener("scroll", positionScopePanel);
  refreshScopeUI();
  announceScope();
  document.addEventListener("dragend", () => {
    root.classList.remove("chat-drag-over");
  });
  root.addEventListener("dragover", event => {
    if (!draggedMemory(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    root.classList.add("chat-drag-over");
  });
  root.addEventListener("dragleave", event => {
    if (!root.contains(event.relatedTarget)) root.classList.remove("chat-drag-over");
  });
  root.addEventListener("drop", event => {
    const id = draggedMemory(event, true);
    if (!id) return;
    event.preventDefault();
    attach([id]);
    finishMemoryDrag();
    root.classList.remove("chat-drag-over");
  });
  get("batch-chat").addEventListener("click", () => {
    attach(selected);
    setSelecting(false);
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
  expand.addEventListener("click", () => {
    setView("open");
    input.focus();
  });
  get("chat-collapse").addEventListener("click", () => {
    setView("collapsed");
    launcher.focus();
  });
  dock.addEventListener("click", () => setView(root.dataset.view === "docked" ? "open" : "docked"));
  wide.addEventListener("change", () => {
    if (!wide.matches && root.dataset.view === "docked") setView("open");
  });
  function askSuggested(question, memoryIds = []) {
    if (!question || controller) return;
    if (selecting) setSelecting(false);
    const ids = Array.isArray(memoryIds) ? memoryIds.filter(id => state.memories.some(memory => memory.id === id)) : [];
    if (ids.length) attach(ids.slice(0, 5));
    setView("open");
    submit(question);
    input.focus({ preventScroll: true });
  }
  globalThis.MemoryChatUI = { ask: askSuggested };
  document.addEventListener("memory-ask-question", event => {
    const detail = event.detail;
    askSuggested(typeof detail === "string" ? detail : detail?.question, detail?.memoryIds);
  });
  root.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    if (scopePanel.dataset.open === "true") {
      setScopePanel(false, { focusTrigger: true });
      return;
    }
    if (root.dataset.view !== "collapsed") get("chat-collapse").click();
  });
})();
