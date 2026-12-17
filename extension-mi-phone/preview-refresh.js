/* One-off maintenance: replace legacy viewport screenshots with the page's own
   cover. Runs only on an explicit click, one memory at a time. */
(() => {
  const button = document.getElementById("refresh-previews");
  const status = document.getElementById("preview-refresh-status");
  if (!button || !status) return;
  let running = false;

  const report = text => { status.textContent = text; };

  async function fetchText(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(url, { credentials: "omit", redirect: "follow", referrerPolicy: "no-referrer", signal: controller.signal });
      if (!response.ok) return "";
      if (!/html/i.test(response.headers.get("content-type") || "")) return "";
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

  async function fetchImage(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(url, { credentials: "omit", redirect: "follow", referrerPolicy: "no-referrer", signal: controller.signal });
      if (!response.ok) return null;
      if (!/^image\//i.test(response.headers.get("content-type") || "")) return null;
      if (Number(response.headers.get("content-length")) > 3000000) return null;
      const blob = await response.blob();
      return blob.size && blob.size <= 3000000 ? blob : null;
    } catch { return null; } finally { clearTimeout(timer); }
  }

  async function compress(blob) {
    try {
      const bitmap = await createImageBitmap(blob);
      if (bitmap.width * bitmap.height > 50000000) { bitmap.close?.(); return ""; }
      const scale = Math.min(1, 1280 / bitmap.width, 720 / bitmap.height);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close?.();
      for (const quality of [0.78, 0.6, 0.42, 0.28]) {
        const data = canvas.toDataURL("image/jpeg", quality);
        if (data.length <= 240000) return data;
      }
    } catch {}
    return "";
  }

  async function coverFor(memory) {
    const html = await fetchText(memory.url);
    if (!html) return "";
    const cover = MemoryCovers.pageCover(html, memory.url);
    if (!cover || !MemoryCovers.allowed(cover, memory.url)) return "";
    const blob = await fetchImage(cover);
    return blob ? compress(blob) : "";
  }

  button.addEventListener("click", async () => {
    if (running) return;
    running = true;
    button.disabled = true;
    try {
      const data = await store.read();
      const targets = data.memories.filter(memory => memory.type === "page" &&
        memory.previewOrigin !== "cover" && memory.previewOrigin !== "uploaded");
      if (!targets.length) {
        report("所有页面记忆都已是网页封面，无需更新。");
        return;
      }
      let updated = 0, skipped = 0, index = 0;
      for (const memory of targets) {
        index++;
        report(`正在更新 ${index}/${targets.length}：${memory.title || memory.site || "未命名网页"}`);
        const image = await coverFor(memory);
        if (!image) { skipped++; continue; }
        const result = await send({ type: "UPDATE_MEMORY", id: memory.id, previewImage: image, previewOrigin: "cover" })
          .catch(() => ({ ok: false }));
        if (result && result.ok) updated++; else skipped++;
        await new Promise(resolve => setTimeout(resolve, 120));
      }
      report(`预览更新完成：${updated} 条已换成网页封面，${skipped} 条未找到可用封面。`);
    } catch (error) {
      report("更新失败：" + error.message + "，可稍后重试。");
    } finally {
      running = false;
      button.disabled = false;
    }
  });
})();
