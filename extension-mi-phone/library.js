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
let batchBusy = false;

function showStatus(text, error = false) {
  const node = document.getElementById("list-status");
  clearTimeout(showStatus.timer);
  node.textContent = text;
  node.classList.toggle("error", error);
  node.hidden = !text;
  if (text) showStatus.timer = setTimeout(() => { node.hidden = true; }, 4000);
}

function syncSelection(memories) {
  const ids = new Set(memories.map(memory => memory.id));
  for (const id of [...selected]) if (!ids.has(id)) selected.delete(id);
  if (selecting && !state.memories.length) { selecting = false; selected.clear(); }
}

function updateSelectionUI() {
  const count = selected.size;
  document.getElementById("selection-header").hidden = !selecting;
  document.getElementById("topbar-brand").hidden = selecting;
  document.getElementById("topbar-actions").hidden = selecting;
  document.getElementById("selection-bar").hidden = !selecting;
  document.body.classList.toggle("has-selection", selecting);
  const button = document.getElementById("select-mode");
  button.hidden = selecting;
  button.setAttribute("aria-pressed", String(selecting));
  button.disabled = !list.children.length;
  document.getElementById("selection-count").textContent = "已选择 " + count + " 项";
  const selectAll = document.getElementById("select-all");
  selectAll.textContent = list.children.length && list.children.length === count ? "取消全选" : "全选";
  selectAll.disabled = batchBusy || !list.children.length;
  document.getElementById("batch-cancel").disabled = batchBusy;
  for (const id of ["batch-collect", "batch-chat", "batch-delete"]) {
    document.getElementById(id).disabled = batchBusy || !count;
  }
  list.classList.toggle("selecting", selecting);
  for (const card of list.children) {
    const checked = selected.has(card.dataset.memoryId);
    card.classList.toggle("selected", checked);
    if (selecting) {
      card.setAttribute("role", "checkbox");
      card.setAttribute("aria-checked", String(checked));
    } else {
      card.removeAttribute("role");
      card.removeAttribute("aria-checked");
    }
  }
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

const homeCollectionLimit = 3;
const collectionGrid = document.getElementById("collection-grid");
const backToHome = document.getElementById("back-to-home");
const listTitle = document.getElementById("list-title");
const shelfTitle = document.getElementById("shelf-title");
let showAllCollections = false;

function collectionThumbnail(src) {
  const image = el("img");
  image.src = src;
  image.alt = "";
  image.loading = "lazy";
  image.decoding = "async";
  image.addEventListener("error", () => { image.hidden = true; });
  return image;
}

function collectionFolder(preview, memories, images) {
  preview.classList.add("collection-preview-folder");
  const papers = images.slice(0, 3);
  while (papers.length < Math.min(3, memories.length)) papers.push("");
  const stack = el("span", "collection-folder-stack");
  stack.dataset.papers = String(papers.length);
  for (const src of papers) {
    const page = el("span", "collection-folder-paper");
    if (src) page.append(collectionThumbnail(src));
    stack.append(page);
  }
  preview.append(el("span", "collection-folder-back"), stack, el("span", "collection-folder-front"));
}

function bindFolderPress(card) {
  let press;
  function release() {
    press = undefined;
    delete card.dataset.folderPressed;
  }
  card.addEventListener("pointerdown", event => {
    if (card.disabled || !event.isPrimary || event.button !== 0) return;
    press = { x: event.clientX, y: event.clientY };
    card.dataset.folderPressed = "";
  }, { passive: true });
  card.addEventListener("pointermove", event => {
    if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 10) release();
  }, { passive: true });
  for (const type of ["pointerup", "pointercancel", "pointerleave"]) {
    card.addEventListener(type, release, { passive: true });
  }
}

