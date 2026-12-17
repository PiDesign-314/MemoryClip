/* Favourite detection: one trusted-click listener, declarative per-site rules,
   and a generic fallback so a new site needs no change to the listener itself.
   No page-world scripts, network interception or history collection. */
(() => {
  const Sites = globalThis.MemorySites;
  if (!Sites) return;

  const DEFAULT_TIMEOUT = 8000;
  const DEFAULT_SETTLE = 240;
  const COLLECTED_TEXT = /已收藏|取消收藏|已追番|取消追番|已追剧|取消追剧/;
  const NOT_CONTROL_TEXT = /收藏夹|我的收藏|收藏列表|收藏成功|取消收藏成功|收藏失败/;
  const GLOBAL_TOAST = {
    success: [/^(?:已收藏|收藏成功|已添加到收藏夹|已取消收藏|取消收藏成功)[！!。]?$/],
    failure: [/^(?:收藏失败|操作失败|请先登录|登录后(?:即可)?收藏)[！!。]?$/]
  };

  const text = value => String(value || "").replace(/\s+/g, " ").trim();
  const lead = value => String(value || "").replace(/^[^0-9A-Za-z\u4e00-\u9fa5]+/, "");
  const paragraph = value => String(value || "").replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, 20000);
  const className = el => {
    const value = el && el.className;
    return typeof value === "string" ? value : (value && value.baseVal) || "";
  };
  const isCollectedText = value => COLLECTED_TEXT.test(value);
  const isCollectText = value => !COLLECTED_TEXT.test(value) && /^(?:收藏|追番|追剧|加入收藏)/.test(value);

  function labelOf(el) {
    const aria = text(el && el.getAttribute && el.getAttribute("aria-label")).slice(0, 40);
    // The visible text is often just a counter ("1.6万"); the accessible
    // label usually lives in title, e.g. Bilibili's title="收藏（E）".
    const title = text(el && el.getAttribute && el.getAttribute("title")).slice(0, 40);
    // Large containers are never a single favourite control; avoid serialising
    // a whole article just to reject it.
    if (!el || el.childElementCount > 12) return text(aria + " " + title).slice(0, 48);
    return text(aria + " " + title + " " + el.textContent).slice(0, 48);
  }

  // Only a control whose label is about favouriting can start an action. This is
  // what keeps 点赞 / 投币 / 关注 / 收藏夹 menus from being mistaken for a save.
  function controlLabel(value) {
    if (!value || value.length > 24) return null;
    const label = lead(value);
    if (NOT_CONTROL_TEXT.test(label)) return null;
    if (isCollectedText(label)) return "collected";
    if (isCollectText(label)) return "collect";
    return null;
  }

  function isControlLike(el) {
    if (!el || el.nodeType !== 1) return false;
    const tag = el.tagName;
    if (tag === "BUTTON" || tag === "A") return true;
    if (el.getAttribute("role") === "button") return true;
    if (el.hasAttribute("aria-pressed") || el.hasAttribute("aria-checked") || el.hasAttribute("aria-label") ||
      el.hasAttribute("title") || el.hasAttribute("tabindex")) return true;
    return /btn|button|collect|fav|tool-item|action|operate|star/i.test(className(el));
  }

  function toastPatterns(adapter, kind) {
    return (adapter && adapter.toast && adapter.toast[kind]) || GLOBAL_TOAST[kind] || [];
  }

  function toastNodes(root, adapter, kind) {
    const patterns = toastPatterns(adapter, kind);
    if (!patterns.length || !root) return [];
    if (root.nodeType === 3) root = root.parentElement;
    if (!root || root.nodeType !== 1) return [];
    const candidates = [root];
    if (root.querySelectorAll) {
      for (const el of root.querySelectorAll("div, span, p, i, [role='status'], [role='alert']")) {
        // A toast is a short leaf; skip wrappers to keep this bounded on big subtrees.
        if (el.childElementCount <= 3) candidates.push(el);
      }
    }
    return candidates.filter(el => {
      const value = text(el.textContent);
      return value.length > 0 && value.length <= 30 && patterns.some(pattern => pattern.test(value)) &&
        (!el.getClientRects || el.getClientRects().length > 0);
    });
  }

  const toastMatches = (node, adapter, kind) => toastNodes(node, adapter, kind).length > 0;

  function readState(el, adapter) {
    if (!el) return null;
    try {
      const custom = adapter && adapter.state && adapter.state(el);
      if (custom === true || custom === false) return custom;
    } catch {}
    const nodes = [el, ...(el.querySelectorAll ? el.querySelectorAll("[aria-pressed], [aria-checked], [data-collected], [data-state]") : [])];
    for (const node of nodes) {
      const pressed = node.getAttribute && node.getAttribute("aria-pressed");
      if (pressed === "true") return true;
      if (pressed === "false") return false;
      const checked = node.getAttribute && node.getAttribute("aria-checked");
      if (checked === "true") return true;
      if (checked === "false") return false;
      const data = node.getAttribute && (node.getAttribute("data-collected") || node.getAttribute("data-state"));
      if (data != null) {
        const value = String(data).toLowerCase();
        if (/^(?:true|1|collected|on|active|faved)$/.test(value)) return true;
        if (/^(?:false|0|none|off|uncollected)$/.test(value)) return false;
      }
    }
    const value = lead(text(el.textContent).slice(0, 40));
    if (isCollectedText(value)) return true;
    if (isCollectText(value)) return false;
    const use = el.querySelector && el.querySelector("use");
    const icon = ((use && (use.getAttribute("href") || use.getAttribute("xlink:href"))) || "").split("#")[1] || "";
    if (/collected|faved|active|filled/i.test(icon)) return true;
    if (/collect|star|fav/i.test(icon)) return false;
    const classes = className(el) + " " + className(el.firstElementChild);
    if (/(?:^|[\s_-])(?:on|active|checked|selected|collected|faved)(?:$|[\s_-])/i.test(classes)) return true;
    return null;
  }

  function fingerprint(el) {
    return [text(el.textContent).slice(0, 40), el.getAttribute("aria-pressed"), el.getAttribute("title"), className(el),
      (el.querySelector("use") && el.querySelector("use").getAttribute("href")) || ""].join("|");
  }

  function resolveControl(target, adapter, doc) {
    let el = target && target.nodeType === 3 ? target.parentElement : target;
    if (!el || el.nodeType !== 1) return null;
    if (el.closest && el.closest("#mi-memory-save-feedback")) return null;
    const trusted = (adapter && adapter.trustedSelectors) || [];
    for (const selector of (adapter && adapter.controlSelectors) || []) {
      const hit = el.closest && el.closest(selector);
      if (!hit) continue;
      // A site-specific class such as .video-fav or .tool-item-collect already
      // states the intent, so a counter-only label must not reject it.
      if (trusted.includes(selector) || controlLabel(labelOf(hit))) return hit;
    }
    for (let depth = 0; el && depth < 5; depth++, el = el.parentElement) {
      if (el === doc.body || el === doc.documentElement) break;
      if (isControlLike(el) && controlLabel(labelOf(el))) return el;
    }
    return null;
  }

  function videoRegion(doc) {
    const videos = [...(doc.querySelectorAll ? doc.querySelectorAll("video") : [])]
      .map(video => ({ video, rect: video.getBoundingClientRect() }))
      .filter(item => item.rect.width >= 200 && item.rect.height >= 160)
      .sort((a, b) => b.rect.width * b.rect.height - a.rect.width * a.rect.height);
    if (!videos.length) return null;
    const rect = videos[0].rect;
    return { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) };
  }

  function mediaKindOf(doc) {
    if (videoRegion(doc)) return "video";
    const large = [...(doc.querySelectorAll ? doc.querySelectorAll("img") : [])]
      .filter(img => (img.naturalWidth || 0) >= 600 && (img.naturalHeight || 0) >= 600).length;
    return large >= 3 ? "image" : "page";
  }

  function genericPage(doc, loc) {
    const main = doc.querySelector("article, main, [role='main']") || doc.body;
    const canonical = doc.querySelector('link[rel="canonical"]')?.href;
    const description = doc.querySelector('meta[name="description"], meta[property="og:description"]')?.content || "";
    const cover = doc.querySelector('meta[property="og:image"], meta[name="twitter:image"]')?.content;
    let previewUrl = "";
    try { if (cover) previewUrl = new URL(cover, loc.href).href; } catch {}
    return {
      title: doc.title,
      url: canonical && /^https?:/.test(canonical) ? canonical : loc.href,
      description,
      previewUrl,
      content: paragraph(main && main.innerText),
      mediaKind: mediaKindOf(doc),
      videoRect: videoRegion(doc)
    };
  }

  function sitePage(doc, loc, extra = {}) {
    const title = text(extra.title || (doc.querySelector('meta[property="og:title"]') || {}).content || doc.title).slice(0, 180);
    if (!title) return null;
    const description = text(extra.description || (doc.querySelector('meta[name="description"], meta[property="og:description"]') || {}).content);
    const cover = extra.cover || (doc.querySelector('meta[property="og:image"]') || {}).content;
    let previewUrl = "";
    try { if (cover) previewUrl = new URL(cover, loc.href).href; } catch {}
    return { title, url: loc.href, description, previewUrl,
      content: [title, paragraph(extra.body)].filter(Boolean).join("\n").slice(0, 20000),
      mediaKind: extra.mediaKind || mediaKindOf(doc), videoRect: videoRegion(doc) };
  }

  function bilibiliPage(doc, loc) {
    const title = text(doc.querySelector("h1.video-title")?.textContent || doc.querySelector(".video-title")?.textContent) ||
      text(doc.title).replace(/[_-]哔哩哔哩.*$/, "");
    const body = doc.querySelector(".desc-info-text, .video-desc, .basic-desc-info")?.innerText || "";
    return sitePage(doc, loc, { title, body, mediaKind: "video" });
  }

  function zhihuPage(doc, loc) {
    const title = text(doc.querySelector(".QuestionHeader-title")?.textContent || doc.querySelector(".Post-Title")?.textContent);
    const nodes = doc.querySelectorAll(".QuestionAnswer-content .RichText, .RichContent-inner, .Post-RichText");
    const body = [...nodes].map(node => node.innerText).join("\n").slice(0, 20000);
    return sitePage(doc, loc, { title, body });
  }

  function csdnPage(doc, loc) {
    const title = text(doc.querySelector("#articleContentId")?.textContent || doc.querySelector(".article-title-box h1, .title-article")?.textContent);
    const body = doc.querySelector("#content_views, .blog-content-box")?.innerText || "";
    return sitePage(doc, loc, { title, body });
  }

  const ADAPTERS = [
    { id: "xiaohongshu", hosts: ["xiaohongshu.com"],
      install: options => (globalThis.MemoryXhs ? globalThis.MemoryXhs.install(options) : () => {}),
      extract: (doc, loc) => (globalThis.MemoryXhs ? globalThis.MemoryXhs.extract(doc, loc) : null) },
    { id: "bilibili", hosts: ["bilibili.com"], confirm: "state", extract: bilibiliPage, timeoutMs: 30000,
      // Real markup: div.video-fav.video-toolbar-left-item[title="收藏（E）"],
      // state = class "on", text = favourite count. The click opens the folder
      // panel, so the state may change seconds later.
      controlSelectors: ["#arc_toolbar_report .video-fav", ".video-fav",
        ".video-toolbar-left-item .video-fav", ".bpx-player-ctrl-fav", ".video-toolbar-left-item"],
      trustedSelectors: [".video-fav", "#arc_toolbar_report .video-fav"],
      state: el => {
        const item = (el.closest && el.closest(".video-fav, .video-toolbar-left-item")) || el;
        const classes = className(item) + " " + className(item.parentElement);
        if (/(?:^|\s)on(?:\s|$)/.test(classes)) return true;
        // While the request is in flight no state can be trusted yet.
        if (/(?:^|\s)disable(?:\s|$)/.test(classes)) return null;
        return false;
      },
      toast: { success: [/已收藏|收藏成功|已添加到收藏夹/], failure: GLOBAL_TOAST.failure } },
    { id: "zhihu", hosts: ["zhihu.com"], confirm: "state", extract: zhihuPage, timeoutMs: 30000,
      controlSelectors: [".ContentItem-actions .Button", ".ContentItem-actions button", ".Post-Actions button", ".RichContent-actions .Button"],
      toast: { success: [/已收藏|收藏成功|已添加到收藏夹/], failure: GLOBAL_TOAST.failure } },
    { id: "csdn", hosts: ["csdn.net"], confirm: "state", extract: csdnPage,
      controlSelectors: [".tool-item-collect", "#tool-collect", ".tool-box .tool-item", ".article-footer .collect"],
      trustedSelectors: [".tool-item-collect", "#tool-collect"],
      state: el => /active|collected|is-collect/i.test(className(el)),
      toast: { success: [/已收藏|收藏成功|已添加到收藏夹/], failure: GLOBAL_TOAST.failure } }
  ];

  function adapterFor(hostname) {
    const host = String(hostname || "").toLowerCase();
    return ADAPTERS.find(adapter => adapter.hosts.some(rule => Sites.isDomainRule(host, rule))) || null;
  }

  function installGeneric(options) {
    const doc = options.doc, loc = options.loc, adapter = options.adapter || null;
    const Observer = options.Observer || MutationObserver;
    const timeoutMs = Number.isFinite(options.timeoutMs) ? options.timeoutMs
      : (adapter && Number.isFinite(adapter.timeoutMs) ? adapter.timeoutMs : DEFAULT_TIMEOUT);
    const settleMs = Number.isFinite(options.settleMs) ? options.settleMs : DEFAULT_SETTLE;
    const siteName = (Sites.siteFor(loc.href) || {}).name || loc.hostname;
    const confirm = (adapter && adapter.confirm) || "state";
    let pending = null;

    const mark = state => doc.documentElement && doc.documentElement.setAttribute("data-memory-favorite-state", state);
    if (doc.documentElement) doc.documentElement.setAttribute("data-memory-favorite-site", adapter ? adapter.id : "generic");
    mark("ready");

    function clear() {
      if (!pending) return;
      pending.observer.disconnect();
      clearTimeout(pending.timeout);
      clearTimeout(pending.settle);
      pending = null;
    }

    const pageChanged = page => Sites.pageKey(loc.href) !== page.pageKey;

    function evidence(p) {
      const desired = p.action === "save";
      const state = readState(p.control, adapter);
      const stateOk = state === desired;
      if (confirm === "state+toast") return stateOk && p.toast;
      if (stateOk) return true;
      if (p.toast) return true;
      // Last resort: the label itself flipped to the new state, even when the
      // control exposes no aria/data attribute and no notice text.
      if (desired && p.fingerprint !== fingerprint(p.control)) return isCollectedText(text(p.control.textContent));
      return false;
    }

    function finish(reason, message) {
      clear();
      mark(reason);
      if (message) options.notify(message);
    }

    function check() {
      const p = pending;
      if (!p) return;
      if (pageChanged(p)) return finish("page-changed");
      if (!p.control.isConnected) return finish("detached");
      if (p.failed) return finish("failed", `${siteName}没有完成收藏，未保存这条记忆。`);
      if (!evidence(p)) return;
      clearTimeout(p.settle);
      p.settle = setTimeout(() => {
        if (pending !== p || pageChanged(p) || !p.control.isConnected || !evidence(p)) return;
        const page = p.page, action = p.action;
        clear();
        mark("saving");
        Promise.resolve()
          .then(() => (action === "remove" ? options.remove(page) : options.save({ ...page, type: "page" })))
          .then(result => {
            if (!result || !result.ok) throw new Error((result && result.error) || "保存失败");
            if (action === "remove") {
              mark(result.skipped ? "sync-disabled" : "removed");
              if (result.removed && options.feedback) options.feedback("removed");
            } else {
              mark(result.duplicate ? "duplicate" : "saved");
              if (options.feedback) options.feedback(result.duplicate ? "duplicate" : "success", result.memory);
            }
          })
          .catch(error => {
            mark("save-error");
            if (options.notify) options.notify(`${siteName}${action === "remove" ? "已取消收藏" : "已收藏"}，但记忆${action === "remove" ? "移除" : "保存"}失败：${error.message}`);
          });
      }, settleMs);
    }

    function onClick(event) {
      if (!event.isTrusted || pending) return;
      const control = resolveControl(event.target, adapter, doc);
      if (!control) return;
      const before = readState(control, adapter);
      if (before === true && !options.shouldSyncUncollect()) return;
      const pageKey = Sites.pageKey(loc.href);
      if (!pageKey) return;
      let page;
      try { page = (adapter && adapter.extract && adapter.extract(doc, loc)) || genericPage(doc, loc); }
      catch { page = genericPage(doc, loc); }
      if (!page) return;
      // The live address is the save identity: the background re-checks it
      // against the tab, so a canonical link must not replace it here.
      page = { ...page, url: loc.href };
      const action = before === true ? "remove" : "save";
      mark("clicked");
      const observer = new Observer(records => {
        if (!pending) return;
        for (const record of records) {
          const nodes = record.type === "characterData" ? [record.target] : [...record.addedNodes];
          for (const node of nodes) {
            if (toastMatches(node, adapter, "failure")) pending.failed = true;
            else if (toastMatches(node, adapter, "success")) pending.toast = true;
          }
        }
        check();
      });
      pending = { control, page, action, pageKey, observer, toast: false, failed: false, fingerprint: fingerprint(control) };
      mark("waiting");
      observer.observe(doc.body, { childList: true, subtree: true, characterData: true, attributes: true,
        attributeFilter: ["class", "aria-pressed", "aria-checked", "aria-label", "data-collected", "data-state", "href", "xlink:href"] });
      pending.timeout = setTimeout(() => {
        const current = pending;
        if (!current) return;
        const unchanged = !pageChanged(current);
        clear();
        if (!unchanged) return;
        options.notify(action === "remove"
          ? "未确认取消收藏，已保留原有记忆。"
          : `${siteName}未确认收藏成功；如需保存，请点击扩展中的“记住此页”。`);
      }, timeoutMs);
    }

    doc.addEventListener("click", onClick, true);
    return () => {
      clear();
      doc.removeEventListener("click", onClick, true);
      if (doc.documentElement) {
        doc.documentElement.removeAttribute("data-memory-favorite-site");
        doc.documentElement.removeAttribute("data-memory-favorite-state");
      }
    };
  }

  function install(options = {}) {
    const doc = options.doc || document;
    const loc = options.loc || location;
    if (options.ignored != null && Sites.isIgnored(loc.hostname, options.ignored)) return () => {};
    const adapter = adapterFor(loc.hostname);
    if (adapter && adapter.install) return adapter.install({ ...options, doc, loc });
    return installGeneric({ ...options, doc, loc, adapter });
  }

  // Reads the ignore list once, then re-mounts only when this host flips between
  // recognised and ignored. Settings therefore apply without reloading the page.
  function mount(options = {}) {
    const api = globalThis.chrome || globalThis.browser;
    const loc = options.loc || location;
    let stop = null, rules = null, stopped = false;
    const isOff = list => Sites.isIgnored(loc.hostname, list);
    const start = list => {
      stop?.();
      stop = null;
      if (!isOff(list)) stop = install({ ...options, loc, ignored: list });
    };
    const read = () => new Promise(resolve => {
      try { api.storage.local.get(["favoriteSettings"], data => resolve(Sites.normalizeList(data && data.favoriteSettings && data.favoriteSettings.ignoredSites))); }
      catch { resolve([]); }
    });
    read().then(list => { if (!stopped) { rules = list; start(list); } }).catch(() => {});
    const onChange = (changes, area) => {
      if (area !== "local" || !changes || !changes.favoriteSettings) return;
      const next = Sites.normalizeList(changes.favoriteSettings.newValue && changes.favoriteSettings.newValue.ignoredSites);
      const was = isOff(rules || []);
      rules = next;
      if (was !== isOff(next) || (!stop && !isOff(next))) start(next);
    };
    if (api.storage.onChanged && api.storage.onChanged.addListener) api.storage.onChanged.addListener(onChange);
    return () => {
      stopped = true;
      if (api.storage.onChanged && api.storage.onChanged.removeListener) api.storage.onChanged.removeListener(onChange);
      stop?.();
    };
  }

  function pageData({ fallback = true } = {}) {
    const doc = document, loc = location;
    const adapter = adapterFor(loc.hostname);
    try {
      const page = adapter && adapter.extract && adapter.extract(doc, loc);
      if (page && (page.title || page.content)) return page;
    } catch {}
    return fallback ? genericPage(doc, loc) : null;
  }

  globalThis.MemoryFavorite = { ADAPTERS, install, mount, pageData, adapterFor, readState, resolveControl, controlLabel };
})();
