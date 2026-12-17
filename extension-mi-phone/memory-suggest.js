/* Home suggestion cards: local heuristics, AI result validation and a stable
   content signature shared by the library page and the service worker. */
(() => {
  const KIND = {
    recent: { label: "刚夹的", accent: "blue" },
    digest: { label: "串起来", accent: "green" },
    guess: { label: "猜你想问", accent: "orange" },
    resurface: { label: "再看一眼", accent: "purple" }
  };
  const LIMIT = 4;
  const MAX_TEXT = 160;

  function line(value, limit = MAX_TEXT) {
    return String(value ?? "")
      .replace(/[\u0000-\u001f\u007f-\u009f]/g, " ")
      .replace(/\s+/g, " ")
      .replace(/^[-*•\d.、)\s]+/, "")
      .trim()
      .slice(0, limit);
  }

  function stripMarkdown(value) {
    return String(value ?? "").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/`([^`]+)`/g, "$1");
  }

  function shortTitle(value, limit = 26) {
    let title = line(value, 90)
      .replace(/\s*[-|–—]\s*(?:知乎|哔哩哔哩|bilibili|小红书|抖音|微博|CSDN|React Bits).*$/i, "")
      .replace(/\s*[-|–—]\s*[^-|–—]{1,18}$/i, "")
      .trim();
    if (!title) title = "未命名记忆";
    return title.length > limit ? title.slice(0, limit - 1) + "…" : title;
  }

  function timeOf(memory) {
    return Date.parse(memory?.createdAt) || 0;
  }

  function dayStart(value) {
    const date = new Date(value);
    return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  }

  function relativeDay(value, now) {
    const at = typeof value === "number" ? value : Date.parse(value);
    if (!at) return "最近";
    const days = Math.round((dayStart(now) - dayStart(at)) / 86400000);
    if (days <= 0) return "今天";
    if (days === 1) return "昨天";
    if (days < 7) return days + " 天前";
    const date = new Date(at);
    return (date.getMonth() + 1) + " 月 " + date.getDate() + " 日";
  }

  function tagsOf(memory) {
    const raw = Array.isArray(memory?.tags) ? memory.tags : typeof memory?.tags === "string" ? memory.tags.split(/[,，、#\s]+/) : [];
    return raw.map(tag => line(tag, 18)).filter(Boolean).slice(0, 6);
  }

  function collectionMap(collections) {
    return new Map((Array.isArray(collections) ? collections : [])
      .filter(item => item && typeof item.id === "string" && typeof item.name === "string")
      .map(item => [item.id, line(item.name, 36)]));
  }

  function collectionsOf(memory, names) {
    const ids = Array.isArray(memory?.collectionIds) ? memory.collectionIds : [];
    return ids.map(id => names.get(id)).filter(Boolean);
  }

  function summaryOf(memory) {
    const value = line(memory?.summary || memory?.note || memory?.content, 220);
    if (value) return value;
    const points = Array.isArray(memory?.points) ? memory.points.map(point => line(point, 80)).filter(Boolean) : [];
    return points.slice(0, 3).join("；");
  }

  function siteOf(memory) {
    const saved = line(memory?.site, 60);
    if (saved) return saved;
    try { return new URL(memory?.url || "").hostname.replace(/^www\./, ""); }
    catch { return ""; }
  }

  function hash(value) {
    let out = 2166136261;
    for (let i = 0; i < value.length; i++) {
      out ^= value.charCodeAt(i);
      out = Math.imul(out, 16777619);
    }
    return (out >>> 0).toString(36);
  }

  function signature(memories, collections) {
    const pool = (Array.isArray(memories) ? memories : []).filter(memory => memory && typeof memory.id === "string");
    const groups = (Array.isArray(collections) ? collections : []).filter(item => item && item.id);
    const body = pool.map(memory => [
      memory.id,
      memory.createdAt || "",
      memory.updatedAt || "",
      memory.title || "",
      (Array.isArray(memory.collectionIds) ? memory.collectionIds : []).join(".")
    ].join("~")).join("|") + "#" + groups.map(item => item.id + "~" + (item.name || "")).join("|");
    return pool.length + "-" + hash(body);
  }

  function compact(memories, collections, limit = 36) {
    const names = collectionMap(collections);
    return (Array.isArray(memories) ? memories : [])
      .filter(memory => memory && typeof memory.id === "string")
      .sort((a, b) => timeOf(b) - timeOf(a))
      .slice(0, limit)
      .map(memory => ({
        id: memory.id,
        title: line(memory.title || "未命名记忆", 60),
        tags: tagsOf(memory).slice(0, 4),
        collection: collectionsOf(memory, names)[0] || "",
        date: String(memory.createdAt || "").slice(0, 10),
        site: siteOf(memory),
        summary: summaryOf(memory).slice(0, 150),
        points: (Array.isArray(memory.points) ? memory.points : []).map(point => line(point, 70)).filter(Boolean).slice(0, 3)
      }));
  }

  function cleanCard(item, allowedIds) {
    if (!item || typeof item !== "object") return null;
    const kind = Object.hasOwn(KIND, item.kind) ? item.kind : "guess";
    const title = line(stripMarkdown(item.title), 72);
    const question = line(stripMarkdown(item.question || item.title), 180);
    if (!title || title.length < 5 || !question || question.length < 5) return null;
    const ids = [...new Set((Array.isArray(item.memoryIds) ? item.memoryIds : [])
      .filter(id => typeof id === "string" && allowedIds.has(id)))].slice(0, 8);
    if (!ids.length) return null;
    const reason = line(item.reason, 48) || (ids.length > 1 ? "跨 " + ids.length + " 条记忆" : "基于 1 条记忆");
    const label = line(item.label, 8) || KIND[kind].label;
    return {
      id: kind + ":" + ids.join("."),
      kind,
      label,
      accent: KIND[kind].accent,
      title,
      question,
      reason,
      count: Math.max(1, Math.min(999, Number(item.count) || ids.length)),
      memoryIds: ids
    };
  }

  function normalizeAi(raw, memories, collections, limit = LIMIT) {
    let parsed = raw;
    if (typeof raw === "string") {
      try { parsed = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, "").trim()); }
      catch { return []; }
    }
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.cards) ? parsed.cards : [];
    const allowed = new Set((Array.isArray(memories) ? memories : []).map(memory => memory?.id).filter(Boolean));
    const seen = new Set();
    const cards = [];
    for (const item of list) {
      const card = cleanCard(item, allowed);
      if (!card) continue;
      const key = card.question.replace(/\s|[，。！？、,.!?]/g, "");
      if (seen.has(key)) continue;
      seen.add(key);
      cards.push(card);
      if (cards.length >= limit) break;
    }
    return cards;
  }

  function topicPool(memories) {
    const tags = new Map();
    const sites = new Map();
    for (const memory of memories.slice(0, 24)) {
      for (const tag of tagsOf(memory)) tags.set(tag, (tags.get(tag) || 0) + 1);
      const site = siteOf(memory);
      if (site) sites.set(site, (sites.get(site) || 0) + 1);
    }
    return {
      tags: [...tags].sort((a, b) => b[1] - a[1]),
      sites: [...sites].sort((a, b) => b[1] - a[1])
    };
  }

  function localCards(memories, collections, options = {}) {
    const now = Number(options.now) || Date.now();
    const limit = Math.max(1, Math.min(LIMIT, Number(options.limit) || LIMIT));
    const offset = Math.max(0, Number(options.offset) || 0);
    const pool = (Array.isArray(memories) ? memories : [])
      .filter(memory => memory && typeof memory.id === "string")
      .sort((a, b) => timeOf(b) - timeOf(a));
    if (!pool.length) return [];
    const names = collectionMap(collections);
    const cards = [];
    const used = new Set();
    const questions = new Set();

    function add(card) {
      const key = card.question.replace(/\s|[，。！？、,.!?]/g, "");
      if (!card.title || !card.question || questions.has(key)) return false;
      questions.add(key);
      cards.push(card);
      for (const id of card.memoryIds) used.add(id);
      return true;
    }

    // 1. The newest save: a direct, low-effort conversation opener.
    const recent = pool[offset % Math.min(pool.length, 4)];
    if (recent) {
      const name = shortTitle(recent.title);
      add({
        id: "recent:" + recent.id,
        kind: "recent",
        label: KIND.recent.label,
        accent: KIND.recent.accent,
        title: "《" + shortTitle(recent.title, 24) + "》最值得记住什么？",
        question: "帮我理一理刚收藏的《" + name + "》，最值得记住的是什么？",
        reason: "最近保存 · " + relativeDay(timeOf(recent), now),
        memoryIds: [recent.id]
      });
    }

    // 2. A collection (or a repeated tag) is the strongest "join the dots" cue.
    const collectionCounts = new Map();
    for (const memory of pool) {
      for (const name of collectionsOf(memory, names)) collectionCounts.set(name, (collectionCounts.get(name) || 0) + 1);
    }
    const groups = [...collectionCounts].filter(([, count]) => count >= 2).sort((a, b) => b[1] - a[1]);
    const topics = topicPool(pool);
    const strongTags = topics.tags.filter(([, count]) => count >= 2);
    if (groups.length) {
      const [name, count] = groups[offset % groups.length];
      const ids = pool.filter(memory => collectionsOf(memory, names).includes(name)).slice(0, 8).map(memory => memory.id);
      add({
        id: "digest:collection:" + name,
        kind: "digest",
        label: KIND.digest.label,
        accent: KIND.digest.accent,
        title: "「" + name + "」的 " + count + " 条，能串成一条线吗？",
        question: "把「" + name + "」里的 " + count + " 条记忆串起来：共同主题是什么，有哪些不同或冲突的地方？",
        reason: "跨 " + count + " 条记忆",
        count,
        memoryIds: ids
      });
    } else if (strongTags.length) {
      const [tag, count] = strongTags[offset % strongTags.length];
      const ids = pool.filter(memory => tagsOf(memory).includes(tag)).slice(0, 8).map(memory => memory.id);
      add({
        id: "digest:tag:" + tag,
        kind: "digest",
        label: KIND.digest.label,
        accent: KIND.digest.accent,
        title: "你收藏的「" + tag + "」，有哪些共同点？",
        question: "我收藏了 " + count + " 条关于「" + tag + "」的内容，帮我归纳共同点和差异。",
        reason: "同主题 " + count + " 条",
        count,
        memoryIds: ids
      });
    }

    // 3. Anticipate the next question from the recent trail.
    const topicsForGuess = topics.tags.length ? topics.tags : topics.sites;
    if (topicsForGuess.length) {
      const [topic, count] = topicsForGuess[(offset + 1) % topicsForGuess.length];
      add({
        id: "guess:" + topic,
        kind: "guess",
        label: KIND.guess.label,
        accent: KIND.guess.accent,
        title: "你一直在看「" + topic + "」，还差哪一块？",
        question: "我最近收藏了不少「" + topic + "」相关的内容。根据这些记忆，猜猜我接下来可能想知道什么，并直接回答。",
        reason: "从最近 " + count + " 条推断",
        memoryIds: pool.slice(0, 6).map(memory => memory.id)
      });
    }

    // 4. Bring back an older save that did not get a follow-up.
    const older = pool.filter(memory => timeOf(memory) && now - timeOf(memory) > 6 * 86400000);
    const resurface = (older.length ? older : pool.slice().reverse())[offset % Math.max(1, older.length || pool.length)];
    if (resurface) {
      const name = shortTitle(resurface.title);
      add({
        id: "resurface:" + resurface.id,
        kind: "resurface",
        label: KIND.resurface.label,
        accent: KIND.resurface.accent,
        title: "再看一眼《" + shortTitle(resurface.title, 24) + "》？",
        question: "重新看《" + name + "》：现在读，有什么当时可能忽略的点？",
        reason: "保存于 " + relativeDay(timeOf(resurface), now),
        memoryIds: [resurface.id]
      });
    }

    // Fill to a useful count with a second recent memory or a broad summary.
    for (const memory of pool) {
      if (cards.length >= limit) break;
      if (used.has(memory.id)) continue;
      const name = shortTitle(memory.title);
      add({
        id: "more:" + memory.id,
        kind: "recent",
        label: KIND.recent.label,
        accent: KIND.recent.accent,
        title: "再聊聊《" + shortTitle(memory.title, 24) + "》？",
        question: "帮我展开说说《" + name + "》里最关键的几点。",
        reason: "另一条保存 · " + relativeDay(timeOf(memory), now),
        memoryIds: [memory.id]
      });
    }
    if (!cards.length) {
      add({
        id: "fallback:all",
        kind: "guess",
        label: KIND.guess.label,
        accent: KIND.guess.accent,
        title: "这些记忆里，最值得继续深挖什么？",
        question: "我最近保存的内容里，最值得继续深挖的是什么？",
        reason: "基于全部记忆",
        memoryIds: pool.slice(0, 6).map(memory => memory.id)
      });
    }
    return cards.slice(0, limit);
  }

  globalThis.MemorySuggest = { LIMIT, KIND, signature, compact, localCards, normalizeAi, shortTitle };
})();