function collectionCard({ id, name, color }, action = null, unavailable = false) {
  const memories = collectionMemories(id);
  const card = el("button", "collection-card");
  card.type = "button";
  const tint = collectionColor(color);
  if (tint) card.style.setProperty("--collection-tint", tint);

  const label = el("span", "collection-copy");
  label.append(el("strong", "", name), el("small", "", unavailable ? "所选记忆均已在合集" : memories.length + " 条记忆"));
  const preview = el("span", "collection-preview");
  preview.setAttribute("aria-hidden", "true");
  const images = [];
  for (const memory of memories) {
    const src = MemoryDetail.preview(memory);
    if (src && !images.includes(src)) images.push(src);
    if (images.length === 4) break;
  }
  if (state.librarySettings?.collectionView === "folder" || !images.length) {
    collectionFolder(preview, memories, images);
    bindFolderPress(card);
  } else {
    preview.dataset.tiles = String(images.length);
    preview.append(...images.map(collectionThumbnail));
  }

  card.append(label, preview);
  card.disabled = unavailable;
  card.addEventListener("click", action || (() => enterCollection(id)));
  if (!action) globalThis.MemoryCollectionMenu?.bind(card, id);
  return card;
}

function createCollectionCard(action) {
  const create = el("button", "collection-card collection-create");
  create.type = "button";
  const mark = el("span", "collection-create-mark", "+");
  mark.setAttribute("aria-hidden", "true");
  create.append(el("strong", "", "新建合集"), mark);
  create.addEventListener("click", action);
  return create;
}

function renderShelf() {
  const collections = [...state.collections, { id: "unfiled", name: "未分类", color: state.unfiledColor }];
  const visible = showAllCollections ? collections : collections.slice(0, homeCollectionLimit);
  const create = createCollectionCard(openCollectionDialog);
  create.id = "shelf-new";
  collectionGrid.replaceChildren(...visible.map(collection => collectionCard(collection)), create);
  document.getElementById("shelf-all").hidden = showAllCollections || collections.length <= homeCollectionLimit;
  shelfTitle.textContent = showAllCollections ? "全部合集" : "合集";
}

function lineIcon(paths, className = "") {
  const ns = "http://www.w3.org/2000/svg";
  const icon = document.createElementNS(ns, "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("fill", "none");
  icon.setAttribute("stroke", "currentColor");
  icon.setAttribute("stroke-width", "1.65");
  icon.setAttribute("stroke-linecap", "round");
  icon.setAttribute("stroke-linejoin", "round");
  icon.setAttribute("aria-hidden", "true");
  if (className) icon.setAttribute("class", className);
  for (const d of paths) {
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", d);
    icon.append(path);
  }
  return icon;
}

function enterCollection(id) {
  selectedCollection = id;
  selectedSite = "";
  search.value = "";
  typeFilter.value = "all";
  showAllCollections = false;
  if (selecting) setSelecting(false);
  render();
  const heading = id === "all" ? document.querySelector(".library-heading h1") : listTitle;
  heading.focus({ preventScroll: true });
  window.scrollTo(0, 0);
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
    const source = MemoryDetail.sourceIdentity(memory.url, memory.sourceIcon, memory.sourceName);
    const group = siteGroups.get(source.key);
    if (group) {
      group.count++;
      if (group.icon === fallbackSiteIcon) group.icon = source.icon;
      if (!group.memory.sourceName && memory.sourceName) group.displayName = source.displayName;
    }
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
    b.count - a.count || a.displayName.localeCompare(b.displayName, "zh-CN"));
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
    } else {
      button.append(lineIcon(["m12 3 9 5-9 5-9-5z", "m3 12 9 5 9-5", "m3 16 9 5 9-5"], "site-all-icon"));
    }
    button.append(el("span", "site-chip-name", site.displayName || site.name));
    if (!site.key) button.append(el("span", "site-chip-count", String(site.count)));
    button.addEventListener("click", () => selectSite(site.key));
    return button;
  });
  siteFilters.replaceChildren(...buttons);
  if (others.length) {
    const more = el("select", "site-chip");
    more.setAttribute("aria-label", "更多来源网站");
    more.append(new Option("更多网站", ""), ...others.map(site => new Option(site.displayName, site.key)));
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
    const source = MemoryDetail.sourceIdentity(m.url, m.sourceIcon, m.sourceName);
    if (selectedSite && source.key !== selectedSite) return false;
    if (!query) return true;
    return [m.title, MemoryText.summary(m), MemoryText.content(m), m.site, m.note, source.displayName, source.host].some(v => String(v || "").toLocaleLowerCase().includes(query));
  });
}

