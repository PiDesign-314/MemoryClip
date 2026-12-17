(() => {
  if (globalThis.MemoryPageFloat) return;
  const preferences = MemoryPhonePreferences;
  const icons = {
    save: ["M6 5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v15l-6-4-6 4Z", "M12 7v6M9 10h6"],
    ask: ["M12 4c.6 4.3 3.7 7.4 8 8-4.3.6-7.4 3.7-8 8-.6-4.3-3.7-7.4-8-8 4.3-.6 7.4-3.7 8-8Z"],
    library: ["M4 7a1 1 0 0 1 1-1h5l2 2h7a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z"],
    region: ["M8 4H5a1 1 0 0 0-1 1v3m12-4h3a1 1 0 0 1 1 1v3m0 8v3a1 1 0 0 1-1 1h-3M4 16v3a1 1 0 0 0 1 1h3", "M9 9h6v6H9z"]
  };
  const storageKey = "phoneFloatPosition";
  const hostSelector = "memory-clip-float#mi-memory-page-float";
  const versionAttribute = "data-memory-clip-version";
  let mountedFloat;
  const size = 46;
  const inset = 12;
  const css = `
    :host { color-scheme: light; }
    * { box-sizing: border-box; }
    [hidden] { display: none !important; }
    button, textarea { font: inherit; }
    button { cursor: pointer; }
    button:focus-visible, textarea:focus-visible { outline: 2px solid #075eb8; outline-offset: 2px; }
    .logo {
      display: grid; place-items: center; width: 46px; height: 46px; padding: 5px;
      border: 1px solid #ffffffed; border-radius: 16px; background: #fff; color: #075eb8;
      box-shadow: 0 4px 16px #17294638; touch-action: none; user-select: none;
    }
    .logo img { display: block; width: 34px; height: 34px; pointer-events: none; }
    .logo span { font-size: 23px; }
    .panel {
      position: absolute; z-index: 1; width: var(--panel-width); max-height: var(--panel-height);
      overflow: auto; overscroll-behavior: contain; padding: 11px; border-radius: 18px;
      background: #fff; color: #1d2634; border: 1px solid #dfe6ee; box-shadow: 0 8px 30px #182e4c36;
    }
    .panel[data-edge="right"] { right: 0; }
    .panel[data-edge="left"] { left: 0; }
    .panel[data-placement="up"] { bottom: 54px; }
    .panel[data-placement="down"] { top: 54px; }
    .heading { display: flex; justify-content: space-between; align-items: center; padding-left: 4px; gap: 8px; }
    .heading strong { font-size: 15px; }
    .close { min-width: 44px; min-height: 44px; font-size: 20px; }
    .panel[data-view="menu"] {
      width: 46px; padding: 0; overflow: auto; border: 0; border-radius: 0; background: transparent;
      box-shadow: none; scrollbar-width: none;
    }
    .panel[data-view="menu"] .action {
      animation: menu-enter 190ms cubic-bezier(.19,.75,.29,1) both;
      animation-delay: calc(var(--index, 0) * 25ms);
    }
    .panel[data-placement="up"] { --enter-y: 13px; }
    .panel[data-placement="down"] { --enter-y: -13px; }
    @keyframes menu-enter {
      from { opacity: 0; transform: translateY(var(--enter-y)) scale(.86); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    @media (prefers-reduced-motion: reduce) {
      .panel[data-view="menu"] .action { animation: none; }
    }
    .panel[data-view="menu"]::-webkit-scrollbar { display: none; }
    .actions { display: grid; grid-template-columns: 1fr; gap: 5px; padding: 1px; }
    .actions .action {
      display: grid; place-items: center; width: 44px; min-height: 44px; border: 1px solid #ddeaf9;
      padding: 0; border-radius: 14px; background: #f5f9ff; color: #245180;
    }
    .actions .action.primary { background: #075eb8; color: #fff; border-color: #075eb8; }
    .actions .action svg {
      width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.8;
      stroke-linecap: round; stroke-linejoin: round;
    }
    .actions .action:focus-visible { outline-offset: -3px; }
    .action, .close, .submit, .source {
      min-height: 44px; border: 0; border-radius: 10px; padding: 6px 8px; color: #214268; background: #edf3fa;
    }
    .action:active, .close:active, .source:active { background: #dceaf9; }
    .action.primary, .submit { color: #fff; background: #075eb8; font-weight: 600; }
    .close { background: transparent; }
    .ask { display: grid; gap: 8px; margin: 0; }
    .ask-hint { margin: 0; color: #50647a; font-size: 13px; }
    textarea {
      width: 100%; min-height: 72px; max-height: 132px; resize: vertical; padding: 9px;
      border-radius: 10px; border: 1px solid #becbda; color: #1d2634; background: #fff; font-size: 16px;
    }
    .submit:disabled { opacity: .65; cursor: wait; }
    .answer { white-space: pre-wrap; overflow-wrap: anywhere; color: #34445a; line-height: 1.55; }
    .sources { display: grid; gap: 4px; }
    .source { text-align: start; overflow-wrap: anywhere; }
  `;

  function syncVisibility() {
    const floats = [...document.querySelectorAll(hostSelector)];
    // Extension IDs can differ after importing the same ZIP. Isolated worlds share these DOM hosts.
    const rank = node => node?.getAttribute(versionAttribute) || "";
    const primary = floats.reduce((current, node) =>
      rank(node).localeCompare(rank(current), "en", { numeric: true }) > 0 ? node : current || node, null);
    for (const node of floats) {
      const display = node === primary ? "block" : "none";
      if (node.style.display !== display) node.style.setProperty("display", display, "important");
    }
    return primary;
  }

  function mount({ api, version, request, notify, savePage, selectRegion }) {
    if (mountedFloat) return mountedFloat;
    const lifetime = new AbortController();
    const { signal } = lifetime;
    const host = document.createElement("memory-clip-float");
    host.id = "mi-memory-page-float";
    host.setAttribute(versionAttribute, version);
    const setHostStyle = (name, value) => host.style.setProperty(name, value, "important");
    for (const [name, value] of Object.entries({
      all: "initial", display: "block", position: "fixed", "z-index": "2147483647",
      inset: "auto", margin: "0", padding: "0", border: "0", background: "transparent", overflow: "visible",
      "pointer-events": "auto", "transform-origin": "top left", width: size + "px", height: size + "px",
      font: "14px/1.4 system-ui,sans-serif"
    })) setHostStyle(name, value);

    const root = host.attachShadow({ mode: "closed" });
    if (typeof host.showPopover === "function") host.setAttribute("popover", "manual");

    function present(raise = false) {
      if (!host.isConnected || !host.hasAttribute("popover")) return;
      try {
        const open = host.matches(":popover-open");
        if (open && raise) host.hidePopover();
        if (!open || raise) host.showPopover();
      } catch {
        // Keep the fixed-position host available if the document rejects popovers.
        host.removeAttribute("popover");
      }
    }
    function runtimeActive() {
      if (signal.aborted) return false;
      try {
        if (api.runtime.getManifest()?.version === version) return true;
      } catch {}
      lifetime.abort();
      observer.disconnect();
      try { api.storage.onChanged?.removeListener(onStorageChanged); } catch {}
      host.remove();
      syncVisibility();
      mountedFloat = undefined;
      return false;
    }
    let sheetApplied = false;
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      root.adoptedStyleSheets = [sheet];
      sheetApplied = true;
    } catch {}
    if (!sheetApplied) {
      const style = document.createElement("style");
      style.textContent = css;
      root.append(style);
    }

    function el(tag, className, text) {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text) node.textContent = text;
      return node;
    }

    function button(label, className, action) {
      const node = el("button", className, label);
      node.type = "button";
      node.addEventListener("click", event => {
        if (!event.isTrusted || !runtimeActive() || syncVisibility() !== host) return;
        event.stopPropagation();
        action(event);
      });
      return node;
    }

    const panel = el("section", "panel");
    panel.id = "memory-panel";
    panel.hidden = true;
    panel.setAttribute("aria-label", "记忆夹");
    const logo = button("", "logo", event => {
      if (dragged && event.detail !== 0) return;
      setView(panel.hidden ? "menu" : "");
    });
    logo.setAttribute("aria-label", "记忆夹，拖动可调整位置");
    logo.setAttribute("aria-expanded", "false");
    logo.setAttribute("aria-controls", panel.id);
    const icon = el("img");
    icon.alt = "";
    icon.draggable = false;
    const fallback = el("span", "", "📎");
    fallback.setAttribute("aria-hidden", "true");
    fallback.hidden = true;
    icon.addEventListener("error", () => { icon.hidden = true; fallback.hidden = false; });
    icon.src = api.runtime.getURL("icons/icon48.png");
    logo.append(icon, fallback);
    const heading = el("div", "heading");
    const title = el("strong", "", "记忆夹");
    const close = button("×", "close", () => { setView(""); logo.focus({ preventScroll: true }); });
    close.setAttribute("aria-label", "关闭面板");
    heading.append(title, close);

    const menu = el("div", "actions");
    const openMemory = async id => {
      const response = await request({ type: "OPEN_MEMORY", id });
      if (!response?.ok) throw new Error(response?.error || "无法打开记忆夹。");
    };
    function run(task) {
      setView("");
      Promise.resolve().then(task).catch(error => notify(error.message));
    }
    const actions = {
      save: () => run(savePage),
      ask: () => { setView("ask"); question.focus({ preventScroll: true }); },
      library: () => run(() => openMemory()),
      region: () => run(selectRegion)
    };
    const actionButtons = new Map();
    for (const [id, label] of Object.entries(preferences.actions)) {
      const action = button("", id === "save" ? "action primary" : "action", actions[id]);
      action.dataset.action = id;
      action.setAttribute("aria-label", label);
      action.title = label;
      const ns = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(ns, "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("aria-hidden", "true");
      for (const path of icons[id]) {
        const shape = document.createElementNS(ns, "path");
        shape.setAttribute("d", path);
        svg.append(shape);
      }
      action.append(svg);
      actionButtons.set(id, action);
    }

    function renderOrder(value) {
      const active = root.activeElement;
      menu.replaceChildren(...preferences.normalize(value).order.map((id, index) => {
        const button = actionButtons.get(id);
        button.style.setProperty("--index", index);
        return button;
      }));
      if (active && menu.contains(active)) active.focus({ preventScroll: true });
    }

    const form = el("form", "ask");
    form.hidden = true;
    const question = el("textarea");
    question.placeholder = "例如：我存过哪些小米手机资料？";
    question.setAttribute("aria-label", "问记忆夹");
    question.maxLength = 1800;
    question.required = true;
    const submit = el("button", "submit", "发送");
    submit.type = "submit";
    const answer = el("div", "answer");
    answer.setAttribute("role", "status");
    const sources = el("div", "sources");
    form.append(el("p", "ask-hint", "根据你已保存的记忆回答"), question, submit, answer, sources);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (!event.isTrusted || !runtimeActive() || syncVisibility() !== host || submit.disabled || !question.value.trim()) return;
      submit.disabled = true;
      answer.textContent = "正在查找相关记忆…";
      sources.replaceChildren();
      try {
        const response = await request({ type: "ASK_PAGE_MEMORY", question: question.value, url: location.href });
        if (!response?.ok) throw new Error(response?.error || "暂时无法获取回答。");
        answer.textContent = response.text.replace(/\[\[\d+\]\]/g, "");
        for (const source of response.sources || []) {
          sources.append(button(source.title, "source", () => run(() => openMemory(source.id))));
        }
      } catch (error) {
        answer.textContent = error.name === "AbortError" ? "回答超时，请重试。" : error.message;
      } finally { submit.disabled = false; }
    });

    panel.append(heading, menu, form);
    root.append(logo, panel);
    let observedRoot, observedParent;
    let lastRecovery = 0;
    let recoveries = 0;
    function mountParent() {
      const fullscreen = document.fullscreenElement;
      return fullscreen?.namespaceURI === "http://www.w3.org/1999/xhtml" &&
        !["VIDEO", "IFRAME", "OBJECT", "EMBED", "IMG", "CANVAS"].includes(fullscreen.tagName)
        ? fullscreen
        : document.documentElement;
    }
    const observer = new MutationObserver(() => {
      if (!runtimeActive()) return;
      const parent = mountParent();
      if (parent && host.parentNode !== parent) {
        const now = performance.now();
        if (now - lastRecovery > 2000 || observedParent !== parent) recoveries = 0;
        // Avoid a mutation loop if a page continuously removes foreign nodes.
        if (recoveries < 3) {
          lastRecovery = now;
          recoveries++;
          attach();
        }
      }
      if (host.isConnected) queueReflow();
    });
    function attach(raise = false) {
      const pageRoot = document.documentElement;
      if (!pageRoot || !runtimeActive()) return;
      const parent = mountParent();
      if (observedRoot !== pageRoot || observedParent !== parent) {
        observer.disconnect();
        observer.observe(document, { childList: true });
        observer.observe(pageRoot, { childList: true });
        if (parent !== pageRoot) observer.observe(parent, { childList: true });
        observedRoot = pageRoot;
        observedParent = parent;
      }
      if (host.parentNode !== parent) parent.append(host);
      if (syncVisibility() === host) present(raise);
    }

    let position = { edge: "right", ratio: 0.68 };
    let pointer;
    let dragged = false;
    let moveCount = 0;
    function viewport() {
      const visible = window.visualViewport;
      const scale = Math.max(1, 1 / (visible?.scale || 1));
      return { x: visible?.offsetLeft || 0, y: visible?.offsetTop || 0,
        width: visible?.width || innerWidth, height: visible?.height || innerHeight, scale };
    }
    function place(dragX) {
      if (host.style.display === "none" || !host.isConnected) return;
      const view = viewport();
      const margin = inset * view.scale;
      const minX = view.x + margin;
      const maxX = Math.max(minX, view.x + view.width - size * view.scale - margin);
      const maxY = Math.max(margin, view.height - size * view.scale - margin);
      const preferredOffset = margin + (maxY - margin) * position.ratio;
      const preferredX = position.edge === "left" ? minX : maxX;
      let offset = preferredOffset;
      let x = dragX == null ? preferredX : Math.max(minX, Math.min(maxX, dragX));

      function move(left, top) {
        setHostStyle("left", left + "px");
        setHostStyle("top", (view.y + top) + "px");
      }
      function reachable() {
        const box = host.getBoundingClientRect();
        return [[.5, .5], [.23, .23], [.77, .77]].every(([u, v]) =>
          document.elementFromPoint(box.left + box.width * u, box.top + box.height * v) === host);
      }
      setHostStyle("transform", "scale(" + view.scale + ")");
      move(x, offset);
      // An ordinary site widget may sit above our button. Try nearby slots while
      // preserving the user's stored anchor and keeping page-owned dialogs on top.
      if (dragX == null && !pointer && host.style.visibility !== "hidden" && document.elementFromPoint && !reachable()) {
        const otherX = position.edge === "left" ? maxX : minX;
        const step = (size + 10) * view.scale;
        const offsets = [...new Set([0, -1, 1, -2, 2].map(delta =>
          Math.max(margin, Math.min(maxY, preferredOffset + delta * step))))];
        const spots = [preferredX, otherX].flatMap(left => offsets.map(top => ({ left, top })));
        const free = spots.slice(1).find(spot => {
          move(spot.left, spot.top);
          return reachable();
        });
        if (free) {
          x = free.left;
          offset = free.top;
        } else move(x, offset);
      }

      panel.dataset.edge = minX === maxX ? position.edge : x <= (minX + maxX) / 2 ? "left" : "right";
      panel.dataset.placement = offset > view.height / 2 ? "up" : "down";
      const room = panel.dataset.placement === "up" ? offset : view.height - offset - size * view.scale;
      host.style.setProperty("--panel-width", Math.max(size, Math.min(312, view.width / view.scale - 2 * inset)) + "px");
      host.style.setProperty("--panel-height", Math.max(size, room / view.scale - inset * 2) + "px");
    }
    function setView(view) {
      panel.hidden = !view;
      panel.dataset.view = view;
      heading.hidden = view !== "ask";
      menu.hidden = view !== "menu";
      form.hidden = view !== "ask";
      title.textContent = view === "ask" ? "问记忆夹" : "记忆夹";
      logo.setAttribute("aria-expanded", String(Boolean(view)));
      place();
    }
    logo.addEventListener("pointerdown", event => {
      if (!event.isTrusted || !runtimeActive() || syncVisibility() !== host || event.button !== 0 || !event.isPrimary) return;
      dragged = false;
      pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, left: parseFloat(host.style.left) };
      logo.setPointerCapture(event.pointerId);
    });
    logo.addEventListener("pointermove", event => {
      if (pointer?.id !== event.pointerId) return;
      const view = viewport();
      if (!dragged && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) < 7 * view.scale) return;
      if (!dragged) { setView(""); moveCount++; }
      dragged = true;
      const y = event.clientY - view.y - (inset + size / 2) * view.scale;
      position.ratio = Math.max(0, Math.min(1, y / Math.max(1, view.height - (size + 2 * inset) * view.scale)));
      position.edge = event.clientX - view.x > view.width / 2 ? "right" : "left";
      place(pointer.left + event.clientX - pointer.x);
    });
    const release = event => {
      if (pointer?.id !== event.pointerId) return;
      pointer = null;
      place();
      if (dragged) {
        try { api.storage.local.set({ [storageKey]: position }); } catch {}
      }
    };
    logo.addEventListener("pointerup", release);
    logo.addEventListener("pointercancel", release);
    document.addEventListener("pointerdown", event => {
      if (runtimeActive() && !panel.hidden && !event.composedPath().includes(host)) setView("");
    }, { capture: true, signal });
    root.addEventListener("keydown", event => {
      if (event.key === "Escape" && !panel.hidden) { setView(""); logo.focus({ preventScroll: true }); }
    });
    let reflowFrame = 0;
    function queueReflow() {
      if (reflowFrame) return;
      reflowFrame = requestAnimationFrame(() => {
        reflowFrame = 0;
        if (!runtimeActive() || !host.isConnected || syncVisibility() !== host) return;
        present();
        if (!pointer && !document.hidden) place();
      });
    }
    window.addEventListener("resize", queueReflow, { signal });
    window.addEventListener("load", queueReflow, { signal });
    window.addEventListener("scroll", queueReflow, { passive: true, signal });
    window.addEventListener("pageshow", () => { recoveries = 0; attach(); queueReflow(); }, { signal });
    document.addEventListener("fullscreenchange", () => { recoveries = 0; attach(true); queueReflow(); }, { signal });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) { attach(); queueReflow(); }
    }, { signal });
    window.visualViewport?.addEventListener("resize", queueReflow, { signal });
    window.visualViewport?.addEventListener("scroll", queueReflow, { signal });
    function onStorageChanged(changes, area) {
      if (area === "local" && changes[preferences.key]) renderOrder(changes[preferences.key].newValue);
    }
    observer.observe(document, { childList: true });
    attach();
    if (signal.aborted) return;
    place();
    renderOrder();
    api.storage.onChanged?.addListener(onStorageChanged);
    try {
      api.storage.local.get([storageKey, preferences.key], data => {
        renderOrder(data?.[preferences.key]);
        const saved = data?.[storageKey];
        if (moveCount || !saved || !["left", "right"].includes(saved.edge) || !Number.isFinite(saved.ratio)) return;
        position = { edge: saved.edge, ratio: Math.max(0, Math.min(1, saved.ratio)) };
        place();
      });
    } catch {}
    mountedFloat = {
      hide() {
        setView("");
        setHostStyle("visibility", "hidden");
        return () => { host.style.removeProperty("visibility"); queueReflow(); };
      }
    };
    return mountedFloat;
  }

  globalThis.MemoryPageFloat = { mount };
})();
