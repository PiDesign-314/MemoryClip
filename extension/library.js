let state = { memories: [], collections: [], librarySettings: { collectionView: "folder" }, aiSettings: { enabled: false, endpoint: "", model: "", apiKey: "" } };
let selectedCollection = "all";
let selectedSite = "";
const list = document.getElementById("memory-list");
const empty = document.getElementById("empty");
const search = document.getElementById("search");
const typeFilter = document.getElementById("type-filter");
const siteFilters = document.getElementById("site-filters");
const fallbackSiteIcon = MemoryDetail.sourceIdentity("").icon;
const siteGroups = new Map();
const collectionAction = document.getElementById("collection-actions");
let selecting = false;
const selected = new Set();
const memoryDragType = "application/x-memory-clip-id";
let memoryDrag;
let refreshAfterDrag = false;
let sourceForCard = MemoryDetail.cachedSources([]);

function showStatus(text, error = false) {
  const node = document.getElementById("list-status");
  clearTimeout(showStatus.timer);
  node.textContent = text;
  node.classList.toggle("error", error);
  node.hidden = !text;
  if (text) showStatus.timer = setTimeout(() => { node.hidden = true; }, 4000);
}

function syncSelection() {
  const ids = new Set(state.memories.map(memory => memory.id));
  for (const id of [...selected]) if (!ids.has(id)) selected.delete(id);
  if (selecting && !state.memories.length) { selecting = false; selected.clear(); }
}

function updateSelectionUI() {
  const count = selected.size;
  document.getElementById("selection-bar").hidden = !selecting;
  document.body.classList.toggle("has-selection", selecting);
  const button = document.getElementById("select-mode");
  button.textContent = selecting ? "完成" : "选择";
  button.setAttribute("aria-pressed", String(selecting));
  button.disabled = !state.memories.length;
  document.getElementById("selection-count").textContent = "已选 " + count + " 条";
  const visible = filteredMemories();
  const all = visible.length > 0 && visible.every(memory => selected.has(memory.id));
  document.getElementById("select-all").textContent = all ? "取消全选" : "全选";
  document.getElementById("batch-collect").disabled = count === 0;
  const attach = document.getElementById("batch-chat");
  if (attach) attach.disabled = count === 0;
  document.getElementById("batch-delete").disabled = count === 0;
  list.classList.toggle("selecting", selecting);
  for (const card of list.children) card.classList.toggle("selected", selected.has(card.dataset.memoryId));
}

function setSelecting(next) {
  selecting = next;
  if (!next) selected.clear();
  updateSelectionUI();
}

function el(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content != null) node.textContent = content;
  return node;
}

function collectionMemories(id) {
  return state.memories.filter(memory => memoryInCollection(memory, id));
}

function collectionCount(id) { return collectionMemories(id).length; }

function navButton(label, id, count) {
  const button = el("button", "nav-item" + (selectedCollection === id ? " active" : ""));
  button.type = "button";
  button.append(el("span", "", label), el("span", "", String(count)));
  button.addEventListener("click", () => { selectedCollection = id; selectedSite = ""; render(); });
  if (id !== "all") globalThis.MemoryCollectionMenu?.bind(button, id);
  if (id !== "all" && id !== "unfiled") button.dataset.dropCollection = id;
  return button;
}

let shelfOpen = false;
let lastFolderMode = null;

function isFolderMode() {
  return true;
}

function renderCollections() {
  const nav = document.getElementById("collections");
  nav.replaceChildren(
    navButton("全部记忆", "all", collectionCount("all")),
    navButton("未分类", "unfiled", collectionCount("unfiled")),
    ...state.collections.map(c => navButton(c.name, c.id, collectionCount(c.id)))
  );
}

function folderCard(id, name, color) {
  const memories = collectionMemories(id);
  const previews = memories
    .filter(memory => typeof memory.previewImage === "string" && memory.previewImage.startsWith("data:image/"))
    .slice(0, 3)
    .map(memory => memory.previewImage);
  const folder = MemoryFolderFloat.create({ id, name, color, count: memories.length, previews, onOpen: () => enterCollection(id) });
  if (id !== "unfiled") folder.dataset.dropCollection = id;
  const sortable = state.collections.length > 0;
  folder.draggable = sortable;
  folder.classList.toggle("is-sortable", sortable);
  folder.title = name + " · " + memories.length + " 条记忆" + (sortable ? "，拖动排序" : "");
  if (sortable) folder.setAttribute("aria-description", "拖动或按 Alt 加左右方向键调整合集顺序");
  globalThis.MemoryCollectionMenu?.bind(folder, id);
  return folder;
}

