// folder.js unit test: the browser-fixture runner cannot finish IndexedDB work
// under headless virtual time, so this runs the real module against a tiny
// IndexedDB shim, an in-memory directory handle and a callback-style storage mock.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");
const wait = () => new Promise(resolve => setTimeout(resolve, 5));

function indexedDbShim() {
  const databases = new Map();
  return {
    open(name) {
      const request = {};
      setTimeout(() => {
        let db = databases.get(name);
        if (!db) {
          db = {
            stores: new Map(),
            objectStoreNames: { contains: storeName => db.stores.has(storeName) },
            createObjectStore(storeName) { db.stores.set(storeName, new Map()); return {}; },
            transaction(storeName, mode) { return transaction(db, storeName, mode === "readwrite"); },
          };
          databases.set(name, db);
        }
        request.result = db;
        request.onupgradeneeded?.();
        request.onsuccess?.();
      }, 0);
      return request;
    },
  };
}

function transaction(db, storeName, write) {
  const data = db.stores.get(storeName);
  const tx = {};
  tx.objectStore = () => ({
    get(key) {
      const request = {};
      setTimeout(() => { request.result = data.get(key); request.onsuccess?.(); }, 0);
      return request;
    },
    put(value, key) { if (!write) throw new Error("readonly transaction"); data.set(key, value); },
    delete(key) { if (!write) throw new Error("readonly transaction"); data.delete(key); },
  });
  setTimeout(() => tx.oncomplete?.(), write ? 1 : 0);
  return tx;
}

class MockFileHandle {
  constructor(directory, name) { this.kind = "file"; this.name = name; this.directory = directory; }
  async getFile() {
    const entry = this.directory.files[this.name];
    if (!entry) throw new DOMException("missing", "NotFoundError");
    return { lastModified: entry.mtime, text: async () => new TextDecoder().decode(entry.bytes), arrayBuffer: async () => entry.bytes.slice().buffer };
  }
  async createWritable() {
    const directory = this.directory, name = this.name;
    let buffer = new Uint8Array(0);
    return {
      async write(value) { buffer = typeof value === "string" ? new TextEncoder().encode(value) : value; },
      async close() { directory.files[name] = { bytes: buffer, mtime: ++directory.clock }; },
    };
  }
}

class MockDirectoryHandle {
  constructor(name) { this.kind = "directory"; this.name = name; this.files = {}; this.directories = {}; this.clock = 1; this.permission = "granted"; }
  async queryPermission() { return this.permission; }
  async requestPermission() { this.permission = "granted"; return "granted"; }
  async getFileHandle(name, options = {}) {
    if (!this.files[name]) {
      if (!options.create) throw new DOMException("missing", "NotFoundError");
      this.files[name] = { bytes: new Uint8Array(0), mtime: 0 };
    }
    return new MockFileHandle(this, name);
  }
  async getDirectoryHandle(name, options = {}) {
    if (!this.directories[name]) {
      if (!options.create) throw new DOMException("missing", "NotFoundError");
      this.directories[name] = new MockDirectoryHandle(name);
    }
    return this.directories[name];
  }
  async removeEntry(name) { delete this.files[name]; }
  touch(name, text) { this.files[name] = { bytes: new TextEncoder().encode(text), mtime: ++this.clock }; }
  manifest() { return JSON.parse(new TextDecoder().decode(this.files["memory-clip.json"].bytes)); }
}

function loadFolder() {
  const stored = {
    memories: [{ id: "one", type: "page", title: "第一页", url: "https://example.com/one", createdAt: "2026-12-01T00:00:00Z", note: "备注", collectionIds: ["c1"] }],
    memoryAssets: { one: { previewImage: "data:image/png;base64," + Buffer.from("preview-bytes").toString("base64") } },
    collections: [{ id: "c1", name: "合集一", color: "#0071e3" }],
  };
  globalThis.indexedDB = indexedDbShim();
  globalThis.store = {
    async read() {
      return {
        memories: stored.memories.map(item => ({ ...(stored.memoryAssets[item.id] || {}), ...item })),
        collections: structuredClone(stored.collections),
      };
    },
    async write(data) {
      const assets = {};
      stored.memories = data.memories.map(item => {
        const record = { ...item }, images = {};
        for (const key of ["image", "previewImage", "sourceIcon"]) {
          if (typeof record[key] === "string" && record[key].startsWith("data:image/")) { images[key] = record[key]; delete record[key]; }
        }
        if (Object.keys(images).length) assets[item.id] = images;
        return record;
      });
      stored.memoryAssets = assets;
      stored.collections = structuredClone(data.collections || []);
      return stored;
    },
  };
  vm.runInThisContext(fs.readFileSync(path.join(ROOT, "extension/folder.js"), "utf8"), { filename: "folder.js" });
  return stored;
}