function memoryCard(memory) {
  const source = MemoryDetail.sourceIdentity(memory.url, memory.sourceIcon, memory.sourceName);
  if (source.icon === fallbackSiteIcon) source.icon = siteGroups.get(source.key)?.icon || fallbackSiteIcon;
  const card = MemoryCard.create(memory, source);
  const marker = el("span", "memory-check");
  marker.setAttribute("aria-hidden", "true");
  marker.append(lineIcon(["m5 12 4 4L19 6"]));
  card.append(marker);
  return card;
}

const coverTried = new Set();
const coverQueue = [];
let coverActive = 0;
let coverBudget = 0;

async function applyCover(memory, image) {
  const result = await send({ type: "UPDATE_MEMORY", id: memory.id, previewImage: image, previewOrigin: "cover" });
  if (!result?.ok || result.unchanged) return;
  const card = [...list.children].find(node => node.dataset.memoryId === memory.id);
  if (!card) return;
  const replacement = memoryCard({ ...memory, previewImage: image, previewOrigin: "cover" });
  card.replaceWith(replacement);
  updateSelectionUI();
}

function pumpCovers() {
  while (coverActive < 2 && coverQueue.length) {
    const job = coverQueue.shift();
    coverActive++;
    MemoryCoverFetch.resolve(job.memory.url, job.memory.title).then(result => {
      if (result && result.image) return applyCover(job.memory, result.image);
    }).catch(() => {}).finally(() => { coverActive--; pumpCovers(); });
  }
}

function enqueueCover(memory) {
  if (coverBudget >= 12 || coverTried.has(memory.id)) return;
  coverTried.add(memory.id);
  coverBudget++;
  coverQueue.push({ memory });
  pumpCovers();
}

// Only visible cards without a cover are fetched, at most a few per visit.
// Failures keep the bookmark placeholder and are not retried this session.
let pendingCoverObserver;
function scheduleCovers(memories) {
  pendingCoverObserver?.disconnect();
  if (!state.previewSettings || state.previewSettings.autoCover === false) return;
  if (!globalThis.MemoryCoverFetch) return;
  const byId = new Map(memories.map(memory => [memory.id, memory]));
  for (const card of list.children) {
    const memory = byId.get(card.dataset.memoryId);
    if (!memory || memory.type !== "page" || !/^https?:/i.test(memory.url || "")) continue;
    if ((memory.previewOrigin === "page-capture" && MemoryDetail.preview(memory)) || MemoryDetail.cover(memory) || coverTried.has(memory.id)) continue;
    // Cards already near the viewport start at once; the rest wait for scroll.
    const rect = card.getBoundingClientRect();
    if (rect.top < innerHeight + 200 && rect.bottom > -200 && rect.width > 0) {
      enqueueCover(memory);
      continue;
    }
    if (!("IntersectionObserver" in window)) continue;
    pendingCoverObserver ??= new IntersectionObserver((entries, observer) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        const memory = state.memories.find(item => item.id === entry.target.dataset.memoryId);
        if (memory && !MemoryDetail.cover(memory)) enqueueCover(memory);
      }
    }, { rootMargin: "200px" });
    pendingCoverObserver.observe(card);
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
  const focusId = list.contains(document.activeElement) ? document.activeElement.dataset.memoryId : null;
  document.getElementById("count").textContent = memories.length + " 条";
  list.replaceChildren(...memories.map(memoryCard));
  if (focusId) [...list.children].find(card => card.dataset.memoryId === focusId)?.focus({ preventScroll: true });
  scheduleCovers(memories);
  empty.hidden = memories.length !== 0;
  document.getElementById("empty-title").textContent = state.memories.length ? "没有匹配的记忆" : "还没有记忆";
  document.getElementById("empty-description").textContent = state.memories.length
    ? "试试其他关键词、类型、网站或合集。"
    : "在网页上打开扩展，点击“记住此页”即可开始。";
  syncSelection(memories);
  updateSelectionUI();
}