function renderShelf() {
  document.getElementById("shelf-summary").textContent = state.collections.length + " 个合集 · " + state.memories.length + " 条记忆";
  document.getElementById("shelf-empty").hidden = state.collections.length > 0;
  const focusedId = document.activeElement?.closest(".folder-float")?.dataset.collection;
  const folders = state.collections.map(item => folderCard(item.id, item.name, item.color));
  folders.splice(state.unfiledIndex || 0, 0, folderCard("unfiled", "未分类", state.unfiledColor));
  collectionGrid.replaceChildren(...folders);
  if (focusedId) folders.find(item => item.dataset.collection === focusedId)?.focus({ preventScroll: true });
}

function enterCollection(id) {
  selectedCollection = id;
  selectedSite = "";
  shelfOpen = false;
  if (selecting) setSelecting(false);
  render();
  document.querySelector(".content").scrollIntoView({ behavior: "smooth", block: "start" });
}

function openShelf() {
  shelfOpen = true;
  selectedCollection = "all";
  selectedSite = "";
  if (selecting) setSelecting(false);
  render();
  document.getElementById("collection-shelf").scrollIntoView({ behavior: "smooth", block: "start" });
}

function selectSite(key) {
  selectedSite = key;
  scheduleSiteIcon(siteGroups.get(key));
  for (const button of siteFilters.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(button.dataset.site === key));
  }
  const more = siteFilters.querySelector("select");
  if (more) {
    more.value = [...more.options].some(option => option.value === key) ? key : "";
    more.classList.toggle("is-selected", Boolean(more.value));
  }
  renderList();
}

const iconTried = new Set();
const iconQueue = [];
let iconActive = 0;

function scheduleSiteIcon(site) {
  if (!site?.memory || site.icon !== fallbackSiteIcon || iconTried.has(site.key) ||
      !MemoryDetail.sourceUrl(site.memory.url)) return;
  iconTried.add(site.key);
  iconQueue.push(site.memory);
  pumpSiteIcons();
}

function pumpSiteIcons() {
  while (iconActive < 2 && iconQueue.length) {
    const memory = iconQueue.shift();
    iconActive++;
    MemoryCoverFetch.resolveIcon(memory.url).then(sourceIcon => {
      if (sourceIcon) return send({ type: "UPDATE_MEMORY", id: memory.id, sourceIcon });
    }).catch(() => {}).finally(() => { iconActive--; pumpSiteIcons(); });
  }
}

function renderSiteFilters() {
  const memories = collectionMemories(selectedCollection);
  siteGroups.clear();
  for (const memory of memories) {
    const source = MemoryDetail.sourceIdentity(memory.url);
    const group = siteGroups.get(source.key);
    if (group) group.count++;
    else siteGroups.set(source.key, { ...source, count: 1, memory });
  }
  for (const memory of state.memories) {
    if (!memory.sourceIcon) continue;
    const source = MemoryDetail.sourceIdentity(memory.url, memory.sourceIcon);
    const group = siteGroups.get(source.key);
    if (group?.icon === fallbackSiteIcon) group.icon = source.icon;
  }
  if (!siteGroups.has(selectedSite)) selectedSite = "";
  const sites = [...siteGroups.values()].sort((a, b) =>
    Number(b.key.startsWith("platform:")) - Number(a.key.startsWith("platform:")) ||
    b.count - a.count || a.name.localeCompare(b.name, "zh-CN"));
  const featured = sites.slice(0, 5);
  const others = sites.slice(5);
  featured.forEach(scheduleSiteIcon);
  scheduleSiteIcon(siteGroups.get(selectedSite));
  const focused = siteFilters.contains(document.activeElement) ? document.activeElement : null;
  const buttons = [{ key: "", name: "全部", count: memories.length }, ...featured].map(site => {
    const button = el("button", "site-chip");
    button.type = "button";
    button.dataset.site = site.key;
    button.setAttribute("aria-pressed", String(selectedSite === site.key));
    if (site.icon) {
      const icon = el("img");
      icon.alt = "";
      if (site.icon !== fallbackSiteIcon) {
        icon.addEventListener("error", () => { icon.src = fallbackSiteIcon; }, { once: true });
      }
      icon.src = site.icon;
      button.append(icon);
    }
    button.append(el("span", "", site.name), el("span", "site-chip-count", String(site.count)));
    button.addEventListener("click", () => selectSite(site.key));
    return button;
  });
  siteFilters.replaceChildren(...buttons);
  if (others.length) {
    const more = el("select", "site-chip");
    more.setAttribute("aria-label", "更多来源网站");
    more.append(new Option("更多网站", ""), ...others.map(site => new Option(site.name + " · " + site.count, site.key)));
    if (others.some(site => site.key === selectedSite)) {
      more.value = selectedSite;
      more.classList.add("is-selected");
    }
    more.addEventListener("change", () => selectSite(more.value));
    siteFilters.append(more);
  }
  siteFilters.hidden = !memories.length;
  if (focused && memories.length) {
    const next = buttons.find(button => button.dataset.site === focused.dataset.site) || siteFilters.querySelector("select") || buttons[0];
    next.focus({ preventScroll: true });
  }
}

