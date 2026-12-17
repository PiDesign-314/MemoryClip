/* One FolderFloat per collection. The folder shows a fanned preview of its
   memories and the count; opening the collection is one click away. */
(() => {
  const FAN = {
    1: [{ x: 0, r: 0 }],
    2: [{ x: -11, r: -5 }, { x: 11, r: 5 }],
    3: [{ x: -21, r: -7 }, { x: 0, r: 0 }, { x: 21, r: 7 }]
  };

  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text != null) element.textContent = text;
    return element;
  }

  function create({ id, name, color, count = 0, previews = [], onOpen } = {}) {
    const card = node("button", "folder-float");
    card.type = "button";
    if (id) card.dataset.collection = id;
    card.setAttribute("aria-label", name + "，" + count + " 条记忆，打开合集");
    card.title = name + " · " + count + " 条记忆";

    const body = node("span", "folder-float__body");
    const tint = collectionColor(color);
    if (tint) {
      const channels = tint.slice(1).match(/../g).map(value => parseInt(value, 16));
      body.style.setProperty("--folder-rgb", channels.join(", "));
    }
    body.setAttribute("aria-hidden", "true");
    const back = node("span", "folder-float__back");
    body.append(back);

    const images = previews.slice(0, 3);
    if (!images.length && count > 0) images.push("");
    const fan = FAN[images.length] || FAN[3];
    images.forEach((src, index) => {
      const preview = node("span", "folder-float__preview");
      preview.style.setProperty("--tx", fan[index].x + "px");
      preview.style.setProperty("--rot", fan[index].r + "deg");
      if (src) {
        const image = node("img");
        image.src = src;
        image.alt = "";
        image.loading = "lazy";
        image.decoding = "async";
        image.draggable = false;
        preview.append(image);
      }
      body.append(preview);
    });

    const front = node("span", "folder-float__front");
    front.append(node("span", "folder-float__count", String(count)));
    body.append(front);

    const label = node("span", "folder-float__name", name);
    card.append(body, label);
    card.addEventListener("click", () => onOpen?.());
    return card;
  }

  globalThis.MemoryFolderFloat = { create };
})();
