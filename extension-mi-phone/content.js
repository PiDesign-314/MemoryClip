(() => {
  const api = globalThis.chrome || globalThis.browser;
  const contentVersion = api.runtime.getManifest().version;
  let selecting = false;
  let feedbackTimer;
  const soundPlayer = globalThis.MemorySound?.createPlayer();
  let syncUncollect = false;
  try {
    api.storage?.local?.get(["favoriteSettings"], data => {
      syncUncollect = data?.favoriteSettings?.syncUncollect === true;
    });
  } catch {}
  api.storage?.onChanged?.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes.favoriteSettings) syncUncollect = changes.favoriteSettings.newValue?.syncUncollect === true;
  });

  function mediaInfo() {
    const videos = [...document.querySelectorAll("video")]
      .map(video => ({ video, rect: video.getBoundingClientRect() }))
      .filter(item => item.rect.width >= 200 && item.rect.height >= 160)
      .sort((a, b) => b.rect.width * b.rect.height - a.rect.width * a.rect.height);
    if (videos.length) {
      const rect = videos[0].rect;
      return { mediaKind: "video", videoRect: { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) } };
    }
    // 图文: several large pictures mean the page is picture-led, not an article.
    const large = [...document.querySelectorAll("img")]
      .filter(img => (img.naturalWidth || 0) >= 600 && (img.naturalHeight || 0) >= 600).length;
    return { mediaKind: large >= 3 ? "image" : "page", videoRect: null };
  }

  function shoppingRankData() {
    // Read the product cards, leaving the category tabs, reviews and shops out.
    const byClass = name => `[class*="${name}_"]`;
    const text = (root, selector) => root.querySelector(selector)?.textContent.replace(/\s+/g, " ").trim() || "";
    const field = (root, name) => text(root, byClass(name));
    const products = [];
    const seen = new Set();
    for (const card of document.querySelectorAll(byClass("single-brand-card"))) {
      if (card.closest('[hidden], [aria-hidden="true"]') || card.getClientRects().length === 0) continue;
      const name = field(card, "brand-title");
      const rank = field(card, "top-text");
      if (!name || !/^\d{1,3}$/.test(rank) || seen.has(rank)) continue;
      const specs = [...new Set([...card.querySelectorAll(byClass("label"))]
        .map(item => item.textContent.replace(/\s+/g, " ").trim()).filter(Boolean))];
      const features = [...card.querySelectorAll(byClass("brand-content-main-line"))].map(line => {
        const heading = field(line, "emphasis");
        const detail = field(line, "content");
        return heading && detail ? heading + "：" + detail : detail;
      });
      const price = card.querySelector(byClass("price-wrap"));
      const priceText = price && [text(price, ".cos-price"), text(price, ".coss-goods-price-text")].filter(Boolean).join(" ");
      const lines = [field(card, "reason"), specs.join("、"), field(card, "crowd-text"), ...features, priceText];
      const body = [...new Set(lines.filter(Boolean))];
      if (!body.length) continue;
      products.push([`${rank}. ${name}`, ...body].join("\n"));
      seen.add(rank);
    }
    return {
      title: field(document, "brand-header-title") || document.title,
      content: products.join("\n\n")
    };
  }

  function pageData() {
    const sourceIconUrl = declaredIcon();
    const sourceName = declaredSiteName();
    const main = document.querySelector("article") || document.querySelector("main, [role='main']") || document.body;
    const previewUrls = [...new Set([...(main?.querySelectorAll("img") || [])]
      .filter(image => image.naturalWidth >= 360 && image.naturalHeight >= 180)
      .sort((a, b) => b.naturalWidth * b.naturalHeight - a.naturalWidth * a.naturalHeight)
      .map(image => image.currentSrc || image.src)
      .filter(url => /^https?:/i.test(url)))].slice(0, 3);
    const sourcePartial = document.readyState === "loading";
    if (globalThis.MemoryText.isShoppingRank(location.href)) {
      return { ...shoppingRankData(), url: location.href, sourceIconUrl, sourceName, previewUrls, sourcePartial, ...mediaInfo() };
    }
    const site = globalThis.MemoryFavorite?.pageData?.({ fallback: false }) || globalThis.MemoryXhs?.extract();
    const siteContent = globalThis.MemoryText.focus(site?.content, site?.title);
    if (siteContent) return { ...site, content: siteContent, sourceIconUrl, sourceName, previewUrls, sourcePartial };
    const body = main?.cloneNode(true);
    body?.querySelectorAll([
      "script", "style", "template", "noscript", "iframe", "nav", "footer", "aside", "[role=navigation]",
      "[role=complementary]", "[role=tablist]", "[role=menu]", "button", "[role=button]", "[hidden]", "[aria-hidden=true]",
      ".recommend-list", ".recommend-feed", ".related-news", ".hot-list", ".comments-container", ".comment-list",
      '[aria-label="精彩推荐"]', '[aria-label="全网热榜"]'
    ].join(",")).forEach(node => node.remove());
    // Keep line breaks at content blocks when reading a detached copy.
    body?.querySelectorAll("br, p, li, h1, h2, h3, h4, blockquote, section, article, div")
      .forEach(node => node.append(document.createTextNode("\n")));
    const canonical = document.querySelector('link[rel="canonical"]')?.href;
    const description = document.querySelector('meta[name="description"], meta[property="og:description"]')?.content || "";
    const cover = document.querySelector('meta[property="og:image"], meta[name="twitter:image"]')?.content;
    let previewUrl = '';
    try { if (cover) previewUrl = new URL(cover, location.href).href; } catch {}
    return {
      title: site?.title || document.title,
      url: site?.url || (canonical && /^https?:/.test(canonical) ? canonical : location.href),
      description,
      previewUrl,
      previewUrls,
      sourceIconUrl, sourceName, sourcePartial,
      content: globalThis.MemoryText.focus(body?.textContent, site?.title || document.title).replace(/[ \t]+/g, " "),
      ...mediaInfo()
    };
  }

  function declaredIcon() {
    return (document.querySelector('link[rel~="icon" i][href]') ||
      document.querySelector('link[rel~="apple-touch-icon" i][href]'))?.href || "";
  }

  function declaredSiteName() {
    return document.querySelector('meta[property="og:site_name"]')?.content ||
      document.querySelector('meta[name="application-name"]')?.content || "";
  }

  async function compressVideo(imageData, rect) {
    if (typeof imageData !== "string" || !/^data:image\/(?:jpeg|png);base64,/.test(imageData)) throw Error("截图格式不正确");
    if (!rect || rect.width < 40 || rect.height < 40) throw Error("视频区域过小");
    const image = new Image();
    await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(Error("截图无法读取")); image.src = imageData; });
    const scaleX = image.naturalWidth / window.innerWidth, scaleY = image.naturalHeight / window.innerHeight;
    const x = Math.max(0, rect.x), y = Math.max(0, rect.y);
    const width = Math.min(rect.width, window.innerWidth - x), height = Math.min(rect.height, window.innerHeight - y);
    if (width < 40 || height < 40) throw Error("视频区域过小");
    const factor = Math.min(1, 1280 / (width * scaleX), 720 / (height * scaleY));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scaleX * factor));
    canvas.height = Math.max(1, Math.round(height * scaleY * factor));
    canvas.getContext("2d").drawImage(image, x * scaleX, y * scaleY, width * scaleX, height * scaleY, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.8, 0.65, 0.5, 0.35]) {
      const data = canvas.toDataURL("image/jpeg", quality);
      if (data.length <= 240000) return data;
    }
    throw Error("视频预览过大");
  }

  async function compressPreview(value, icon=false) {
    if (typeof value !== 'string' || value.length > 12000000 || !(icon ? /^data:image\/(?:jpeg|png|webp|x-icon|vnd.microsoft.icon|svg\+xml);base64,[A-Za-z0-9+/=]+$/ : /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/).test(value)) throw Error('截图格式不正确');
    const image = new Image();
    await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('截图无法读取'));image.src=value;});
    if (image.naturalWidth*image.naturalHeight>50000000) throw Error('截图尺寸过大');
    if (!icon && (image.naturalWidth < 200 || image.naturalHeight < 120)) throw Error('预览图太小');
    const scale=Math.min(1,(icon?32:1280)/image.naturalWidth,(icon?32:900)/image.naturalHeight);
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,canvas.width,canvas.height);
    if(icon)return canvas.toDataURL('image/png');
    for(const quality of [.72,.5,.32,.18]){const data=canvas.toDataURL('image/jpeg',quality);if(data.length<=240000)return data;}
    throw Error('截图内容过大');
  }

  function message(data) {
    return new Promise((resolve, reject) => {
      try {
        const result = api.runtime.sendMessage(data, response => {
          const error = globalThis.chrome?.runtime?.lastError;
          error ? reject(new Error(error.message)) : resolve(response);
        });
        if (result?.then) result.then(resolve, reject);
      } catch (error) { reject(error); }
    }).catch(error => {
      if (/extension context invalidated|receiving end does not exist|could not establish connection/i.test(error?.message || "")) {
        throw new Error("扩展已更新或网页连接已失效，请刷新当前网页后再试。");
      }
      throw error;
    });
  }

  function toast(text) {
    const el = document.createElement("div");
    el.textContent = text;
    Object.assign(el.style, {
      position: "fixed", bottom: "24px", left: "50%", transform: "translateX(-50%)",
      zIndex: "2147483647", background: "#1d1d1f", color: "white", padding: "12px 18px",
      borderRadius: "999px", font: "14px system-ui", boxShadow: "0 8px 24px #0003"
    });
    document.documentElement.append(el);
    setTimeout(() => el.remove(), 3000);
  }

  function unlockFeedbackAudio() { soundPlayer?.prime(); }
  document.addEventListener("pointerdown", unlockFeedbackAudio, { capture: true });

  function openMemory(id) {
    message({ type: "OPEN_MEMORY", id })
      .then(result => { if (!result?.ok) throw new Error(result?.error || "无法打开记忆"); })
      .catch(error => toast("暂时无法打开记忆夹：" + error.message));
  }

  function showSaveFeedback(kind, memory, silent = false) {
    const variants = {
      success: { glyph: "✓", title: "叮！灵感已夹好" },
      captured: { glyph: "✓", title: "截图已保存", detail: "可在记忆夹查看" },
      local: { glyph: "✓", title: "已保存到本地", detail: "模型整理未完成，可在详情里重试" },
      off: { glyph: "✓", title: "已保存到本地", detail: "AI 未启用，未自动整理" },
      duplicate: { glyph: "↺", title: "已经记住了", detail: "这页内容已在记忆夹" },
      removed: { glyph: "✓", title: "这条记忆，放下啦" },
      error: { glyph: "!", title: "这次没存下", detail: "请刷新网页后再试" }
    };
    const value = variants[kind] || variants.error;
    document.getElementById("mi-memory-save-feedback")?.remove();
    clearTimeout(feedbackTimer);
    const root = document.createElement("div");
    root.id = "mi-memory-save-feedback";
    root.dataset.kind = kind;
    root.setAttribute("role", kind === "error" ? "alert" : "status");
    root.setAttribute("aria-live", kind === "error" ? "assertive" : "polite");
    const mark = document.createElement("span");
    mark.className = "mi-memory-mark";
    mark.textContent = value.glyph;
    mark.setAttribute("aria-hidden", "true");
    const copy = document.createElement("span");
    copy.className = "mi-memory-copy";
    const title = document.createElement("strong");
    title.textContent = value.title;
    copy.append(title);
    if (value.detail) {
      const detail = document.createElement("small");
      detail.textContent = value.detail;
      copy.append(detail);
    }
    // A saved or already-known memory can be opened straight from the notice.
    const id = memory && typeof memory.id === "string" ? memory.id : "";
    const opens = !!id && (kind === "success" || kind === "duplicate" || kind === "captured" || kind === "local" || kind === "off");
    if (opens) {
      root.tabIndex = 0;
      root.setAttribute("role", "button");
      root.setAttribute("aria-label", value.title + "，打开这条记忆");
      root.classList.add("mi-memory-openable");
      const open = event => {
        event.preventDefault();
        event.stopPropagation();
        openMemory(id);
      };
      root.addEventListener("click", open);
      root.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") open(event);
      });
    }
    const sparkles = document.createElement("span");
    sparkles.className = "mi-memory-sparkles";
    sparkles.setAttribute("aria-hidden", "true");
    for (let index = 0; index < 3; index++) sparkles.append(document.createElement("i"));
    root.append(mark, copy, sparkles);
    document.documentElement.append(root);
    if (!silent && (kind === "success" || kind === "captured")) void soundPlayer?.play();
    feedbackTimer = setTimeout(() => {
      root.classList.add("mi-memory-leaving");
      setTimeout(() => root.remove(), 380);
    }, opens ? 4200 : 2900);
  }

  let pageFloat;
  let savingPage = false;

  function clearFeedback() {
    document.getElementById("mi-memory-save-feedback")?.remove();
    clearTimeout(feedbackTimer);
  }

  async function saveFromFloat() {
    if (savingPage || selecting) throw new Error("当前网页正在保存或框选，请完成后重试。");
    savingPage = true;
    const url = location.href;
    clearFeedback();
    const restore = pageFloat?.hide();
    try {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const result = await message({ type: "SAVE_VISIBLE_PAGE", url });
      if (!result?.ok) throw new Error(result?.error || "保存失败。");
      if (result.contentUpdated) toast("已补齐这条记忆的原文摘录");
      else if (result.previewUpdated) toast("已更新这条记忆的预览图");
      return result;
    } finally {
      restore?.();
      savingPage = false;
    }
  }

  function selectRegion() {
    if (selecting || savingPage) return false;
    selecting = true;
    const url = location.href;
    clearFeedback();
    const restore = pageFloat?.hide();
    const min = 24;
    const viewport = window.visualViewport;
    const getArea = () => ({
      x: viewport?.offsetLeft || 0, y: viewport?.offsetTop || 0,
      width: viewport?.width || innerWidth, height: viewport?.height || innerHeight
    });
    const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
    let area = getArea();
    let rect, drag;
    let pending = false;

    const overlay = document.createElement("div");
    overlay.id = "mi-memory-region";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-label", "框选截图区域");
    const box = document.createElement("div");
    box.className = "mi-region-box";
    for (const direction of ["nw", "ne", "sw", "se"]) {
      const handle = document.createElement("span");
      handle.dataset.handle = direction;
      box.append(handle);
    }
    const bar = document.createElement("div");
    bar.className = "mi-region-bar";
    const hint = document.createElement("span");
    hint.setAttribute("role", "status");
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.textContent = "取消";
    const save = document.createElement("button");
    save.type = "button";
    save.className = "mi-region-save";
    save.textContent = "保存截图";
    bar.append(hint, cancel, save);
    overlay.append(box, bar);
    document.documentElement.append(overlay);

    const valid = () => rect && rect.right - rect.left >= min && rect.bottom - rect.top >= min;
    function paint() {
      Object.assign(overlay.style, {
        left: area.x + "px", top: area.y + "px", width: area.width + "px", height: area.height + "px"
      });
      overlay.toggleAttribute("data-selection", Boolean(rect));
      box.hidden = !rect;
      if (rect) {
        Object.assign(box.style, {
          left: rect.left + "px", top: rect.top + "px",
          width: (rect.right - rect.left) + "px", height: (rect.bottom - rect.top) + "px"
        });
      }
      bar.dataset.edge = rect && (rect.top + rect.bottom) / 2 < area.height / 2 ? "bottom" : "top";
      save.disabled = pending || Boolean(drag) || !valid();
      const instruction = valid() ? "拖动选区或四角调整" : "拖动框选要保存的区域";
      if (hint.textContent !== instruction) hint.textContent = instruction;
    }
    function reflow() {
      const next = getArea();
      if (drag && (next.width !== area.width || next.height !== area.height)) {
        rect = drag.before;
        drag = undefined;
      }
      if (rect && (next.width !== area.width || next.height !== area.height)) {
        rect = {
          left: rect.left * next.width / area.width, right: rect.right * next.width / area.width,
          top: rect.top * next.height / area.height, bottom: rect.bottom * next.height / area.height
        };
      }
      area = next;
      paint();
    }
    function cleanup() {
      overlay.remove();
      viewport?.removeEventListener("resize", reflow);
      viewport?.removeEventListener("scroll", reflow);
      window.removeEventListener("resize", reflow);
      document.removeEventListener("keydown", onKey);
      restore?.();
      selecting = false;
    }
    const onKey = event => {
      if (event.key !== "Escape" || pending) return;
      event.preventDefault();
      cleanup();
    };
    const point = event => {
      const bounds = overlay.getBoundingClientRect();
      return { x: clamp(event.clientX - bounds.left, 0, area.width),
        y: clamp(event.clientY - bounds.top, 0, area.height) };
    };
    overlay.addEventListener("pointerdown", event => {
      if (!event.isTrusted || !event.isPrimary || event.button !== 0 || pending || drag || bar.contains(event.target)) return;
      const start = point(event);
      const mode = event.target.dataset.handle || (box.contains(event.target) ? "move" : "draw");
      drag = { id: event.pointerId, start, mode, before: rect };
      if (mode === "draw") rect = { left: start.x, right: start.x, top: start.y, bottom: start.y };
      overlay.setPointerCapture(event.pointerId);
      paint();
    });
    function updateRect(event) {
      if (drag?.id !== event.pointerId) return;
      const { start, mode, before } = drag;
      const { x, y } = point(event);
      if (mode === "draw") {
        rect = { left: Math.min(start.x, x), right: Math.max(start.x, x),
          top: Math.min(start.y, y), bottom: Math.max(start.y, y) };
      } else if (mode === "move") {
        const dx = clamp(x - start.x, -before.left, area.width - before.right);
        const dy = clamp(y - start.y, -before.top, area.height - before.bottom);
        rect = { left: before.left + dx, right: before.right + dx, top: before.top + dy, bottom: before.bottom + dy };
      } else {
        const dx = x - start.x;
        const dy = y - start.y;
        rect = { ...before };
        if (mode.includes("w")) rect.left = clamp(before.left + dx, 0, before.right - min);
        else rect.right = clamp(before.right + dx, before.left + min, area.width);
        if (mode.includes("n")) rect.top = clamp(before.top + dy, 0, before.bottom - min);
        else rect.bottom = clamp(before.bottom + dy, before.top + min, area.height);
      }
      paint();
    }
    overlay.addEventListener("pointermove", updateRect);
    overlay.addEventListener("pointerup", event => {
      if (drag?.id !== event.pointerId) return;
      updateRect(event);
      if (!valid()) rect = drag.before;
      drag = undefined;
      paint();
    });
    function cancelDrag(event) {
      if (drag?.id !== event.pointerId) return;
      rect = drag.before;
      drag = undefined;
      paint();
    }
    overlay.addEventListener("pointercancel", cancelDrag);
    overlay.addEventListener("lostpointercapture", cancelDrag);
    cancel.addEventListener("click", event => { if (event.isTrusted && !pending) cleanup(); });
    save.addEventListener("click", async event => {
      if (!event.isTrusted || pending || !valid()) return;
      const selected = rect;
      const visible = area;
      pending = true;
      paint();
      overlay.style.visibility = "hidden";
      try {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const capture = await message({ type: "CAPTURE_VISIBLE", url });
        if (!capture?.ok) throw new Error(capture?.error || "截图失败");
        const now = getArea();
        if (Object.keys(visible).some(key => Math.abs(now[key] - visible[key]) > 1)) {
          throw new Error("页面尺寸已变化，请确认选区后重试。");
        }
        const image = new Image();
        image.src = capture.image;
        await image.decode();
        const scaleX = image.naturalWidth / visible.width;
        const scaleY = image.naturalHeight / visible.height;
        const width = (selected.right - selected.left) * scaleX;
        const height = (selected.bottom - selected.top) * scaleY;
        const canvas = document.createElement("canvas");
        const factor = Math.min(1, 1280 / width, 1600 / height);
        canvas.width = Math.max(1, Math.round(width * factor));
        canvas.height = Math.max(1, Math.round(height * factor));
        canvas.getContext("2d").drawImage(image, selected.left * scaleX, selected.top * scaleY,
          width, height, 0, 0, canvas.width, canvas.height);
        if (location.href !== url) throw new Error("网页已切换，请重新框选。");
        const saved = await message({ type: "SAVE_MEMORY", memory: {
          ...pageData(), url, type: "region", content: window.getSelection()?.toString() || "",
          image: canvas.toDataURL("image/jpeg", 0.72)
        } });
        if (!saved?.ok) throw new Error(saved?.error || "保存失败");
        cleanup();
        if (!saved.duplicate) void soundPlayer?.play();
        toast(saved.duplicate ? "这条区域记忆已保存" : "区域已保存到记忆夹");
      } catch (error) {
        pending = false;
        overlay.style.visibility = "";
        reflow();
        hint.textContent = "保存失败：" + error.message;
      }
    });
    viewport?.addEventListener("resize", reflow);
    viewport?.addEventListener("scroll", reflow);
    window.addEventListener("resize", reflow);
    document.addEventListener("keydown", onKey);
    paint();
    return true;
  }

  if (window.top === window && /^https?:$/.test(location.protocol)) {
    pageFloat = globalThis.MemoryPageFloat?.mount({
      api, version: contentVersion, request: message, notify: toast, selectRegion, savePage: saveFromFloat
    });
  }

  // The detector owns site rules and the ignore list; MemoryXhs.install remains
  // the fallback so Xiaohongshu keeps working if that file fails to load.
  function installFavorites() {
    const mount = globalThis.MemoryFavorite?.mount || globalThis.MemoryXhs?.install;
    mount?.({
      save: memory => message({ type: "SAVE_SITE_FAVORITE", memory: { ...memory, sourceIconUrl: declaredIcon(), sourceName: declaredSiteName() } }),
      remove: memory => message({ type: "REMOVE_SITE_FAVORITE", memory }),
      shouldSyncUncollect: () => syncUncollect,
      feedback: showSaveFeedback,
      notify: toast
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", installFavorites, { once: true });
  else installFavorites();

  api.runtime.onMessage.addListener((request, sender, respond) => {
    if (request.type === 'COMPRESS_PREVIEW' || request.type === 'RASTERIZE_ICON') {
      const task = compressPreview(request.image, request.type === 'RASTERIZE_ICON');
      task.then(image=>respond({ok:true,image}),error=>respond({ok:false,error:error.message}));return true;
    }
    if (request.type === 'COMPRESS_VIDEO_PREVIEW') {
      compressVideo(request.image, request.rect).then(image => respond({ ok: true, image }), error => respond({ ok: false, error: error.message }));
      return true;
    }
    if (request.type === "GET_PAGE_STATUS") { respond({ ok: true, version: contentVersion }); return false; }
    if (request.type === "EXTRACT_PAGE") { respond({ ok: true, page: pageData() }); return false; }
    if (request.type === "REMEMBER_PAGE" || request.type === "SELECT_REGION") {
      if (request.url !== location.href) {
        respond({ ok: false, error: "当前网页已切换，请重新打开扩展。" });
        return false;
      }
      if (request.type === "SELECT_REGION") {
        respond(selectRegion() ? { ok: true } : { ok: false, error: "当前网页正在保存或框选，请完成后重试。" });
        return false;
      }
      saveFromFloat().then(respond, error => respond({ ok: false, error: error.message }));
      return true;
    }
    if (request.type === "SHOW_SAVE_FEEDBACK") { showSaveFeedback(request.kind, request.id ? { id: request.id } : null, request.silent === true); respond({ ok: true }); return false; }
    return false;
  });
})();