function filteredMemories() {
  const query = search.value.trim().toLocaleLowerCase();
  return collectionMemories(selectedCollection).filter(m => {
    if (typeFilter.value !== "all" && m.type !== typeFilter.value) return false;
    if (!selectedSite && !query) return true;
    const source = MemoryDetail.sourceIdentity(m.url);
    if (selectedSite && source.key !== selectedSite) return false;
    if (!query) return true;
    return [m.title, m.summary, m.content, m.site, m.note, source.name, source.host].some(v => String(v || "").toLocaleLowerCase().includes(query));
  });
}

function memoryCard(memory) {
  return MemoryCard.create(memory, sourceForCard(memory));
}

const coverTried = new Set();
const coverQueue = [];
let coverActive = 0;
let coverBudget = 0;

function applyCover(card, memory, image) {
  if (!card.isConnected) return;
  const preview = card.querySelector(".memory-preview");
  if (!preview) return;
  const placeholder = preview.querySelector(".memory-preview-empty");
  if (placeholder) placeholder.hidden = true;
  let thumbnail = preview.querySelector(".memory-thumbnail");
  if (!thumbnail) {
    thumbnail = document.createElement("img");
    thumbnail.className = "memory-thumbnail";
    thumbnail.alt = "";
    thumbnail.draggable = false;
    thumbnail.loading = "lazy";
    thumbnail.decoding = "async";
    thumbnail.referrerPolicy = "no-referrer";
    preview.append(thumbnail);
  }
  thumbnail.src = image;
  send({ type: "UPDATE_MEMORY", id: memory.id, previewImage: image, previewOrigin: "cover" }).catch(() => {});
}

function pumpCovers() {
  while (coverActive < 2 && coverQueue.length) {
    const job = coverQueue.shift();
    coverActive++;
    MemoryCoverFetch.resolve(job.memory.url, job.memory.title).then(result => {
      if (result && result.image) return applyCover(job.card, job.memory, result.image);
    }).catch(() => {}).finally(() => { coverActive--; pumpCovers(); });
  }
}

function enqueueCover(card, memory) {
  if (coverBudget >= 12) return;
  coverBudget++;
  coverQueue.push({ memory, card });
  pumpCovers();
}

// Only visible cards without a cover are fetched, at most a few per visit.
// Failures keep the bookmark placeholder and are not retried this session.
function scheduleCovers(memories) {
  if (!state.previewSettings || state.previewSettings.autoCover === false) return;
  if (!globalThis.MemoryCoverFetch) return;
  const byId = new Map(memories.map(memory => [memory.id, memory]));
  for (const card of list.children) {
    const memory = byId.get(card.dataset.memoryId);
    if (!memory || memory.type !== "page" || !/^https?:/i.test(memory.url || "")) continue;
    if (MemoryDetail.cover(memory) || coverTried.has(memory.id)) continue;
    coverTried.add(memory.id);
    // Cards already near the viewport start at once; the rest wait for scroll.
    const rect = card.getBoundingClientRect();
    if (rect.top < innerHeight + 200 && rect.bottom > -200) { enqueueCover(card, memory); continue; }
    if (!("IntersectionObserver" in window)) continue;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      enqueueCover(card, memory);
    }, { rootMargin: "200px" });
    observer.observe(card);
  }
}

let coversCleaned = false;
// A site logo reused as the cover for several different pages is not a real
// preview; clear those records once per visit so they fall back to the
// bookmark placeholder instead of showing the platform logo.
async function cleanupDuplicateCovers(memories) {
  if (coversCleaned) return;
  coversCleaned = true;
  const groups = new Map();
  for (const memory of memories) {
    if (memory.type !== "page" || memory.previewOrigin !== "cover") continue;
    if (typeof memory.previewImage !== "string" || !memory.previewImage.startsWith("data:image/")) continue;
    const group = groups.get(memory.previewImage) || [];
    group.push(memory);
    groups.set(memory.previewImage, group);
  }
  for (const group of groups.values()) {
    if (group.length < 3) continue;
    for (const memory of group) {
      coverTried.add(memory.id);
      send({ type: "UPDATE_MEMORY", id: memory.id, clearPreview: true }).catch(() => {});
    }
  }
}

function renderList() {
  const memories = filteredMemories();
  document.getElementById("count").textContent = memories.length + " 条";
  list.replaceChildren(...memories.map(memoryCard));
  scheduleCovers(memories);
  empty.hidden = memories.length !== 0;
  document.getElementById("empty-title").textContent = state.memories.length ? "没有匹配的记忆" : "还没有记忆";
  document.getElementById("empty-description").textContent = state.memories.length
    ? "试试其他关键词、类型、网站或合集。"
    : "在网页上打开扩展，点击“记住此页”即可开始。";
  syncSelection();
  updateSelectionUI();
}

