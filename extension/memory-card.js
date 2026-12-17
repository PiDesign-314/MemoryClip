/* Shared card renderer for the library and related memories. */
(()=>{
function el(tag, className, content) { const node=document.createElement(tag);if(className)node.className=className;if(content!=null)node.textContent=content;return node; }
function previewPlaceholder(label) {
  const placeholder = el("span", "memory-preview-empty");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 32 32");svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");
  for (const [tag, attributes] of [["rect",{x:4,y:5,width:24,height:22,rx:4}],["circle",{cx:12,cy:12,r:2}],["path",{d:"m5 23 7-7 6 5 4-4 5 6"}]]) {
    const shape = document.createElementNS(svg.namespaceURI, tag);
    for (const [name,value] of Object.entries(attributes)) shape.setAttribute(name, String(value));
    shape.setAttribute("stroke", "currentColor");shape.setAttribute("stroke-width", "1.25");svg.append(shape);
  }
  placeholder.append(svg, el("span", "", label));return placeholder;
}

function cardTimestamp(value) {
  const date=new Date(value);if(Number.isNaN(date.getTime()))return "未知时间";
  const now=new Date(),yesterday=new Date(now);yesterday.setDate(yesterday.getDate()-1);
  const sameDay=other=>date.getFullYear()===other.getFullYear()&&date.getMonth()===other.getMonth()&&date.getDate()===other.getDate();
  const day=sameDay(now)?"今天":sameDay(yesterday)?"昨天":(date.getFullYear()===now.getFullYear()?"":date.getFullYear()+"年")+(date.getMonth()+1)+"月"+date.getDate()+"日";
  return day+" "+new Intl.DateTimeFormat("zh-CN",{hour:"2-digit",minute:"2-digit",hour12:false}).format(date);
}

function linkPlaceholder(memory) {
  const source = MemoryDetail.sourceIdentity(memory.url, memory.sourceIcon);
  const host = source.host || source.name || "";
  const box = el("span", "memory-preview-empty memory-preview-link");
  box.append(el("strong", "memory-preview-initial", (host || "链").slice(0, 1).toUpperCase()));
  box.append(el("span", "memory-preview-host", host || "链接"));
  return box;
}

function create(memory, source = MemoryDetail.sourceIdentity(memory.url, memory.sourceIcon)) {
  const title = memory.title || "未命名网页";
  const card = el("a", "memory-card");
  card.href = "detail.html?id=" + encodeURIComponent(memory.id);
  card.dataset.memoryId = memory.id;
  card.setAttribute("aria-label", title);
  const copy = el("div", "memory-copy");
  copy.append(el("h3", "", title), el("p", "memory-excerpt", memory.summary || "摘要尚未生成，点开看看保存的内容。"));
  const kind = MemoryDetail.mediaKind(memory);
  const meta = el("div", "memory-meta");
  const icon = el("span", "memory-source-icon");icon.setAttribute("aria-hidden", "true");
  const fallback = el("span", "source-fallback");const generic = el("img");generic.src=MemoryDetail.sourceIdentity('').icon;generic.alt="";generic.width=18;generic.height=18;fallback.append(generic);icon.append(fallback);
  if (source.icon) {
    const logo = el("img", "source-logo");logo.alt="";logo.width=18;logo.height=18;logo.draggable=false;
    logo.referrerPolicy="no-referrer";logo.loading="lazy";fallback.hidden=true;
    logo.addEventListener("error",()=>{logo.hidden=true;fallback.hidden=false;});
    logo.src=source.icon;icon.append(logo);
  }
  const name = el("span", "memory-source-name", source.name);name.title=source.host;
  const time = el("time", "memory-time", cardTimestamp(memory.createdAt));
  time.title=MemoryDetail.timestamp(memory.createdAt);
  if (!Number.isNaN(Date.parse(memory.createdAt))) time.dateTime=memory.createdAt;
  meta.append(icon,name,time);copy.append(meta);
  const preview = el("div", "memory-preview");
  const placeholder = memory.type === 'region' ? previewPlaceholder("暂无截图") : linkPlaceholder(memory);
  placeholder.setAttribute("aria-hidden", "true");
  preview.append(placeholder);
  const image = MemoryDetail.cover(memory);
  if (image) {
    const img = el("img", "memory-thumbnail");img.alt="";img.draggable=false;img.loading="lazy";img.decoding="async";img.referrerPolicy="no-referrer";
    placeholder.hidden=true;
    img.addEventListener("error",()=>{img.hidden=true;placeholder.hidden=false;});
    img.src=image;preview.append(img);
  }
  // 小布记忆式角标：类型图标叠在缩略图右下角，白图深底，不占正文一行。
  const badge = el("span", "memory-type-badge");
  badge.innerHTML = MemoryDetail.mediaIcon(kind);
  badge.title = MemoryDetail.mediaLabel(kind);
  badge.setAttribute("role", "img");
  badge.setAttribute("aria-label", MemoryDetail.mediaLabel(kind));
  preview.append(badge);
  card.append(copy,preview);
  return card;
}

globalThis.MemoryCard={create};
})();
