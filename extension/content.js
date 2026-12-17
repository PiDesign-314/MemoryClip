(() => {
  const api = globalThis.chrome || globalThis.browser;
  const contentVersion = "0.9.54";
  let selecting = false;
  let feedbackTimer;
  const soundPlayer = globalThis.MemorySound?.createPlayer();
  const shortcuts = globalThis.MemoryShortcuts;
  let shortcutBindings = shortcuts?.read();
  let shortcutBusy = false;
  let syncUncollect = false;
  try {
    api.storage?.local?.get(["favoriteSettings", "memoryShortcuts"], data => {
      syncUncollect = data?.favoriteSettings?.syncUncollect === true;
      shortcutBindings = shortcuts?.read(data?.memoryShortcuts);
    });
  } catch {}
  api.storage?.onChanged?.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes.favoriteSettings) syncUncollect = changes.favoriteSettings.newValue?.syncUncollect === true;
    if (changes.memoryShortcuts) shortcutBindings = shortcuts?.read(changes.memoryShortcuts.newValue);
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

  function videoText(page) {
    if (page.mediaKind !== "video" || !page.videoRect) return page;
    const rect = page.videoRect;
    const video = [...document.querySelectorAll("video")].find(element => {
      const bounds = element.getBoundingClientRect();
      return Math.abs(bounds.x - rect.x) < 2 && Math.abs(bounds.y - rect.y) < 2 &&
        Math.abs(bounds.width - rect.width) < 2 && Math.abs(bounds.height - rect.height) < 2;
    });
    if (!video) return page;
    const result = { ...page, videoTime: Math.floor(video.currentTime) };
    const tracks = Array.from(video.textTracks || []).filter(track => track.cues?.length);
    const subtitles = tracks.filter(track => ["captions", "subtitles"].includes(track.kind));
    const selected = [tracks.find(track => track.kind === "chapters"),
      subtitles.find(track => track.mode === "showing") || subtitles[0]].filter(Boolean);

    // Sample across the full track rather than truncating a long video to its opening.
    const lines = [];
    for (const track of selected) {
      const cues = track.cues;
      const limit = track.kind === "chapters" ? 24 : 144;
      const step = Math.max(1, cues.length / limit);
      for (let i = 0; i < cues.length; i += step) {
        const cue = cues[Math.floor(i)];
        const seconds = Math.floor(cue.startTime);
        const text = cue.text?.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, 50);
        if (!text || !Number.isFinite(seconds) || seconds < 0) continue;
        const time = String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
        lines.push(time + " " + text);
      }
    }
    if (lines.length) {
      const content = page.content || "";
      result.content = (content.slice(0, 1800) + "\n视频章节与字幕摘录\n" + lines.join("\n") +
        "\n" + content.slice(1800)).trim().slice(0, 20000);
    }
    return result;
  }

  function pageData() {
    const sourceIconUrl = declaredIcon();
    const favorite = globalThis.MemoryFavorite?.pageData?.();
    if (favorite) return { ...favorite, sourceIconUrl };
    const note = globalThis.MemoryXhs?.extract();
    if (note) return { ...note, sourceIconUrl };
    const main = document.querySelector("article, main, [role='main']") || document.body;
    const canonical = document.querySelector('link[rel="canonical"]')?.href;
    const description = document.querySelector('meta[name="description"], meta[property="og:description"]')?.content || "";
    const cover = document.querySelector('meta[property="og:image"], meta[name="twitter:image"]')?.content;
    let previewUrl = '';
    try { if (cover) previewUrl = new URL(cover, location.href).href; } catch {}
    return {
      title: document.title,
      url: canonical && /^https?:/.test(canonical) ? canonical : location.href,
      description,
      previewUrl,
      sourceIconUrl,
      content: (main?.innerText || "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, 20000),
      ...mediaInfo()
    };
  }

  function declaredIcon() {
    return (document.querySelector('link[rel~="icon" i][href]') ||
      document.querySelector('link[rel~="apple-touch-icon" i][href]'))?.href || "";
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
    const scale=Math.min(1,(icon?32:1280)/image.naturalWidth,(icon?32:900)/image.naturalHeight);
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,canvas.width,canvas.height);
    if(icon)return canvas.toDataURL('image/png');
    for(const quality of [.72,.5,.32,.18]){const data=canvas.toDataURL('image/jpeg',quality);if(data.length<=240000)return data;}
    throw Error('截图内容过大');
  }

  async function compressCapture(value) {
    if (typeof value !== "string" || value.length > 16000000 || !/^data:image\/(?:jpeg|png|webp);base64,/.test(value)) throw Error("截图格式不正确");
    const image = new Image();
    await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(Error("截图无法读取")); image.src = value; });
    if (image.naturalWidth * image.naturalHeight > 30000000) throw Error("截图尺寸过大");
    const scale = Math.min(1, 1600 / image.naturalWidth, 1200 / image.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.82, 0.68, 0.55, 0.42]) {
      const data = canvas.toDataURL("image/jpeg", quality);
      if (data.length <= 500000) return data;
    }
    throw Error("截图内容过大");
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
  document.addEventListener("keydown", unlockFeedbackAudio, { capture: true });
  if (shortcuts) document.addEventListener("keydown", event => {
    if (selecting || event.defaultPrevented || event.composedPath().some(node =>
      node.isContentEditable || node.matches?.("input, textarea, select, [role='textbox']"))) return;
    const key = shortcuts.fromEvent(event);
    const action = shortcuts.actions.find(item => shortcutBindings[item.id] === key);
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat || shortcutBusy) return;
    shortcutBusy = true;
    message({ type: "RUN_MEMORY_SHORTCUT", action: action.id }).then(result => {
      if (!result?.ok) throw new Error(result?.error || "快捷键执行失败。");
    }).catch(error => toast(error.message)).finally(() => { shortcutBusy = false; });
  }, { capture: true });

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

  function selectRegion() {
    if (selecting) return;
    selecting = true;
    const overlay = document.createElement("div");
    const box = document.createElement("div");
    const hint = document.createElement("div");
    Object.assign(overlay.style, {
      position: "fixed", inset: "0", zIndex: "2147483646", cursor: "crosshair",
      background: "rgba(0,0,0,.25)", touchAction: "none"
    });
    Object.assign(box.style, {
      position: "absolute", border: "2px solid #0071e3", background: "rgba(0,113,227,.12)",
      boxSizing: "border-box", display: "none", pointerEvents: "none"
    });
    Object.assign(hint.style, {
      position: "absolute", top: "16px", left: "50%", transform: "translateX(-50%)",
      background: "white", color: "#1d1d1f", borderRadius: "999px", padding: "10px 16px",
      font: "14px system-ui", whiteSpace: "nowrap", pointerEvents: "none"
    });
    hint.textContent = "拖动选择可见区域 · Esc 取消";
    overlay.append(box, hint);
    document.documentElement.append(overlay);
    let start = null;
    let rect = null;
    const cleanup = () => { overlay.remove(); document.removeEventListener("keydown", onKey); selecting = false; };
    const onKey = event => { if (event.key === "Escape") cleanup(); };
    document.addEventListener("keydown", onKey);
    overlay.addEventListener("pointerdown", event => {
      start = { x: event.clientX, y: event.clientY };
      overlay.setPointerCapture(event.pointerId);
      box.style.display = "block";
    });
    overlay.addEventListener("pointermove", event => {
      if (!start) return;
      rect = { x: Math.min(start.x, event.clientX), y: Math.min(start.y, event.clientY),
        width: Math.abs(event.clientX - start.x), height: Math.abs(event.clientY - start.y) };
      Object.assign(box.style, { left: rect.x + "px", top: rect.y + "px", width: rect.width + "px", height: rect.height + "px" });
    });
    overlay.addEventListener("pointerup", async () => {
      const selected = rect;
      cleanup();
      if (!selected || selected.width < 24 || selected.height < 24) return;
      try {
        await new Promise(resolve => setTimeout(resolve, 120));
        const capture = await message({ type: "CAPTURE_VISIBLE" });
        if (!capture?.ok) throw new Error(capture?.error || "截图失败");
        const image = new Image();
        image.src = capture.image;
        await image.decode();
        const scaleX = image.width / window.innerWidth;
        const scaleY = image.height / window.innerHeight;
        const canvas = document.createElement("canvas");
        const factor = Math.min(1, 1280 / (selected.width * scaleX));
        canvas.width = Math.max(1, Math.round(selected.width * scaleX * factor));
        canvas.height = Math.max(1, Math.round(selected.height * scaleY * factor));
        canvas.getContext("2d").drawImage(image, selected.x * scaleX, selected.y * scaleY,
          selected.width * scaleX, selected.height * scaleY, 0, 0, canvas.width, canvas.height);
        const saved = await message({ type: "SAVE_MEMORY", memory: {
          ...pageData(), type: "region", content: window.getSelection()?.toString() || "",
          image: canvas.toDataURL("image/jpeg", 0.72)
        } });
        if (!saved?.ok) throw new Error(saved?.error || "保存失败");
        if (!saved.duplicate) void soundPlayer?.play();
        toast(saved.duplicate ? "这条区域记忆已保存" :
          saved.aiError ? "区域已保存，模型整理失败" : "区域已保存到记忆夹");
      } catch (error) { toast("区域保存失败：" + error.message); }
    });
  }

  // The detector owns site rules and the ignore list; MemoryXhs.install remains
  // the fallback so Xiaohongshu keeps working if that file fails to load.
  const installFavorites = globalThis.MemoryFavorite?.mount || globalThis.MemoryXhs?.install;
  installFavorites?.({
    save: memory => message({ type: "SAVE_SITE_FAVORITE", memory: { ...videoText(memory), sourceIconUrl: declaredIcon() } }),
    remove: memory => message({ type: "REMOVE_SITE_FAVORITE", memory }),
    shouldSyncUncollect: () => syncUncollect,
    feedback: showSaveFeedback,
    notify: toast
  });

  api.runtime.onMessage.addListener((request, sender, respond) => {
    if (request.type === 'COMPRESS_PREVIEW' || request.type === 'RASTERIZE_ICON' || request.type === 'COMPRESS_CAPTURE') {
      const task = request.type === 'COMPRESS_CAPTURE'
        ? compressCapture(request.image)
        : compressPreview(request.image, request.type === 'RASTERIZE_ICON');
      task.then(image=>respond({ok:true,image}),error=>respond({ok:false,error:error.message}));return true;
    }
    if (request.type === 'COMPRESS_VIDEO_PREVIEW') {
      compressVideo(request.image, request.rect).then(image => respond({ ok: true, image }), error => respond({ ok: false, error: error.message }));
      return true;
    }
    if (request.type === "GET_PAGE_STATUS") { respond({ ok: true, version: contentVersion }); return false; }
    if (request.type === "EXTRACT_PAGE") { respond({ ok: true, page: videoText(pageData()) }); return false; }
    if (request.type === "SELECT_REGION") { selectRegion(); respond({ ok: true }); return false; }
    if (request.type === "SHOW_SAVE_FEEDBACK") { showSaveFeedback(request.kind, request.id ? { id: request.id } : null, request.silent === true); respond({ ok: true }); return false; }
    return false;
  });
})();