function render() {
  sourceForCard = MemoryDetail.cachedSources(state.memories);
  const folderMode = isFolderMode();
  if (folderMode !== lastFolderMode) {
    lastFolderMode = folderMode;
    shelfOpen = folderMode;
    selectedCollection = "all";
    selectedSite = "";
  }
  if (selectedCollection !== "all" && selectedCollection !== "unfiled" &&
      !state.collections.some(item => item.id === selectedCollection)) {
    selectedCollection = "all";
    selectedSite = "";
    shelfOpen = folderMode;
  }
  document.body.classList.toggle("library-folders", folderMode);
  const shelf = document.getElementById("collection-shelf");
  const back = document.getElementById("back-to-shelf");
  shelf.hidden = !(folderMode && shelfOpen);
  back.hidden = !(folderMode && !shelfOpen);
  renderCollections();
  if (folderMode && shelfOpen) renderShelf();
  const collection = state.collections.find(c => c.id === selectedCollection);
  if (collectionAction) collectionAction.hidden = selectedCollection === "all";
  document.dispatchEvent(new Event("memory-library-scope"));
  document.getElementById("list-title").textContent = collection?.name || (selectedCollection === "unfiled" ? "未分类" : "全部记忆");
  document.getElementById("list-label").textContent = selectedCollection === "all" ? "ALL MEMORIES" : "COLLECTION";
  renderSiteFilters();
  renderList();
  globalThis.MemoryHome?.render(state);
}

let suggestionToken = 0;

function localCollectionSuggestions(limit = 3) {
  const pool = state.memories.filter(memory => memory && memory.id);
  if (pool.length < 2) return [];
  const uncollected = pool.filter(memory => !(Array.isArray(memory.collectionIds) && memory.collectionIds.length));
  const candidates = uncollected.length >= 3 ? uncollected : pool;
  const taken = new Set(state.collections.map(collection => collectionNameKey(collection.name)));
  const used = new Set();
  const suggestions = [];
  const add = (name, reason, items) => {
    const label = safeText(name, 36);
    const key = collectionNameKey(label);
    if (!label || taken.has(key)) return;
    const memoryIds = [...new Set(items.map(memory => memory.id))]
      .filter(id => !used.has(id)).slice(0, 8);
    if (memoryIds.length < 2) return;
    taken.add(key);
    for (const id of memoryIds) used.add(id);
    suggestions.push({ name: label, reason, memoryIds });
  };
  const tagGroups = new Map();
  for (const memory of candidates) {
    for (const tag of Array.isArray(memory.tags) ? memory.tags : []) {
      const key = String(tag || "").trim();
      if (!key) continue;
      if (!tagGroups.has(key)) tagGroups.set(key, []);
      tagGroups.get(key).push(memory);
    }
  }
  for (const [tag, items] of [...tagGroups].sort((a, b) => b[1].length - a[1].length)) {
    add(tag, "共同标签「" + tag + "」", items);
    if (suggestions.length >= limit) break;
  }
  if (suggestions.length < limit) {
    const siteGroups = new Map();
    for (const memory of candidates) {
      let site = safeText(memory.site, 80);
      if (!site && memory.url) {
        try { site = new URL(memory.url).hostname; } catch {}
      }
      if (!site) continue;
      if (!siteGroups.has(site)) siteGroups.set(site, []);
      siteGroups.get(site).push(memory);
    }
    for (const [site, items] of [...siteGroups].sort((a, b) => b[1].length - a[1].length)) {
      add(site + " 灵感", "来自 " + site + " 的记忆", items);
      if (suggestions.length >= limit) break;
    }
  }
  if (!suggestions.length) {
    const recent = [...candidates].sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
    add("最近保存", "最近保存的记忆", recent);
  }
  return suggestions;
}

function setSuggestionStatus(text, error = false) {
  const node = document.getElementById("collection-suggestion-status");
  node.textContent = text || "";
  node.classList.toggle("error", error);
  node.hidden = !text;
}

