const byId = id => document.getElementById(id);
const memoryId = new URLSearchParams(location.search).get("id");
let card;
let shareFile;

function makeLink(format) {
  return "export.html?" + new URLSearchParams({ id: memoryId, format, from: "share" });
}

function notify(message) {
  byId("share-status").textContent = message;
}

async function copy(text, confirmation) {
  const fallback = byId("copy-fallback");
  try {
    await navigator.clipboard.writeText(text);
    fallback.hidden = true;
    notify(confirmation);
  } catch {
    fallback.value = text;
    fallback.hidden = false;
    fallback.focus();
    fallback.select();
    notify("请选中内容手动复制。");
  }
}

function wrapLines(ctx, text, width) {
  const pieces = text.match(/[A-Za-z0-9+#_.-]+|\s+|./gu) || [];
  const lines = [];
  let line = "";
  for (const piece of pieces) {
    const parts = ctx.measureText(piece).width > width ? [...piece] : [piece];
    for (const part of parts) {
      if (line && ctx.measureText(line + part).width > width) {
        lines.push(line.trimEnd());
        line = "";
      }
      if (line || part.trim()) line += part;
    }
  }
  if (line) lines.push(line.trimEnd());
  return lines;
}

async function renderImage(model) {
  const canvas = document.createElement("canvas");
  const width = 900;
  const padding = 60;
  const column = width - padding * 2;
  const ctx = canvas.getContext("2d");
  const font = 'system-ui, "Microsoft YaHei", sans-serif';
  const blocks = [];
  let y = 111;
  function text(value, size, advance, color, weight = 400, indent = 0) {
    if (!value) return;
    const style = weight + " " + size + "px " + font;
    ctx.font = style;
    const lines = wrapLines(ctx, value, column - indent);
    blocks.push({ style, color, lines, y, advance, x: padding + indent });
    y += lines.length * advance;
  }

  text(model.title, 48, 64, "#1d1d1f", 700);
  y += 15;
  text(model.source, 26, 38, "#56565b");
  let accent;
  if (model.summary) {
    y += 32;
    const top = y;
    text(model.label, 25, 38, "#005fbf", 700, 22);
    y += 5;
    text(model.summary, 32, 50, "#1d1d1f", 400, 22);
    accent = { top, height: y - top };
  }

  const image = byId("card-image");
  let photo;
  if (!image.hidden && image.naturalWidth && image.naturalHeight) {
    y += 32;
    const ratio = Math.min(column / image.naturalWidth, 640 / image.naturalHeight);
    photo = { y, width: image.naturalWidth * ratio, height: image.naturalHeight * ratio };
    y += photo.height;
  }
  canvas.width = width;
  canvas.height = Math.ceil(y + padding);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textBaseline = "top";
  const brand = byId("share-card").querySelector(".brand-mark");
  if (brand.naturalWidth) ctx.drawImage(brand, padding, 46, 36, 36);
  ctx.font = "650 27px " + font;
  ctx.fillStyle = "#005fbf";
  ctx.fillText("记忆夹", padding + 49, 48);
  if (accent) {
    ctx.fillStyle = "#0071e3";
    ctx.fillRect(padding, accent.top, 4, accent.height);
  }
  for (const block of blocks) {
    ctx.font = block.style;
    ctx.fillStyle = block.color;
    block.lines.forEach((line, index) => ctx.fillText(line, block.x, block.y + index * block.advance));
  }
  if (photo) {
    ctx.fillStyle = "#f5f5f7";
    ctx.fillRect(padding, photo.y, column, photo.height);
    ctx.drawImage(image, (width - photo.width) / 2, photo.y, photo.width, photo.height);
  }
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw Error("图片无法生成");
  return new File([blob], MemoryDetail.filename(model.title).replace(/\.md$/i, ".png"), { type: blob.type });
}

byId("save").addEventListener("click", () => byId("save-dialog").showModal());
byId("close-save").addEventListener("click", () => byId("save-dialog").close());
byId("copy-link").addEventListener("click", () => copy(card.url, "原文链接已复制。"));
byId("save-image").addEventListener("click", () => {
  const link = document.createElement("a");
  const url = URL.createObjectURL(shareFile);
  try {
    link.href = url;
    link.download = shareFile.name;
    document.body.append(link);
    link.click();
    notify("已发起图片保存，可在浏览器下载中查看。");
  } catch {
    notify("当前浏览器未能保存图片，可在分享预览中复制原文链接。");
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    byId("save-dialog").close();
  }
});

byId("system-share").addEventListener("click", async () => {
  const fallback = [card.title, card.summary, card.url].filter(Boolean).join("\n");
  const files = shareFile ? { files: [shareFile] } : null;
  if (typeof navigator.share === "function") {
    try {
      const data = files && navigator.canShare?.(files) ? { title: card.title, ...files } :
        { title: card.title, ...(card.summary ? { text: card.summary } : {}), ...(card.url ? { url: card.url } : {}) };
      await navigator.share(data);
      return;
    } catch (error) {
      if (error.name === "AbortError") return;
    }
  }
  await copy(fallback, "系统分享暂不可用，已复制可分享的内容。");
});

async function load() {
  const { memories } = await store.read();
  const memory = memories.find(item => item.id === memoryId);
  if (!memory) {
    byId("loading").textContent = "这条记忆不存在或已被删除。";
    return;
  }
  const url = MemoryDetail.sourceUrl(memory.url);
  const source = url ? MemoryDetail.sourceIdentity(url, memory.sourceIcon) : null;
  const label = memory.analysisScope === "screen" ? "屏幕摘要" :
    memory.analysisScope === "partial" ? "模型整理 · 基于部分内容" : "模型整理";
  card = { title: memory.title || "未命名记忆", label, url, source: source ? source.name : "", summary: MemoryText.shareSummary(memory) };
  byId("back-detail").href = "detail.html?id=" + encodeURIComponent(memoryId);
  byId("card-title").textContent = card.title;
  byId("card-source").textContent = card.source;
  byId("card-source").hidden = !card.source;
  byId("card-summary").textContent = card.summary;
  byId("card-analysis-label").textContent = card.label;
  byId("card-analysis").hidden = !card.summary;
  byId("copy-link").disabled = !url;
  byId("save-pdf").href = makeLink("print");
  byId("save-markdown").href = makeLink("markdown");
  byId("loading").hidden = true;
  byId("share-card").hidden = false;
  byId("share-toolbar").hidden = false;

  const preview = MemoryDetail.preview(memory);
  const image = byId("card-image");
  if (/^data:image\//i.test(preview)) {
    image.src = preview;
    image.hidden = !await image.decode().then(() => true, () => false);
  }
  try {
    await byId("share-card").querySelector(".brand-mark").decode().catch(() => {});
    shareFile = await renderImage(card);
    byId("save-image").disabled = false;
  } catch {
    notify("暂时无法生成分享图，仍可复制链接或导出文档。");
  }
}

load().catch(() => { byId("loading").textContent = "无法读取记忆，请刷新后重试。"; });
