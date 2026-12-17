/* Website DOM adapter. No page-world scripts, network interception or history collection. */
(() => {
  const supported = hostname => /(^|\.)xiaohongshu\.com$/i.test(hostname);
  const collectionControl = '#note-page-collect-board-guide, .collect-wrapper';
  function pageOrigin(value) {
    try {
      const url = new URL(value);
      return /^https?:$/.test(url.protocol) && supported(url.hostname) ? url.origin : null;
    } catch { return null; }
  }
  function noteKey(value) {
    try {
      const url = new URL(value);
      if (!pageOrigin(value)) return null;
      return url.pathname.match(/^\/(?:explore|discovery\/item|search_result)\/([a-f0-9]{24})(?:\/|$)/i)?.[1].toLowerCase() || null;
    } catch { return null; }
  }

  function extract(doc = document, loc = location) {
    if (!supported(loc.hostname) || !noteKey(loc.href)) return null;
    const root = doc.querySelector('#noteContainer');
    if (!root || !root.getClientRects().length) return null;
    const title = root.querySelector('#detail-title')?.textContent.trim();
    const content = root.querySelector('#detail-desc')?.textContent.trim();
    if (!title && !content) return null;
    // Keep the access token in the source link. Deduplication uses noteKey instead.
    const images = [...root.querySelectorAll('img')].map(img => ({url:img.currentSrc || img.src,rect:img.getBoundingClientRect()}))
      .filter(img => img.rect.width >= 120 && img.rect.height >= 100).sort((a,b) => b.rect.width*b.rect.height-a.rect.width*a.rect.height);
    const previewUrl = images[0]?.url || root.querySelector('video[poster]')?.poster || '';
    const video = root.querySelector('video');
    let mediaKind = 'image', videoRect = null;
    if (video) {
      mediaKind = 'video';
      const rect = video.getBoundingClientRect();
      if (rect.width >= 200 && rect.height >= 160) {
        videoRect = { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) };
      }
    }
    return { title: title || content.slice(0, 80), url: loc.href, previewUrl,
      description: '', content: [title, content].filter(Boolean).join('\n').slice(0, 20000), mediaKind, videoRect };
  }

  function collected(button) {
    const use = button?.querySelector('use');
    const href = use?.getAttribute('href') || use?.getAttribute('xlink:href') || '';
    const icon = href.split('#')[1];
    if (icon === 'collected') return true;
    if (icon === 'collect') return false;
    const pressed = button?.getAttribute('aria-pressed');
    return pressed === 'true' ? true : pressed === 'false' ? false : null;
  }

  function favoriteCount(button) {
    const label = (button.querySelector('.count') || button).textContent.trim();
    if (/^收藏$/.test(label)) return 0;
    if (!/^(?:\d{1,7}|\d{1,3}(?:,\d{3})+)$/.test(label)) return null;
    return Number(label.replace(/,/g, ''));
  }

  function install({ doc = document, loc = location, save, remove, shouldSyncUncollect = () => false, feedback, notify,
    Observer = MutationObserver, timeoutMs = 8000, settleMs = 200, silentSettleMs = 900 } = {}) {
    if (!supported(loc.hostname)) return () => {};
    let pending;
    const mark = state => doc.documentElement?.setAttribute('data-memory-xhs-state', state);
    doc.documentElement?.setAttribute('data-memory-xhs-version', '0.9.25');
    mark('ready');
    const successText = (node, action) => node?.nodeType === 1 &&
      (action === 'failed' ? /^(?:取消收藏失败|取消失败|操作失败|网络异常|请稍后重试)[！!。]?\s*$/
        : action === 'remove' ? /^(?:取消收藏成功|已取消收藏|取消成功)[！!。]?\s*$/ : /^收藏成功[！!。]?\s*$/).test(node.textContent.trim()) &&
      node.getClientRects().length > 0;
    const successNodes = (node, action) => {
      if (node?.nodeType === 3) node = node.parentElement;
      if (node?.nodeType !== 1) return [];
      return [node, ...node.querySelectorAll('div, span, p, [role="status"], [role="alert"]')].filter(el => successText(el, action));
    };
    function clear() {
      if (!pending) return;
      pending.observer.disconnect();
      clearTimeout(pending.timeout);
      clearTimeout(pending.settle);
      pending = null;
    }
    function sameNote(p) {
      return noteKey(loc.href) === p.note && p.root.isConnected &&
        p.root === doc.querySelector('#noteContainer') && p.root.getClientRects().length > 0;
    }
    function currentControl(p) {
      if (p.root.contains(p.button) && p.button.getClientRects().length) return p.button;
      const buttons = [...p.root.querySelectorAll(collectionControl)].filter(button =>
        !button.parentElement.closest(collectionControl) && button.getClientRects().length && collected(button) !== null);
      return buttons.length === 1 ? buttons[0] : null;
    }
    function evidence(p) {
      const button = currentControl(p);
      if (!button || button.getAttribute('aria-busy') === 'true' ||
          collected(button) !== (p.action === 'save')) return 0;
      if (p.confirmed) return settleMs;
      // Some video panels only update the icon and count, with no success toast.
      if (p.action === 'remove' && p.count > 0 && favoriteCount(button) === p.count - 1) return silentSettleMs;
      return 0;
    }
    function check() {
      const p = pending;
      if (!p) return;
      if (!sameNote(p)) { mark('note-changed'); clear(); return; }
      if (p.failed) {
        mark('failed');
        clear();
        notify('小红书未完成取消收藏，已保留原有记忆。');
        return;
      }
      const wait = evidence(p);
      if (!wait) {
        clearTimeout(p.settle);
        p.settle = undefined;
        return;
      }
      if (p.settle != null) return;
      p.settle = setTimeout(async () => {
        p.settle = undefined;
        if (pending !== p || !sameNote(p) || !evidence(p)) return;
        clear();
        mark('saving');
        try {
          const result = await (p.action === 'remove' ? remove(p.page) : save({ ...p.page, type: 'page', source: 'xiaohongshu-favorite' }));
          if (!result?.ok) throw new Error(result?.error || '保存失败');
          if (p.action === 'remove') { mark(result.skipped ? 'sync-disabled' : 'removed');if (result.removed) feedback('removed'); }
          else { mark(result.duplicate ? 'duplicate' : 'saved');feedback(result.duplicate ? 'duplicate' : 'success', result.memory); }
        } catch (error) { mark('save-error'); notify((p.action === 'remove' ? '小红书已取消收藏，但记忆同步失败：' : '小红书已收藏，但记忆保存失败：') + error.message); }
      }, wait);
    }
    function onClick(event) {
      if (!event.isTrusted) return;
      const target = event.target?.nodeType === 1 ? event.target : event.target?.parentElement;
      const control = target?.closest(collectionControl);
      const button = control?.closest('#note-page-collect-board-guide') || control;
      const root = button?.closest('#noteContainer');
      const note = noteKey(loc.href);
      if (!root || root !== doc.querySelector('#noteContainer') || !root.getClientRects().length || !note) return;
      mark('clicked');
      clear();
      // Observe in capture phase, before the site's handler changes the icon.
      const before = collected(button);
      mark('before-' + before);
      if (before === null) { notify('暂时无法识别此收藏按钮，请用扩展按钮保存。');return; }
      if (before === true && (!shouldSyncUncollect() || !remove)) return;
      const action = before ? 'remove' : 'save';
      const page = action === 'remove' ? { url: loc.href } : extract(doc, loc);
      if (!page) { notify('暂时无法读取这篇笔记，请用扩展按钮保存。'); return; }
      const existing = new WeakSet(successNodes(doc.body, action));
      const existingFailures = new WeakSet(action === 'remove' ? successNodes(doc.body, 'failed') : []);
      const count = action === 'remove' ? favoriteCount(button) : null;
      const observer = new Observer(records => {
        if (!pending) return;
        for (const record of records) {
          // Only fresh success text counts; stale toasts and comment text do not.
          const nodes = record.type === 'characterData' ? [record.target] : [...record.addedNodes];
          for (const node of nodes) {
            if (successNodes(node, action).some(el => !existing.has(el))) pending.confirmed = true;
            if (action === 'remove' && successNodes(node, 'failed').some(el => !existingFailures.has(el))) pending.failed = true;
          }
        }
        check();
      });
      pending = { button, root, note, page, action, count, observer, confirmed: false, failed: false };
      mark('waiting');
      observer.observe(doc.body, { childList: true, subtree: true, characterData: true, attributes: true,
        attributeFilter: ['href', 'xlink:href', 'aria-pressed', 'aria-busy'] });
      pending.timeout = setTimeout(() => {
        const unchanged = pending && sameNote(pending);
        clear();
        if (unchanged) notify(action === 'remove' ? '未确认取消收藏成功，已保留原有记忆。' : '未确认小红书收藏成功；如需保存，请点击扩展中的“记住此页”。');
      }, timeoutMs);
    }
    doc.addEventListener('click', onClick, true);
    return () => { clear(); doc.removeEventListener('click', onClick, true); };
  }
  globalThis.MemoryXhs = { pageOrigin, noteKey, extract, collected, install };
})();