function renderCollectionSuggestions(suggestions, source, notice = "") {
  const list = document.getElementById("collection-suggestion-list");
  const sourceBadge = document.getElementById("collection-suggestion-source");
  sourceBadge.hidden = !source;
  sourceBadge.textContent = source;
  list.replaceChildren();
  if (!suggestions.length) {
    list.append(el("p", "suggestion-empty", "还没有足够的记忆生成合集建议；可以先直接输入名称创建空合集。"));
    setSuggestionStatus(notice);
    return;
  }
  const byId = new Map(state.memories.map(memory => [memory.id, memory]));
  suggestions.forEach((suggestion, index) => {
    const card = el("article", "suggestion-card");
    card.dataset.suggestion = String(index);
    const head = el("div", "suggestion-card-head");
    head.append(el("strong", "", suggestion.name), el("span", "", suggestion.memoryIds.length + " 条记忆"));
    card.append(head);
    if (suggestion.reason) card.append(el("p", "suggestion-reason", suggestion.reason));
    const memories = el("div", "suggestion-memories");
    const titles = suggestion.memoryIds.map(id => byId.get(id)?.title || "未命名记忆");
    for (const title of titles.slice(0, 4)) {
      const chip = el("span", "suggestion-memory", title);
      chip.title = title;
      memories.append(chip);
    }
    if (titles.length > 4) memories.append(el("span", "suggestion-memory-more", "+" + (titles.length - 4)));
    card.append(memories);
    const actions = el("div", "suggestion-actions");
    const fill = el("button", "button secondary", "填入名称");
    fill.type = "button";
    fill.addEventListener("click", () => {
      document.getElementById("collection-name").value = suggestion.name;
      document.getElementById("collection-name").focus();
      setSuggestionStatus("已填入建议名称，可以继续调整。");
    });
    const use = el("button", "button primary", "使用建议");
    use.type = "button";
    use.addEventListener("click", () => useCollectionSuggestion(suggestion, use));
    actions.append(fill, use);
    card.append(actions);
    list.append(card);
  });
  setSuggestionStatus(notice);
}

async function useCollectionSuggestion(suggestion, button) {
  if (!suggestion?.memoryIds?.length || button.disabled) return;
  const card = button.closest(".suggestion-card");
  const chosenName = safeText(document.getElementById("collection-name").value, 36) || suggestion.name;
  button.disabled = true;
  card?.classList.add("is-busy");
  setSuggestionStatus("正在创建「" + chosenName + "」…");
  try {
    const result = await send({
      type: "CREATE_COLLECTION_WITH_MEMORIES",
      name: chosenName,
      memoryIds: suggestion.memoryIds
    });
    if (!result?.ok) throw new Error(result?.error || "无法使用这个建议。");
    state = await store.read();
    shelfOpen = true;
    selectedCollection = "all";
    selectedSite = "";
    document.getElementById("collection-name").value = "";
    document.getElementById("collection-dialog").close();
    render();
    showStatus("已使用建议创建「" + result.collection.name + "」，加入 " + result.added + " 条记忆。");
  } catch (error) {
    setSuggestionStatus(error.message, true);
    button.disabled = false;
    card?.classList.remove("is-busy");
  }
}

function loadCollectionSuggestions() {
  const token = ++suggestionToken;
  const local = localCollectionSuggestions();
  renderCollectionSuggestions(local, "本地建议", local.length ? "" : "还没有足够的记忆生成建议。");
  const ai = state.aiSettings;
  if (!ai?.enabled) {
    setSuggestionStatus(local.length ? "AI 未启用，以下为本地建议。" : "AI 未启用；可以先直接输入名称创建空合集。");
    return;
  }
  if (!ai.endpoint || !ai.model) {
    setSuggestionStatus("AI 配置不完整，以下为本地建议。");
    return;
  }
  setSuggestionStatus("正在生成 AI 建议…");
  send({ type: "SUGGEST_COLLECTIONS" }).then(result => {
    if (token !== suggestionToken) return;
    if (result?.ok && Array.isArray(result.suggestions) && result.suggestions.length) {
      renderCollectionSuggestions(result.suggestions, "AI 建议", "AI 根据记忆内容生成，可直接使用。");
    } else {
      setSuggestionStatus("AI 建议暂时不可用，已保留本地建议。");
    }
  }).catch(() => {
    if (token === suggestionToken) setSuggestionStatus("AI 建议暂时不可用，已保留本地建议。");
  });
}

function openCollectionDialog() {
  document.getElementById("collection-status").hidden = true;
  document.getElementById("collection-name").value = "";
  document.getElementById("collection-dialog").showModal();
  loadCollectionSuggestions();
}