test("folder.js keeps memory-clip.json and images in step with the cache", async () => {
  const stored = loadFolder();
  const directory = new MockDirectoryHandle("我的记忆");
  globalThis.showDirectoryPicker = async () => directory;

  const picked = await FolderStore.pick();
  assert.equal(picked.existing, null, "empty folder reported existing data");
  const status = await FolderStore.status();
  assert.equal(status.connected, true);
  assert.equal(status.folderName, "我的记忆");
  assert.equal(status.pending, false);

  const written = await FolderStore.flush();
  assert.equal(written.ok, true);
  assert.equal(written.memories, 1);
  const manifest = directory.manifest();
  assert.equal(manifest.format, "memory-clip-library");
  assert.equal(manifest.version, 1);
  assert.equal(manifest.collections.length, 1);
  assert.equal(manifest.memories.length, 1);
  assert.equal(JSON.stringify(manifest).includes("data:image"), false, "manifest embedded image data");
  assert.equal(manifest.memories[0].assets.previewImage, "images/one-previewImage.png");
  assert.ok(directory.directories.images.files["one-previewImage.png"], "image file missing");

  const again = await FolderStore.flush();
  assert.equal(again.ok, true);
  assert.equal(again.images, 0, "unchanged library rewrote images");

  // An outside edit wins on the next check, and images come back as data URLs.
  manifest.memories.push({ id: "two", type: "page", title: "外部新增", url: "https://example.com/two", createdAt: "2026-12-02T00:00:00Z", collectionIds: [] });
  manifest.updatedAt = "2026-12-08T05:00:00.000Z";
  directory.touch("memory-clip.json", JSON.stringify(manifest));
  const adopted = await FolderStore.maybeAdopt(true);
  assert.equal(adopted.ok, true);
  assert.equal(adopted.memories, 2);
  const cached = await store.read();
  assert.equal(cached.memories.length, 2);
  assert.ok(cached.memories[0].previewImage.startsWith("data:image/png;base64,"), "adopted cache lost images");

  const synced = await FolderStore.flush();
  assert.equal(synced.ok, true);
  assert.equal(directory.manifest().memories.length, 2, "folder not rewritten after adopt");

  // A lapsed permission blocks writes and reads instead of failing silently.
  directory.permission = "prompt";
  const blocked = await FolderStore.flush();
  assert.equal(blocked.ok, false);
  assert.equal(blocked.permission, true);
  assert.match(blocked.error, /授权/);
  const skipped = await FolderStore.maybeAdopt(true);
  assert.equal(skipped.skipped, true);
  assert.equal(skipped.permission, true);
  directory.permission = "granted";

  // Deleted memories take their image files with them.
  stored.memories = stored.memories.filter(item => item.id === "one");
  stored.memoryAssets = { one: stored.memoryAssets.one };
  await FolderStore.flush();
  assert.equal(directory.manifest().memories.length, 1);
  assert.equal(Object.keys(directory.directories.images.files).length, 1, "stale image file left behind");

  await FolderStore.disconnect();
  assert.equal((await FolderStore.status()).connected, false);
  const off = await FolderStore.flush();
  assert.equal(off.ok, false);
  assert.match(off.error, /文件夹/);
  await wait();
});

test("cancelling a folder switch keeps the previous one", async () => {
  loadFolder();
  const first = new MockDirectoryHandle("第一个");
  globalThis.showDirectoryPicker = async () => first;
  await FolderStore.pick();
  await FolderStore.flush();
  await FolderStore.commitPick();

  const second = new MockDirectoryHandle("第二个");
  second.touch("memory-clip.json", JSON.stringify({ format: "memory-clip-library", version: 1, updatedAt: "2026-12-01T00:00:00.000Z", collections: [], memories: [{ id: "old", type: "page", title: "旧", url: "https://example.com/old", createdAt: "2026-12-01T00:00:00Z", collectionIds: [] }] }));
  globalThis.showDirectoryPicker = async () => second;
  const picked = await FolderStore.pick();
  assert.equal(picked.existing.memories, 1, "switch did not detect the second folder");

  const restored = await FolderStore.restorePrevious();
  assert.equal(restored.ok, true);
  assert.equal(restored.restored, true, "previous folder was not restored");
  const status = await FolderStore.status();
  assert.equal(status.folderName, "第一个");
  assert.equal(status.pending, false);
  const written = await FolderStore.flush();
  assert.equal(written.ok, true);
  assert.equal(written.folderName, "第一个");
  await wait();
});

test("folder.js refuses to write before the folder content is confirmed", async () => {
  loadFolder();
  const directory = new MockDirectoryHandle("旧文件夹");
  directory.touch("memory-clip.json", JSON.stringify({ format: "memory-clip-library", version: 1, updatedAt: "2026-12-01T00:00:00.000Z", collections: [], memories: [{ id: "old", type: "page", title: "旧", url: "https://example.com/old", createdAt: "2026-12-01T00:00:00Z", collectionIds: [] }] }));
  globalThis.showDirectoryPicker = async () => directory;

  const picked = await FolderStore.pick();
  assert.equal(picked.existing.memories, 1, "existing library not detected");
  assert.equal((await FolderStore.status()).pending, true);
  const blocked = await FolderStore.flush();
  assert.equal(blocked.ok, false);
  assert.match(blocked.error, /确认/);
  const adopted = await FolderStore.adopt();
  assert.equal(adopted.ok, true);
  assert.equal(adopted.memories, 1);
  assert.equal((await FolderStore.status()).pending, false);
  await wait();
});
