/* Local folder storage. The chosen directory holds memory-clip.json (text and
   collections) plus images/ (screenshots and covers); storage.local keeps a
   derived cache so every page can still read synchronously. File handles live
   in IndexedDB, which is how a page hands the picker result to the worker. */
(() => {
  const DB_NAME = 'memory-clip-folder';
  const MANIFEST = 'memory-clip.json';
  const IMAGE_DIR = 'images';
  const FORMAT = 'memory-clip-library';
  const VERSION = 1;
  const SLOTS = ['image', 'previewImage', 'sourceIcon'];
  const MIME = { png: 'png', jpg: 'jpeg', jpeg: 'jpeg', webp: 'webp' };
  const EXT = { png: 'png', jpeg: 'jpg', webp: 'webp' };

  let dbPromise;
  const db = () => dbPromise || (dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('当前环境不支持本地文件夹记录。')); return; }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const base = request.result;
      if (!base.objectStoreNames.contains('handles')) base.createObjectStore('handles');
      if (!base.objectStoreNames.contains('state')) base.createObjectStore('state');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('无法打开本地记录。'));
  }));
  async function read(storeName, key) {
    const base = await db();
    return new Promise((resolve, reject) => {
      const request = base.transaction(storeName, 'readonly').objectStore(storeName).get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  async function write(storeName, key, value) {
    const base = await db();
    return new Promise((resolve, reject) => {
      const tx = base.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('无法记录文件夹状态。'));
    });
  }
  async function drop(storeName, key) {
    const base = await db();
    return new Promise((resolve, reject) => {
      const tx = base.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('无法清除文件夹记录。'));
    });
  }
  const state = () => read('state', 'meta').then(value => value || {});
  const saveState = value => write('state', 'meta', value);
  const rootHandle = () => read('handles', 'root');

  async function permission(handle) {
    if (!handle) return 'missing';
    if (typeof handle.queryPermission !== 'function') return 'granted';
    try { return await handle.queryPermission({ mode: 'readwrite' }); } catch { return 'denied'; }
  }
  async function requestPermission() {
    const handle = await rootHandle();
    if (!handle) return 'missing';
    if (typeof handle.requestPermission !== 'function') return permission(handle);
    try { return await handle.requestPermission({ mode: 'readwrite' }); } catch { return 'denied'; }
  }

  function parseDataUrl(value) {
    const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(value || '');
    return match ? { ext: EXT[match[1]], base64: match[2] } : null;
  }
  function base64Of(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode.apply(null, bytes.subarray(index, index + 0x8000));
    return btoa(binary);
  }
  const bytesOf = base64 => Uint8Array.from(atob(base64), character => character.charCodeAt(0));

  async function writeImage(directory, name, base64) {
    const file = await directory.getFileHandle(name, { create: true });
    const writable = await file.createWritable();
    await writable.write(bytesOf(base64));
    await writable.close();
  }

  // Serialize every folder write so two saves cannot interleave their files.
  let queue = Promise.resolve();
  let timer = 0;
  const enqueue = task => { const next = queue.then(task); queue = next.catch(() => {}); return next; };
  function scheduleWrite() {
    clearTimeout(timer);
    timer = setTimeout(() => { timer = 0; flush().catch(() => {}); }, 600);
  }

  async function writeLibrary() {
    const previous = await state();
    if (!previous.connected) return { ok: false, error: '尚未选择本地文件夹。' };
    if (previous.pending) return { ok: false, error: '请先在设置页确认这个文件夹里已有的记忆。' };
    const handle = await rootHandle();
    if (!handle) { await saveState({ ...previous, connected: false }); return { ok: false, error: '找不到上次选择的文件夹，请重新选择。' }; }
    if (await permission(handle) !== 'granted') return { ok: false, permission: true, error: '文件夹需要重新授权后才能写入。' };
    const data = await store.read();
    const images = await handle.getDirectoryHandle(IMAGE_DIR, { create: true });
    const files = new Set(), digests = {}, pending = [];
    const memories = data.memories.map(memory => {
      const record = { ...memory }, assets = {};
      for (const slot of SLOTS) {
        const parsed = parseDataUrl(record[slot]);
        delete record[slot];
        if (!parsed) continue;
        const name = `${memory.id}-${slot}.${parsed.ext}`, key = `${memory.id}:${slot}`;
        assets[slot] = `${IMAGE_DIR}/${name}`;
        files.add(name);
        digests[key] = parsed.base64.length;
        if (previous.assets?.[key] !== parsed.base64.length) pending.push({ name, base64: parsed.base64 });
      }
      if (Object.keys(assets).length) record.assets = assets;
      return record;
    });
    for (const item of pending) await writeImage(images, item.name, item.base64);
    for (const name of previous.files || []) if (!files.has(name)) await images.removeEntry(name).catch(() => {});
    const manifest = { format: FORMAT, version: VERSION, updatedAt: new Date().toISOString(), collections: data.collections, unfiledIndex: data.unfiledIndex, memories };
    const file = await handle.getFileHandle(MANIFEST, { create: true });
    const writable = await file.createWritable();
    await writable.write(JSON.stringify(manifest, null, 2));
    await writable.close();
    const written = await file.getFile();
    await saveState({ ...previous, connected: true, pending: false, folderName: handle.name, updatedAt: manifest.updatedAt, syncedMtime: written.lastModified, files: [...files], assets: digests });
    return { ok: true, folderName: handle.name, memories: memories.length, images: pending.length, updatedAt: manifest.updatedAt };
  }
  const flush = () => enqueue(writeLibrary);

  async function readLibrary() {
    const handle = await rootHandle();
    if (!handle) throw new Error('尚未选择本地文件夹。');
    if (await permission(handle) !== 'granted') throw new Error('文件夹需要重新授权后才能读取。');
    const file = await (await handle.getFileHandle(MANIFEST)).getFile();
    const manifest = JSON.parse(await file.text());
    if (manifest?.format !== FORMAT || manifest.version !== VERSION) throw new Error('这个文件夹里没有记忆夹数据。');
    const images = await handle.getDirectoryHandle(IMAGE_DIR).catch(() => null);
    const memories = [];
    for (const record of Array.isArray(manifest.memories) ? manifest.memories : []) {
      const { assets = {}, ...rest } = record;
      const memory = { ...rest };
      for (const [slot, path] of Object.entries(assets)) {
        if (!images || SLOTS.indexOf(slot) < 0) continue;
        const name = String(path).split('/').pop() || '';
        try {
          const blob = await (await images.getFileHandle(name)).getFile();
          memory[slot] = `data:image/${MIME[name.split('.').pop()] || 'png'};base64,${base64Of(await blob.arrayBuffer())}`;
        } catch { delete memory[slot]; }
      }
      memories.push(memory);
    }
    return { memories, collections: Array.isArray(manifest.collections) ? manifest.collections : [], unfiledIndex: Number.isInteger(manifest.unfiledIndex) ? manifest.unfiledIndex : 0, updatedAt: String(manifest.updatedAt || ''), mtime: file.lastModified, folderName: handle.name };
  }

  async function adopt() {
    const library = await readLibrary();
    await enqueue(() => store.write({ memories: library.memories, collections: library.collections, unfiledIndex: library.unfiledIndex }));
    const previous = await state();
    await saveState({ ...previous, connected: true, pending: false, folderName: library.folderName, updatedAt: library.updatedAt, syncedMtime: library.mtime, files: [], assets: {} });
    return { ok: true, folderName: library.folderName, memories: library.memories.length, collections: library.collections.length, updatedAt: library.updatedAt };
  }

  // The folder wins when someone edited it outside the browser. Our own writes
  // move syncedMtime, so only an outside change looks different.
  let checking = null, lastCheck = 0;
  function maybeAdopt(force = false) {
    if (checking) return checking;
    if (!force && Date.now() - lastCheck < 6000) return Promise.resolve({ skipped: true });
    lastCheck = Date.now();
    checking = (async () => {
      const previous = await state();
      if (!previous.connected || previous.pending) return { skipped: true };
      const handle = await rootHandle();
      if (!handle || await permission(handle) !== 'granted') return { skipped: true, permission: true };
      let file;
      try { file = await (await handle.getFileHandle(MANIFEST)).getFile(); } catch { return { ok: false, error: '文件夹里暂时找不到 memory-clip.json' }; }
      if (file.lastModified === previous.syncedMtime) return { unchanged: true };
      return adopt();
    })().finally(() => { checking = null; });
    return checking;
  }

  async function status() {
    const previous = await state();
    if (!previous.connected) return { connected: false };
    const handle = await rootHandle();
    return { connected: true, folderName: handle?.name || previous.folderName || '', permission: await permission(handle), updatedAt: previous.updatedAt || '', pending: previous.pending === true };
  }

  async function disconnect() {
    await drop('handles', 'root');
    await drop('state', 'meta');
    await drop('handles', 'previous');
    await drop('state', 'previous');
    return { ok: true };
  }

  // Page-side only: the directory picker needs a document with a user gesture.
  // The handle that was in place is kept aside so cancelling a switch restores it.
  async function pick() {
    if (typeof globalThis.showDirectoryPicker !== 'function') throw new Error('当前浏览器不支持选择本地文件夹。');
    const handle = await globalThis.showDirectoryPicker({ id: 'memory-clip', mode: 'readwrite', startIn: 'documents' });
    await write('handles', 'previous', await read('handles', 'root') || null);
    await write('state', 'previous', await state());
    await write('handles', 'root', handle);
    let existing = null;
    try {
      const file = await (await handle.getFileHandle(MANIFEST)).getFile();
      const manifest = JSON.parse(await file.text());
      if (manifest?.format === FORMAT && Array.isArray(manifest.memories)) {
        existing = { memories: manifest.memories.length, collections: Array.isArray(manifest.collections) ? manifest.collections.length : 0 };
      }
    } catch {}
    await saveState({ connected: true, pending: Boolean(existing), folderName: handle.name, files: [], assets: {} });
    return { ok: true, folderName: handle.name, existing };
  }

  async function restorePrevious() {
    const previous = await read('state', 'previous');
    const handle = await read('handles', 'previous');
    if (previous?.connected && handle) {
      await write('handles', 'root', handle);
      await saveState(previous);
    } else {
      await drop('handles', 'root');
      await drop('state', 'meta');
    }
    await drop('handles', 'previous');
    await drop('state', 'previous');
    return { ok: true, restored: Boolean(previous?.connected && handle) };
  }

  async function commitPick() {
    await drop('handles', 'previous');
    await drop('state', 'previous');
  }

  globalThis.FolderStore = { status, flush, scheduleWrite, adopt, maybeAdopt, disconnect, pick, restorePrevious, commitPick, requestPermission, readLibrary };
})();