document.getElementById("add-collection").addEventListener("click", openCollectionDialog);
document.getElementById("collection-dialog").addEventListener("close", () => {
  suggestionToken++;
});
document.querySelector('#collection-dialog button[value="cancel"]').addEventListener("click", () => document.getElementById("collection-dialog").close());
document.querySelector('#batch-collect-dialog button[value="cancel"]').addEventListener("click", () => document.getElementById("batch-collect-dialog").close());
document.getElementById("shelf-new").addEventListener("click", openCollectionDialog);
document.getElementById("shelf-all").addEventListener("click", () => enterCollection("all"));
document.getElementById("back-to-shelf").addEventListener("click", openShelf);
document.getElementById("collection-form").addEventListener("submit", async event => {
  if (event.submitter?.value !== "save") return;
  event.preventDefault();
  const input = document.getElementById("collection-name");
  const name = safeText(input.value, 36);
  if (!name) return;
  const status = document.getElementById("collection-status");
  const submit = document.getElementById("create-collection");
  if (submit.disabled) return;
  submit.disabled = true;
  status.hidden = true;
  try {
    const result = await send({ type: "CREATE_COLLECTION", name });
    if (!result?.ok) throw new Error(result?.error || "无法创建合集。");
    state = await store.read();
    shelfOpen = isFolderMode();
    selectedCollection = shelfOpen ? "all" : result.collection.id;
    selectedSite = "";
    input.value = "";
    document.getElementById("collection-dialog").close();
    render();
  } catch (error) {
    status.textContent = error.message;
    status.hidden = false;
  } finally {
    submit.disabled = false;
  }
});

document.getElementById("select-mode").addEventListener("click", () => setSelecting(!selecting));
document.getElementById("batch-cancel").addEventListener("click", () => setSelecting(false));
document.getElementById("select-all").addEventListener("click", () => {
  const visible = filteredMemories();
  const all = visible.length > 0 && visible.every(memory => selected.has(memory.id));
  for (const memory of visible) all ? selected.delete(memory.id) : selected.add(memory.id);
  updateSelectionUI();
});
list.addEventListener("click", event => {
  if (!selecting) return;
  const card = event.target.closest(".memory-card");
  if (!card) return;
  event.preventDefault();
  if (selected.has(card.dataset.memoryId)) selected.delete(card.dataset.memoryId);
  else selected.add(card.dataset.memoryId);
  updateSelectionUI();
});

document.getElementById("batch-delete").addEventListener("click", async () => {
  const count = selected.size;
  if (!count) return;
  if (!confirm(`删除选中的 ${count} 条记忆？删除后无法恢复。`)) return;
  try {
    const result = await send({ type: "BATCH_MEMORIES", action: "delete", ids: [...selected] });
    if (!result?.ok) throw new Error(result?.error || "删除失败");
    setSelecting(false);
    showStatus(`已删除 ${result.changed ?? count} 条记忆。`);
  } catch (error) { showStatus(error.message, true); }
});

const batchDialog = document.getElementById("batch-collect-dialog");
const batchSelect = document.getElementById("batch-collection");
document.getElementById("batch-collect").addEventListener("click", () => {
  if (!selected.size) return;
  const hasCollections = state.collections.length > 0;
  batchSelect.replaceChildren(...state.collections.map(collection => new Option(collection.name, collection.id)));
  batchSelect.disabled = !hasCollections;
  document.getElementById("batch-collect-confirm").disabled = !hasCollections;
  document.getElementById("batch-collect-hint").textContent = hasCollections
    ? "选中的记忆会加入这个合集，原有合集保留。"
    : isFolderMode() ? "还没有合集，先在合集页新建一个。" : "还没有合集，先在左侧“合集”中新建一个。";
  batchDialog.showModal();
});

function draggedMemory(event, dropped = false) {
  const transfer = event.dataTransfer;
  if (!memoryDrag || !transfer || ![...transfer.types].includes(memoryDragType)) return "";
  return !dropped || transfer.getData(memoryDragType) === memoryDrag.id ? memoryDrag.id : "";
}

function dragPreview(card, width, left, top) {
  const preview = card.cloneNode(true);
  preview.classList.add("memory-drag-preview");
  preview.setAttribute("aria-hidden", "true");
  preview.removeAttribute("href");
  preview.removeAttribute("data-memory-id");
  preview.inert = true;
  preview.style.width = width + "px";
  preview.style.left = left + "px";
  preview.style.top = top + "px";
  for (const image of preview.querySelectorAll("img")) image.loading = "eager";
  document.body.append(preview);
  return preview;
}

function finishMemoryDrag() {
  if (!memoryDrag) return;
  memoryDrag.card.classList.remove("memory-card-dragging");
  memoryDrag = null;
  document.body.classList.remove("dragging-memory");
  for (const target of document.querySelectorAll(".collection-drop-over")) target.classList.remove("collection-drop-over");
  if (refreshAfterDrag) refreshLibrary();
}

list.addEventListener("dragstart", event => {
  const card = event.target.closest(".memory-card");
  if (!card || !event.dataTransfer) return;
  if (selecting) { event.preventDefault(); return; }
  const rect = card.getBoundingClientRect();
  const x = Math.max(0, Math.min(rect.width, event.clientX - rect.left));
  const y = Math.max(0, Math.min(rect.height, event.clientY - rect.top));
  memoryDrag = { id: card.dataset.memoryId, card, width: rect.width, height: rect.height, x, y };
  const transfer = event.dataTransfer;
  transfer.clearData();
  transfer.effectAllowed = "copy";
  transfer.setData(memoryDragType, memoryDrag.id);
  const preview = dragPreview(card, rect.width, 0, 0);
  transfer.setDragImage(preview, x, y);
  card.classList.add("memory-card-dragging");
  document.body.classList.add("dragging-memory");
  setTimeout(() => preview.remove(), 0);
});
document.addEventListener("dragend", finishMemoryDrag);

