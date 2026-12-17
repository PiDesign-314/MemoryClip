/* Home AI suggestions: paint local cards immediately, prefer a fresh cached
   AI set, and ask the service worker for a new set when the model is enabled. */
(() => {
  const stage = document.getElementById("suggestion-stage");
  if (!stage) return;
  const greeting = document.getElementById("home-greeting");
  const source = document.getElementById("home-suggestion-source");
  const status = document.getElementById("home-suggestion-status");
  const refresh = document.getElementById("home-suggestion-refresh");
  const CACHE_MAX = 6 * 3600 * 1000;
  let current = { memories: [], collections: [], aiSettings: { enabled: false } };
  let signature = "";
  let offset = 0;
  let token = 0;
  let syncSeq = 0;
  let busy = false;
  let lastAiEnabled;

  const fan = new SuggestionFan(stage, {
    onSelect: card => {
      if (!card?.question) return;
      document.dispatchEvent(new CustomEvent("memory-ask-question", {
        detail: { question: card.question, title: card.title, memoryIds: card.memoryIds || [] }
      }));
    }
  });

  function hello() {
    const hour = new Date().getHours();
    if (hour < 6) return "夜深了";
    if (hour < 12) return "早上好";
    if (hour < 18) return "下午好";
    return "晚上好";
  }

  function setStatus(text = "", error = false) {
    status.textContent = text;
    status.classList.toggle("error", error);
    status.hidden = !text;
  }

  function setSource(kind, label) {
    source.hidden = !label;
    source.dataset.source = kind;
    source.textContent = label;
  }

  function emptyState() {
    const node = document.createElement("div");
    node.className = "home-suggestion-empty";
    node.textContent = "先夹住第一页，这里才会出现可以接着聊的话题。";
    return node;
  }

  function paint(cards, origin) {
    if (!Array.isArray(cards) || !cards.length) return;
    const memories = new Map(current.memories.map(item => [item.id, item]));
    fan.setCards(cards.map(card => ({
      ...card,
      covers: suggestionCovers(card.memoryIds, memories)
    })));
    setSource(origin === "ai" ? "ai" : "local", origin === "ai" ? "AI 挑选" : "本地挑选");
    refresh.disabled = false;
    refresh.classList.remove("is-busy");
  }

  function suggestionCovers(ids, memories) {
    const covers = [];
    for (const id of ids || []) {
      const cover = MemoryDetail.cover(memories.get(id));
      if (cover && !covers.includes(cover)) covers.push(cover);
      if (covers.length === 2) break;
    }
    return covers;
  }

  function cacheRead() {
    return extensionCall(api.storage.local.get.bind(api.storage.local), ["homeSuggestions"])
      .then(data => data?.homeSuggestions || null)
      .catch(() => null);
  }

  function cacheCards(cache, sig, settings, memories, collections) {
    if (!cache || cache.signature !== sig || !Array.isArray(cache.cards) || !cache.cards.length) return [];
    if (!Number.isFinite(Number(cache.at)) || Date.now() - Number(cache.at) > CACHE_MAX) return [];
    if (settings?.model && cache.model && cache.model !== settings.model) return [];
    return MemorySuggest.normalizeAi(cache.cards, memories, collections);
  }

  function requestAi(sig, force) {
    const mine = ++token;
    busy = true;
    setSource("loading", "AI 正在挑选");
    refresh.disabled = true;
    refresh.classList.add("is-busy");
    setStatus("");
    send({ type: "SUGGEST_MEMORY_QUESTIONS", force: Boolean(force) }).then(result => {
      if (mine !== token || signature !== sig) return;
      if (!result?.ok) throw new Error(result?.error || "AI 暂时没有返回建议。");
      const cards = MemorySuggest.normalizeAi(result.cards, current.memories, current.collections);
      if (!cards.length) throw new Error("AI 没有返回可用的建议。");
      paint(cards, "ai");
      setStatus("");
    }).catch(error => {
      if (mine !== token || signature !== sig) return;
      setSource("local", "本地挑选");
      setStatus(force
        ? "这次没能生成新的建议，先用本地推荐。可稍后再试或检查模型设置。"
        : "AI 暂时没挑成，先用本地推荐。可检查模型设置后重试。", true);
      if (force) console.warn("memory suggestions:", error?.message || error);
    }).finally(() => {
      if (mine !== token) return;
      busy = false;
      refresh.disabled = false;
      refresh.classList.remove("is-busy");
    });
  }

  async function sync(state, { force = false } = {}) {
    if (!state) return;
    current = state;
    const memories = Array.isArray(state.memories) ? state.memories : [];
    const collections = Array.isArray(state.collections) ? state.collections : [];
    const count = memories.length;
    const ai = state.aiSettings || { enabled: false };
    greeting.textContent = !count
      ? hello() + "，先夹住第一页试试。"
      : count === 1
      ? hello() + "，先聊聊你刚夹住的这一页。"
      : hello() + "，从 " + count + " 条记忆里挑了几个话题。";
    source.hidden = !count;
    refresh.hidden = !count;
    if (!count) {
      fan.clear();
      stage.replaceChildren(emptyState());
      setStatus("");
      signature = "";
      return;
    }
    const sig = MemorySuggest.signature(memories, collections);
    const aiChanged = ai.enabled !== lastAiEnabled;
    lastAiEnabled = ai.enabled;
    if (!force && sig === signature && !aiChanged) return;
    signature = sig;
    const seq = ++syncSeq;
    const local = MemorySuggest.localCards(memories, collections, { offset, limit: 4 });
    if (!force) {
      const cache = await cacheRead();
      if (seq !== syncSeq || signature !== sig) return;
      const cached = cacheCards(cache, sig, ai, memories, collections);
      if (cached.length) {
        paint(cached, "ai");
        setStatus("");
        return;
      }
    }
    paint(local, "local");
    setStatus("");
    if (ai.enabled && ai.endpoint && ai.model) {
      requestAi(sig, force);
    } else {
      setSource("local", "本地挑选");
      if (force) {
        setStatus(ai.enabled
          ? "AI 配置不完整，这一组由本地规则挑选。"
          : "AI 未启用，这一组由本地规则挑选。");
      }
    }
  }

  refresh.addEventListener("click", () => {
    if (busy) return;
    offset += 1;
    sync(current, { force: true });
  });

  globalThis.MemoryHome = { render: state => sync(state) };
})();
