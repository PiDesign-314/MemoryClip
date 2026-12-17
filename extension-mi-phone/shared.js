const api = globalThis.chrome || globalThis.browser;

function extensionCall(method, ...args) {
  return new Promise((resolve, reject) => {
    let finished = false;
    const done = value => {
      if (finished) return;
      finished = true;
      const error = globalThis.chrome?.runtime?.lastError;
      error ? reject(new Error(error.message)) : resolve(value);
    };
    try {
      const result = method(...args, done);
      if (result && typeof result.then === "function") {
        result.then(done, error => {
          if (!finished) { finished = true; reject(error); }
        });
      }
    } catch (error) { reject(error); }
  });
}

const store = {
  async read() {
    const data = await extensionCall(api.storage.local.get.bind(api.storage.local), ["memories", "memoryAssets", "collections", "defaultCollectionId", "aiSettings", "soundSettings", "favoriteSettings", "previewSettings", "librarySettings", "unfiledColor"]);
    const collections = data.collections || [];
    return { memories: (data.memories || []).map(item => ({ ...(data.memoryAssets?.[item.id] || {}), ...item })), collections,
      defaultCollectionId: collections.some(collection => collection.id === data.defaultCollectionId) ? data.defaultCollectionId : "",
      aiSettings: normalizeAiSettings(data.aiSettings),
      soundSettings: data.soundSettings || { enabled: true, sound: "shutter", volume: 0.6 },
      favoriteSettings: normalizeFavoriteSettings(data.favoriteSettings),
      previewSettings: normalizePreviewSettings(data.previewSettings),
      librarySettings: normalizeLibrarySettings(data.librarySettings),
      unfiledColor: collectionColor(data.unfiledColor) };
  },
  async write(data) {
    if (Object.hasOwn(data, "memories")) {
      const assets = Object.create(null);
      const memories = data.memories.map(item => {
        const record = { ...item }, images = {};
        for (const key of ['image','previewImage','sourceIcon']) if (typeof record[key] === 'string' && record[key].startsWith('data:image/')) { images[key] = record[key];delete record[key]; }
        if (Object.keys(images).length) assets[item.id] = images;
        return record;
      });
      data = { ...data, memories, memoryAssets: assets, storageVersion: 2 };
    }
    await extensionCall(api.storage.local.set.bind(api.storage.local), data);
  }
};

function send(message) {
  return extensionCall(api.runtime.sendMessage.bind(api.runtime), message);
}

// Model settings keep one active OpenAI-compatible provider record; the
// settings page edits it in place, so reads and writes stay read-modify-write.
function normalizeAiSettings(value) {
  return { provider: typeof value?.provider === "string" ? value.provider : "",
    endpoint: String(value?.endpoint || ""), model: String(value?.model || ""),
    apiKey: String(value?.apiKey || ""), enabled: value?.enabled === true };
}
async function readAiSettings() {
  const raw = await extensionCall(api.storage.local.get.bind(api.storage.local), ["aiSettings"]);
  return normalizeAiSettings(raw?.aiSettings);
}
async function updateAiSettings(patch) {
  const next = normalizeAiSettings({ ...(await readAiSettings()), ...patch });
  await extensionCall(api.storage.local.set.bind(api.storage.local), { aiSettings: next });
  return next;
}

function memoryInCollection(memory, id) {
  const collections = Array.isArray(memory.collectionIds) ? memory.collectionIds : [];
  return id === "all" || (id === "unfiled" ? !collections.length : collections.includes(id));
}

function cleanUrl(value) {
  try {
    const url = new URL(value);
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid)/i.test(key)) url.searchParams.delete(key);
    }
    return url.toString();
  } catch { return value; }
}

function memoryPageKey(value) {
  try {
    const key = globalThis.MemorySites?.pageKey?.(value);
    if (key) return key;
  } catch {}
  try {
    const url = new URL(value);
    const note = /(^|\.)xiaohongshu\.com$/i.test(url.hostname) &&
      url.pathname.match(/^\/(?:explore|discovery\/item|search_result)\/([a-f0-9]{24})(?:\/|$)/i);
    if (note) return "xiaohongshu:" + note[1].toLowerCase();
  } catch {}
  return cleanUrl(value);
}

function normalizeFavoriteSettings(value) {
  return { syncUncollect: value?.syncUncollect === true,
    ignoredSites: globalThis.MemorySites?.normalizeList?.(value?.ignoredSites) || [] };
}

// Page previews default to the live inline frame; users can switch to the
// bookmark card per detail page or turn it off in settings.
function normalizePreviewSettings(value) {
  return { embed: value?.embed !== false, autoCover: value?.autoCover !== false };
}
async function readPreviewSettings() {
  const raw = await extensionCall(api.storage.local.get.bind(api.storage.local), ["previewSettings"]);
  return normalizePreviewSettings(raw?.previewSettings);
}
async function updatePreviewSettings(patch) {
  const next = { ...(await readPreviewSettings()), ...patch };
  await extensionCall(api.storage.local.set.bind(api.storage.local), { previewSettings: next });
  return next;
}

// The folder is the default. Keep an explicit thumbnail-grid preference.
function normalizeLibrarySettings(value) {
  return { collectionView: value?.collectionView === "list" ? "list" : "folder" };
}
async function readLibrarySettings() {
  const raw = await extensionCall(api.storage.local.get.bind(api.storage.local), ["librarySettings"]);
  return normalizeLibrarySettings(raw?.librarySettings);
}
async function updateLibrarySettings(patch) {
  const next = { ...(await readLibrarySettings()), ...patch };
  next.collectionView = normalizeLibrarySettings(next).collectionView;
  await extensionCall(api.storage.local.set.bind(api.storage.local), { librarySettings: next });
  return next;
}

// Read-modify-write of the single favoriteSettings record, so the settings page
// and the uncollect switch cannot overwrite each other's field.
async function readFavoriteSettings() {
  const raw = await extensionCall(api.storage.local.get.bind(api.storage.local), ["favoriteSettings"]);
  return normalizeFavoriteSettings(raw?.favoriteSettings);
}
async function updateFavoriteSettings(patch) {
  const next = { ...(await readFavoriteSettings()), ...patch };
  next.ignoredSites = normalizeFavoriteSettings(next).ignoredSites;
  await extensionCall(api.storage.local.set.bind(api.storage.local), { favoriteSettings: next });
  return next;
}

function safeText(value, max = 20000) {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
}

function collectionNameKey(name) {
  return name.normalize("NFKC").replace(/\s+/g, "").toLowerCase();
}

function collectionColor(value) {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : "";
}

function preserveText(value, max = 20000) {
  return String(value || "").replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
}

function formatDate(value) {
  return new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "short", day: "numeric" }).format(new Date(value));
}