const workspace = document.querySelector(".workspace");
workspace.addEventListener("dragover", event => {
  const target = event.target.closest("[data-drop-collection]");
  if (!target || !draggedMemory(event)) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = "copy";
  target.classList.add("collection-drop-over");
});
workspace.addEventListener("dragleave", event => {
  const target = event.target.closest(".collection-drop-over");
  if (target && !target.contains(event.relatedTarget)) target.classList.remove("collection-drop-over");
});
workspace.addEventListener("drop", async event => {
  const target = event.target.closest("[data-drop-collection]");
  const id = draggedMemory(event, true);
  if (!target || !id) return;
  event.preventDefault();
  const collection = state.collections.find(item => item.id === target.dataset.dropCollection);
  if (!collection) { finishMemoryDrag(); showStatus("这个合集已不存在。", true); return; }
  const start = memoryDrag;
  const rect = target.getBoundingClientRect();
  finishMemoryDrag();
  try {
    const result = await send({ type: "BATCH_MEMORIES", action: "collect", ids: [id], collectionId: collection.id });
    if (!result?.ok) throw new Error(result?.error || "加入合集失败。");
    if (result.changed && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const left = event.clientX - start.x;
      const top = event.clientY - start.y;
      const x = rect.left + (rect.width - start.width) / 2 - left;
      const y = rect.top + (rect.height - start.height) / 2 - top;
      const preview = dragPreview(start.card, start.width, left, top);
      if (preview.animate) {
        const animation = preview.animate([
          { transform: "scale(1.02) rotate(-2deg)", opacity: 1 },
          { transform: `translate(${x}px, ${y}px) scale(.22)`, opacity: 0 }
        ], { duration: 270, easing: "cubic-bezier(.23,.7,.25,1)" });
        animation.finished.then(() => preview.remove(), () => preview.remove());
      } else preview.remove();
    }
    showStatus(result.changed ? `已加入「${collection.name}」。` : `「${collection.name}」中已有这条记忆。`);
  } catch (error) { showStatus(error.message, true); }
});
document.getElementById("batch-collect-form").addEventListener("submit", async event => {
  if (event.submitter?.value !== "save") return;
  event.preventDefault();
  const collection = state.collections.find(item => item.id === batchSelect.value);
  if (!collection || !selected.size) return;
  const count = selected.size;
  try {
    const result = await send({ type: "BATCH_MEMORIES", action: "collect", ids: [...selected], collectionId: collection.id });
    if (!result?.ok) throw new Error(result?.error || "整理失败");
    batchDialog.close();
    setSelecting(false);
    showStatus(`已把 ${result.changed ?? count} 条记忆整理到「${collection.name}」。`);
  } catch (error) { document.getElementById("batch-collect-hint").textContent = error.message; }
});

const collectionGrid = document.getElementById("collection-grid");
let collectionDragId = "";
let collectionReorderPending = false;
let pressedFolder = null;

// Replacing a button between pointerdown and dragstart cancels the native drag.
collectionGrid.addEventListener("pointerdown", event => {
  if (event.button === 0 && event.target.closest(".folder-float.is-sortable")) pressedFolder = event.pointerId;
});
function releaseFolder(event) {
  if (pressedFolder !== event.pointerId) return;
  pressedFolder = null;
  if (refreshAfterDrag && !collectionDragId) refreshLibrary();
}
document.addEventListener("pointerup", releaseFolder, true);
document.addEventListener("pointercancel", releaseFolder, true);
window.addEventListener("blur", () => {
  pressedFolder = null;
  if (refreshAfterDrag && !collectionDragId) refreshLibrary();
});

function clearCollectionDropMarks() {
  for (const folder of collectionGrid.children) folder.classList.remove("drop-before", "drop-after");
}

function finishCollectionDrag() {
  if (!collectionDragId) return;
  collectionDragId = "";
  clearCollectionDropMarks();
  collectionGrid.querySelector(".folder-dragging")?.classList.remove("folder-dragging");
  if (refreshAfterDrag) refreshLibrary();
}

collectionGrid.addEventListener("dragstart", event => {
  const folder = event.target.closest(".folder-float.is-sortable");
  if (!folder || !event.dataTransfer || collectionReorderPending) {
    event.preventDefault();
    return;
  }
  collectionDragId = folder.dataset.collection;
  pressedFolder = null;
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData("application/x-memory-collection-id", collectionDragId);
  folder.classList.add("folder-dragging");
});