function render() {
  const collection = state.collections.find(item => item.id === selectedCollection);
  if (!collection && selectedCollection !== "unfiled" && selectedCollection !== "all") {
    selectedCollection = "all";
    selectedSite = "";
  }
  const inCollection = selectedCollection !== "all";
  document.getElementById("library-heading").hidden = inCollection || showAllCollections;
  document.getElementById("collection-shelf").hidden = inCollection;
  document.getElementById("memory-section").hidden = showAllCollections;
  backToHome.hidden = !inCollection && !showAllCollections;
  document.getElementById("open-search").setAttribute("aria-label", showAllCollections ? "在全部记忆中搜索" : "搜索记忆");
  if (!inCollection) {
    renderShelf();
    if (!showAllCollections) globalThis.MemoryHome?.render(state);
  }
  if (collectionAction) collectionAction.hidden = !inCollection;
  document.dispatchEvent(new Event("memory-library-scope"));
  listTitle.textContent = collection?.name || (inCollection ? "未分类" : "记忆");
  renderSiteFilters();
  renderList();
}

function openCollectionDialog() {
  document.getElementById("collection-status").hidden = true;
  document.getElementById("collection-dialog").showModal();
}

document.querySelector('#collection-dialog button[value="cancel"]').addEventListener("click", () => document.getElementById("collection-dialog").close());
document.getElementById("shelf-all").addEventListener("click", () => {
  if (selecting) setSelecting(false);
  showAllCollections = true;
  render();
  backToHome.focus({ preventScroll: true });
  window.scrollTo(0, 0);
});
backToHome.addEventListener("click", () => enterCollection("all"));
document.getElementById("open-search").addEventListener("click", () => {
  if (showAllCollections) enterCollection("all");
  search.focus();
  search.scrollIntoView({ block: "center" });
});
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
    input.value = "";
    document.getElementById("collection-dialog").close();
    enterCollection(result.collection.id);
  } catch (error) {
    status.textContent = error.message;
    status.hidden = false;
  } finally {
    submit.disabled = false;
  }
});

const selectButton = document.getElementById("select-mode");
const cancelSelection = document.getElementById("batch-cancel");

selectButton.addEventListener("click", () => {
  setSelecting(true);
  cancelSelection.focus({ preventScroll: true });
});
cancelSelection.addEventListener("click", () => {
  setSelecting(false);
  selectButton.focus({ preventScroll: true });
});
document.getElementById("select-all").addEventListener("click", () => {
  if (selected.size === list.children.length) selected.clear();
  else for (const card of list.children) selected.add(card.dataset.memoryId);
  updateSelectionUI();
});

let press;
let heldCardId;
function cancelCardPress() {
  clearTimeout(press?.timer);
  press = null;
}

list.addEventListener("pointerdown", event => {
  if (!event.isPrimary) {
    cancelCardPress();
    return;
  }
  heldCardId = "";
  if (selecting || event.button !== 0) return;
  const card = event.target.closest(".memory-card");
  if (!card) return;
  const id = card.dataset.memoryId;
  const timer = setTimeout(() => {
    if (![...list.children].some(item => item.dataset.memoryId === id)) return cancelCardPress();
    heldCardId = id;
    selected.add(id);
    setSelecting(true);
  }, 480);
  press = { pointerId: event.pointerId, type: event.pointerType, x: event.clientX, y: event.clientY, timer };
});
window.addEventListener("pointermove", event => {
  if (event.pointerId === press?.pointerId && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 10) cancelCardPress();
}, { passive: true });
for (const type of ["pointerup", "pointercancel"]) {
  window.addEventListener(type, event => {
    if (event.pointerId === press?.pointerId) cancelCardPress();
  }, { passive: true });
}
window.addEventListener("scroll", cancelCardPress, { passive: true, capture: true });
window.addEventListener("blur", cancelCardPress);
list.addEventListener("contextmenu", event => {
  if (event.target.closest(".memory-card") && (selecting || event.pointerType === "touch" || press?.type === "touch")) {
    event.preventDefault();
  }
});
list.addEventListener("click", event => {
  if (!selecting) return;
  const card = event.target.closest(".memory-card");
  if (!card) return;
  event.preventDefault();
  if (heldCardId === card.dataset.memoryId || batchBusy) {
    heldCardId = "";
    return;
  }
  if (selected.has(card.dataset.memoryId)) selected.delete(card.dataset.memoryId);
  else selected.add(card.dataset.memoryId);
  updateSelectionUI();
});
list.addEventListener("keydown", event => {
  if (!selecting || event.key !== " " || event.repeat) return;
  const card = event.target.closest(".memory-card");
  if (!card) return;
  event.preventDefault();
  heldCardId = "";
  card.click();
});

