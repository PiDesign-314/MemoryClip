/* Resolve web images into local data URLs for the library and bookmark embed. */
(() => {
  const GENERIC_IMAGE = /(logo|favicon|avatar|icon|default|placeholder|share_default)/i;

  function similarTitle(left, right) {
    const normalize = value => String(value || "").toLowerCase().replace(/[\s\p{P}\p{S}]/gu, "");
    const a = normalize(left), b = normalize(right);
    if (!a || !b) return false;
    if (a.includes(b) || b.includes(a)) return true;
    const grams = new Set();
    for (let i = 0; i < a.length - 2; i++) grams.add(a.slice(i, i + 3));
    let hits = 0;
    for (let i = 0; i < b.length - 2; i++) if (grams.has(b.slice(i, i + 3))) hits++;
    return hits / Math.max(1, Math.min(a.length, b.length) - 2) >= 0.3;
  }

  async function fetchText(url, { signal, redirect = "follow" } = {}) {
    const controller = new AbortController();
    const timer = signal ? null : setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(url, { credentials: "omit", redirect, referrerPolicy: "no-referrer", signal: signal || controller.signal });
      if (!response.ok || !/html/i.test(response.headers.get("content-type") || "")) return "";
      if (!response.body || !response.body.getReader) return (await response.text()).slice(0, 600000);
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let text = "", size = 0;
      while (size < 600000) {
        const { done, value } = await reader.read();
        if (done) break;
        text += decoder.decode(value, { stream: true });
        size += value.length;
      }
      reader.cancel().catch(() => {});
      return text;
    } catch { return ""; } finally { clearTimeout(timer); }
  }

  async function fetchIcon(url, signal) {
    try {
      const response = await fetch(url, { credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", signal });
      if (!response.ok || Number(response.headers.get("content-length")) > 65536) return "";
      const type = (response.headers.get("content-type") || "").split(";")[0].trim();
      if (!/^image\/(?:png|jpeg|webp|avif|gif|x-icon|vnd\.microsoft\.icon|svg\+xml)$/i.test(type)) return "";
      const reader = response.body?.getReader?.();
      let blob;
      if (reader) {
        const chunks = [];
        let size = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > 65536) { await reader.cancel(); return ""; }
          chunks.push(value);
        }
        blob = new Blob(chunks, { type });
      } else {
        blob = await response.blob();
        if (blob.size > 65536) return "";
      }
      if (!blob.size) return "";
      const objectUrl = URL.createObjectURL(blob);
      try {
        const image = new Image();
        image.src = objectUrl;
        await image.decode();
        if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 4000000) return "";
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 32;
        const scale = 32 / Math.max(image.naturalWidth, image.naturalHeight);
        const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
        canvas.getContext("2d").drawImage(image, (32 - width) / 2, (32 - height) / 2, width, height);
        return canvas.toDataURL("image/png");
      } finally { URL.revokeObjectURL(objectUrl); }
    } catch { return ""; }
  }

  async function resolveIcon(value) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const page = new URL(value);
      if (!/^https?:$/.test(page.protocol) || page.username || page.password) return "";
      const home = page.origin + "/";
      const conventional = new URL("/favicon.ico", home).href;
      const icon = await fetchIcon(conventional, controller.signal);
      if (icon) return icon;
      const html = await fetchText(home, { signal: controller.signal, redirect: "error" });
      const candidates = MemoryCovers.pageIcons(html, home)
        .filter(url => url !== conventional && MemoryCovers.iconAllowed(url, home)).slice(0, 3);
      for (const url of candidates) {
        const declared = await fetchIcon(url, controller.signal);
        if (declared) return declared;
      }
    } catch {} finally { clearTimeout(timer); }
    return "";
  }

  async function fetchImage(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(url, { credentials: "omit", redirect: "follow", referrerPolicy: "no-referrer", signal: controller.signal });
      if (!response.ok || !/^image\//i.test(response.headers.get("content-type") || "")) return null;
      if (Number(response.headers.get("content-length")) > 3000000) return null;
      const blob = await response.blob();
      return blob.size && blob.size <= 3000000 ? blob : null;
    } catch { return null; } finally { clearTimeout(timer); }
  }

  async function compress(blob) {
    try {
      const bitmap = await createImageBitmap(blob);
      const width = bitmap.width, height = bitmap.height;
      if (width * height > 50000000) { bitmap.close?.(); return ""; }
      // A site logo or placeholder share image is small or nearly square;
      // real covers are larger. Reject them instead of showing the wrong image.
      if (Math.min(width, height) < 300 || Math.max(width, height) < 500) { bitmap.close?.(); return ""; }
      if (Math.abs(width / height - 1) < 0.08 && Math.max(width, height) < 900) { bitmap.close?.(); return ""; }
      const scale = Math.min(1, 1280 / width, 720 / height);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close?.();
      for (const quality of [0.78, 0.6, 0.42, 0.28]) {
        const data = canvas.toDataURL("image/jpeg", quality);
        if (data.length <= 240000) return data;
      }
    } catch {}
    return "";
  }

  async function resolve(url, expectedTitle = "") {
    try {
      const html = await fetchText(url);
      if (!html) return { ok: false, image: "" };
      const meta = MemoryCovers.pageMeta(html, url);
      if (!meta.image || !MemoryCovers.allowed(meta.image, url)) return { ok: false, image: "" };
      // Anti-bot or login pages return the site's own share image; their title
      // does not resemble the saved memory title, so do not use that image.
      if (expectedTitle && meta.title && !similarTitle(meta.title, expectedTitle)) return { ok: false, image: "" };
      if (GENERIC_IMAGE.test(new URL(meta.image).pathname)) return { ok: false, image: "" };
      const blob = await fetchImage(meta.image);
      if (!blob) return { ok: false, image: "" };
      const image = await compress(blob);
      return { ok: !!image, image };
    } catch { return { ok: false, image: "" }; }
  }

  async function readArticle(value) {
    const url = new URL(value);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) return "";
    const html = await fetchText(url.href, { redirect: "error" });
    if (!html) return "";
    // Template contents stay inert while we select and extract text.
    const template = document.createElement("template");
    template.innerHTML = html;
    const page = template.content;
    if (page.querySelector("form input[type='password']") && !page.querySelector("article")) return "";
    page.querySelectorAll("script,style,template,noscript,nav,footer,aside,form,button,[hidden],[aria-hidden='true'],[role='navigation'],[role='dialog']").forEach(node => node.remove());
    const main = page.querySelector("article,main,[role='main']");
    const blocks = (main || page).querySelectorAll("h1,h2,h3,p,li,blockquote,pre,td");
    const lines = [...blocks].filter(block => !block.querySelector("p,li,pre,td"))
      .map(block => block.textContent.replace(/\s+/g, " ").trim()).filter(Boolean);
    const body = [...new Set(lines)].join("\n") || main?.textContent.replace(/\s+/g, " ").trim() || "";
    return body.length >= 60 ? body.slice(0, 12000) : "";
  }

  globalThis.MemoryCoverFetch = { resolve, resolveIcon, readArticle, similarTitle };
})();