// The middle of a folder means “move to this slot”, including for adjacent folders.
// Resolve gaps against the nearest slot so a release on the insertion line also works.
function folderDestination(event) {
  const folders = [...collectionGrid.children];
  const from = folders.findIndex(folder => folder.dataset.collection === collectionDragId);
  if (from < 0) return null;
  let target = event.target.closest(".folder-float");
  if (!target) {
    let nearest = Infinity;
    for (const folder of folders) {
      const rect = folder.getBoundingClientRect();
      const distance = Math.hypot(event.clientX - rect.left - rect.width / 2, event.clientY - rect.top - rect.height / 2);
      if (distance < nearest) { nearest = distance; target = folder; }
    }
  }
  const to = folders.indexOf(target);
  if (to === from) return null;
  const rect = target.getBoundingClientRect();
  const fraction = (event.clientX - rect.left) / rect.width;
  const after = fraction > .8 || (fraction >= .2 && to > from);
  const index = to + Number(after) - Number(from < to);
  return index === from ? null : { target, after, index };
}

collectionGrid.addEventListener("dragover", event => {
  if (!collectionDragId) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = "move";
  const destination = folderDestination(event);
  clearCollectionDropMarks();
  if (destination) destination.target.classList.add(destination.after ? "drop-after" : "drop-before");
});
collectionGrid.addEventListener("dragleave", event => {
  if (collectionDragId && !collectionGrid.contains(event.relatedTarget)) clearCollectionDropMarks();
});

async function moveFolder(id, index) {
  const order = [...collectionGrid.children].map(folder => folder.dataset.collection);
  const from = order.indexOf(id);
  if (collectionReorderPending || from < 0 || index === from || index < 0 || index >= order.length) return;
  order.splice(from, 1);
  order.splice(index, 0, id);
  const ids = order.filter(item => item !== "unfiled");
  const unfiledIndex = order.indexOf("unfiled");
  collectionReorderPending = true;
  try {
    const result = await send({ type: "REORDER_COLLECTIONS", ids, unfiledIndex });
    if (!result?.ok) throw new Error(result?.error || "合集排序保存失败。");
    const byId = new Map(state.collections.map(item => [item.id, item]));
    state.collections = ids.map(item => byId.get(item));
    state.unfiledIndex = unfiledIndex;
    renderShelf();
    showStatus("合集顺序已更新。");
  } catch (error) {
    showStatus(error.message, true);
    refreshLibrary();
  } finally {
    collectionReorderPending = false;
    if (refreshAfterDrag) refreshLibrary();
  }
}

collectionGrid.addEventListener("drop", event => {
  if (!collectionDragId) return;
  event.preventDefault();
  const destination = folderDestination(event);
  const id = collectionDragId;
  finishCollectionDrag();
  if (destination) moveFolder(id, destination.index);
});
document.addEventListener("dragend", finishCollectionDrag);
collectionGrid.addEventListener("keydown", event => {
  const folder = event.target.closest(".folder-float");
  if (!folder || !event.altKey || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
  event.preventDefault();
  const index = [...collectionGrid.children].indexOf(folder);
  moveFolder(folder.dataset.collection, index + (event.key === "ArrowRight" ? 1 : -1));
});

search.addEventListener("input", renderList);
typeFilter.addEventListener("change", renderList);
document.addEventListener("keydown", event => {
  if (event.key !== "Escape" || !selecting || document.querySelector("dialog[open]")) return;
  setSelecting(false);
});
let renderTimer;
function deferLibraryRefresh() {
  if (!memoryDrag && !collectionDragId && !collectionReorderPending && pressedFolder === null) return false;
  refreshAfterDrag = true;
  return true;
}
function refreshLibrary() {
  // Batch the writes made while covers are filled in into one re-render.
  clearTimeout(renderTimer);
  renderTimer = setTimeout(async () => {
    if (deferLibraryRefresh()) return;
    refreshAfterDrag = false;
    const updated = await store.read();
    if (deferLibraryRefresh()) return;
    state = updated;
    render();
  }, 120);
}
api.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  // The suggestion cache is consumed by the home module directly; a cache
  // write does not need a full memory-list render.
  if (Object.keys(changes).every(key => key === "homeSuggestions")) return;
  refreshLibrary();
});
store.read().then(async data => {
  state = data;
  await cleanupDuplicateCovers(state.memories);
  render();
  if (state.aiSettings.enabled && state.memories.some(memory => memory.aiStatus === "pending")) {
    send({ type: "RESUME_PENDING_ANALYSIS" }).catch(() => {});
  }
}).catch(error => {
  empty.hidden = false;
  document.getElementById("empty-title").textContent = "记忆读取失败";
  document.getElementById("empty-description").textContent = error.message;
});