document.getElementById("batch-delete").addEventListener("click", async () => {
  const ids = [...selected];
  if (!ids.length || batchBusy || !confirm(`删除选中的 ${ids.length} 条记忆？删除后无法恢复。`)) return;
  batchBusy = true;
  updateSelectionUI();
  try {
    const result = await send({ type: "BATCH_MEMORIES", action: "delete", ids });
    if (!result?.ok) throw new Error(result?.error || "删除失败");
    state = await store.read();
    setSelecting(false);
    render();
    showStatus(`已删除 ${result.changed} 条记忆。`);
  } catch (error) { showStatus(error.message, true); }
  finally { batchBusy = false; updateSelectionUI(); }
});

const batchDialog = document.getElementById("batch-collect-dialog");
const batchGrid = document.getElementById("batch-collection-grid");
const batchForm = document.getElementById("batch-create-form");
const batchName = document.getElementById("batch-collection-name");
const batchHint = document.getElementById("batch-collect-hint");

function showBatchCollections() {
  batchForm.hidden = true;
  batchGrid.hidden = false;
  batchHint.textContent = "选择要添加到的合集。";
}

async function collectSelected(options) {
  const ids = [...selected];
  if (!ids.length || batchBusy) return;
  batchBusy = true;
  batchDialog.setAttribute("aria-busy", "true");
  const controls = [...batchDialog.querySelectorAll("button:not(:disabled), input:not(:disabled)")];
  controls.forEach(control => { control.disabled = true; });
  batchHint.textContent = "正在添加…";
  updateSelectionUI();
  try {
    const result = await send({ type: "BATCH_MEMORIES", action: "collect", ids, ...options });
    if (!result?.ok) throw new Error(result?.error || "添加失败");
    state = await store.read();
    batchDialog.close();
    setSelecting(false);
    render();
    showStatus(result.changed ? `已将 ${result.changed} 条记忆添加到「${result.collection.name}」。` : "所选记忆已在该合集。");
  } catch (error) { batchHint.textContent = error.message; }
  finally {
    controls.forEach(control => { control.disabled = false; });
    batchDialog.removeAttribute("aria-busy");
    batchBusy = false;
    updateSelectionUI();
  }
}

document.getElementById("batch-collect").addEventListener("click", () => {
  if (!selected.size || batchBusy) return;
  const create = createCollectionCard(() => {
    batchGrid.hidden = true;
    batchForm.hidden = false;
    batchHint.textContent = "创建后，所选记忆会立即加入。";
    batchName.value = "";
    batchName.focus();
  });
  const chosen = state.memories.filter(memory => selected.has(memory.id));
  batchGrid.replaceChildren(create, ...state.collections.map(collection => collectionCard(collection,
    () => collectSelected({ collectionId: collection.id }),
    chosen.every(memory => memoryInCollection(memory, collection.id)))));
  showBatchCollections();
  batchDialog.showModal();
});
document.getElementById("batch-collect-close").addEventListener("click", () => batchDialog.close());
document.getElementById("batch-create-back").addEventListener("click", () => {
  showBatchCollections();
  batchGrid.querySelector("button")?.focus();
});
batchDialog.addEventListener("cancel", event => { if (batchBusy) event.preventDefault(); });
batchForm.addEventListener("submit", event => {
  event.preventDefault();
  collectSelected({ collectionName: batchName.value });
});

search.addEventListener("input", renderList);
typeFilter.addEventListener("change", renderList);
document.addEventListener("keydown", event => {
  if (event.key !== "Escape" || !selecting || batchBusy || document.querySelector("dialog[open]")) return;
  setSelecting(false);
});
let renderTimer;
api.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (Object.keys(changes).every(key => key === "homeSuggestions")) return;
  // Batch the writes made while covers are filled in into one re-render.
  clearTimeout(renderTimer);
  renderTimer = setTimeout(async () => {
    try {
      state = await store.read();
      render();
    } catch (error) {
      empty.hidden = false;
      document.getElementById("empty-title").textContent = "记忆读取失败";
      document.getElementById("empty-description").textContent = error.message;
    }
  }, 120);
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
