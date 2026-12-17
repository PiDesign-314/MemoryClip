(() => {
  const get = id => document.getElementById(id);
  const menu = get("collection-menu");
  const title = get("collection-menu-title");
  const options = get("collection-menu-options");
  const editor = get("collection-menu-editor");
  const nameField = get("collection-menu-name");
  const colorField = get("collection-menu-color");
  const hexField = get("collection-menu-hex");
  const save = get("collection-menu-save");
  const cancel = get("collection-menu-cancel");
  const status = get("collection-menu-status");
  const rename = get("collection-menu-rename");
  const remove = get("collection-menu-delete");
  const openFolder = get("collection-menu-open");
  const custom = get("collection-menu-custom");
  const swatches = get("collection-swatches");
  const toolbar = get("collection-actions");
  const defaultColor = "#ccd0d8";
  const viewport = window.visualViewport;
  let active;
  let mode;
  let saving = false;

  function position() {
    if (!active) return;
    const x = viewport?.offsetLeft || 0;
    const y = viewport?.offsetTop || 0;
    const width = viewport?.width || document.documentElement.clientWidth;
    const height = viewport?.height || window.innerHeight;
    const margin = 8;
    const gap = 4;
    menu.style.maxWidth = Math.max(0, width - margin * 2) + "px";
    menu.style.maxHeight = Math.max(0, height - margin * 2) + "px";
    const maxLeft = x + width - margin - menu.offsetWidth;
    const maxTop = y + height - margin - menu.offsetHeight;
    const { x: pointX, y: pointY } = active.point;
    const left = pointX + gap <= maxLeft ? pointX + gap : pointX - gap - menu.offsetWidth;
    const top = pointY + gap <= maxTop ? pointY + gap : pointY - gap - menu.offsetHeight;
    menu.style.left = Math.max(x + margin, Math.min(maxLeft, left)) + "px";
    menu.style.top = Math.max(y + margin, Math.min(maxTop, top)) + "px";
  }

  function restoreFocus(origin, id) {
    const replacement = [...document.querySelectorAll("[data-collection-menu-for]")]
      .find(button => button.dataset.collectionMenuFor === id && button.getClientRects().length);
    const fallback = get("collection-shelf").hidden ? get("add-collection") : get("shelf-new");
    (origin.isConnected && origin.getClientRects().length ? origin : replacement || fallback)
      ?.focus({ preventScroll: true });
  }

  function close(focus = false) {
    if (!active || saving) return;
    const { origin, id } = active;
    active = undefined;
    menu.hidden = true;
    origin.setAttribute("aria-expanded", "false");
    if (focus) restoreFocus(origin, id);
  }

  function showError(message = "") {
    status.hidden = !message;
    status.textContent = message;
    position();
  }

  function showMode(next) {
    mode = next;
    options.hidden = next !== "options";
    editor.hidden = !options.hidden;
    get("collection-menu-name-label").hidden = next !== "rename";
    get("collection-menu-color-label").hidden = next !== "color";
    get("collection-menu-confirm").hidden = next !== "delete";
    save.textContent = next === "delete" ? "删除合集" : "保存";
    save.classList.toggle("collection-menu-danger", next === "delete");
    showError();
    if (next === "rename") { nameField.focus({ preventScroll: true }); nameField.select(); }
    if (next === "color") { hexField.focus({ preventScroll: true }); hexField.select(); }
    if (next === "delete") cancel.focus({ preventScroll: true });
  }

  function open(id, origin, point) {
    if (saving) return;
    const collection = id === "unfiled" ? { name: "未分类", color: state.unfiledColor }
      : state.collections.find(item => item.id === id);
    if (!collection) return;
    close();
    active = { id, origin, point };
    origin.setAttribute("aria-expanded", "true");
    title.textContent = collection.name;
    nameField.value = collection.name;
    const color = collectionColor(collection.color);
    colorField.value = color || defaultColor;
    hexField.value = colorField.value;
    rename.hidden = remove.hidden = id === "unfiled";
    for (const chip of swatches.children) chip.setAttribute("aria-pressed", String(chip.dataset.color === color));
    menu.hidden = false;
    showMode("options");
    menu.focus({ preventScroll: true });
  }

  function openFrom(id, origin) {
    const bounds = origin.getBoundingClientRect();
    open(id, origin, { x: bounds.left, y: bounds.bottom });
  }

  async function commit(type, values) {
    if (!active || saving) return;
    const { id, origin } = active;
    saving = true;
    menu.setAttribute("aria-busy", "true");
    save.disabled = cancel.disabled = true;
    showError();
    try {
      const result = await send({ type, id, ...values });
      if (!result?.ok) throw new Error(result?.error || "操作未完成，请重试。");
      state = await store.read();
      saving = false;
      close();
      render();
      restoreFocus(origin, id);
    } catch (error) {
      showError(error.message);
    } finally {
      saving = false;
      menu.removeAttribute("aria-busy");
      save.disabled = cancel.disabled = false;
    }
  }

  for (const [label, color] of [
    ["默认", ""], ["红色", "#f47d8c"], ["橙色", "#f9a263"], ["黄色", "#ebc358"],
    ["绿色", "#6ac692"], ["青色", "#62bdd9"], ["蓝色", "#779ff4"], ["紫色", "#b797e5"]
  ]) {
    const chip = document.createElement("button");
    chip.className = "collection-swatch";
    chip.type = "button";
    chip.dataset.color = color;
    chip.style.setProperty("--swatch", color || defaultColor);
    chip.title = label;
    chip.setAttribute("aria-label", label);
    chip.addEventListener("click", () => commit("SET_COLLECTION_COLOR", { color }));
    swatches.append(chip);
  }

  openFolder.addEventListener("click", () => {
    if (!active || saving) return;
    const { id } = active;
    close();
    enterCollection(id);
    const heading = get("list-title");
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  });
  rename.addEventListener("click", () => { if (!saving) showMode("rename"); });
  custom.addEventListener("click", () => { if (!saving) showMode("color"); });
  remove.addEventListener("click", () => { if (!saving) showMode("delete"); });
  cancel.addEventListener("click", () => backToOptions());
  colorField.addEventListener("input", () => { hexField.value = colorField.value; });
  hexField.addEventListener("input", () => {
    const color = collectionColor(hexField.value.trim());
    if (color) colorField.value = color;
  });
  editor.addEventListener("submit", event => {
    event.preventDefault();
    if (mode === "rename") return commit("RENAME_COLLECTION", { name: nameField.value });
    if (mode === "delete") return commit("DELETE_COLLECTION");
    const color = collectionColor(hexField.value.trim());
    if (!color) { showError("请输入 # 开头的六位十六进制颜色。"); return; }
    commit("SET_COLLECTION_COLOR", { color });
  });

  function backToOptions() {
    const action = { rename, color: custom, delete: remove }[mode];
    showMode("options");
    action?.focus({ preventScroll: true });
  }

  menu.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      event.preventDefault();
      if (saving) return;
      if (mode === "options") close(true);
      else backToOptions();
    }
    if (mode !== "options" || !["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const controls = [...options.querySelectorAll("button:not([hidden])")];
    const index = controls.indexOf(document.activeElement);
    const next = event.key === "Home" || (index < 0 && event.key === "ArrowDown") ? 0
      : event.key === "End" || index < 0 ? controls.length - 1
      : (index + (event.key === "ArrowDown" ? 1 : -1) + controls.length) % controls.length;
    controls[next]?.focus();
  });

  document.addEventListener("pointerdown", event => {
    if (active && !menu.contains(event.target) && !active.origin.contains(event.target)) close();
  });
  document.addEventListener("focusin", event => {
    if (active && !menu.contains(event.target) && event.target !== active.origin) close();
  });
  window.addEventListener("scroll", event => {
    if (!(event.target instanceof Node) || !menu.contains(event.target)) close();
  }, { capture: true, passive: true });
  window.addEventListener("resize", position);
  viewport?.addEventListener("resize", position);
  viewport?.addEventListener("scroll", position);
  toolbar.addEventListener("click", () => {
    if (active?.origin === toolbar) close(true);
    else openFrom(selectedCollection, toolbar);
  });

  function bind(button, id) {
    button.dataset.collectionMenuFor = id;
    button.setAttribute("aria-haspopup", "dialog");
    button.setAttribute("aria-controls", menu.id);
    button.setAttribute("aria-expanded", "false");
    let hold;
    let suppress = false;
    function clearHold() {
      if (hold) clearTimeout(hold.timer);
      hold = undefined;
    }
    button.addEventListener("contextmenu", event => {
      event.preventDefault();
      if (hold || event.pointerType === "touch") suppress = true;
      clearHold();
      if (suppress && active?.origin === button) return;
      if (event.clientX || event.clientY) open(id, button, { x: event.clientX, y: event.clientY });
      else openFrom(id, button);
    });
    button.addEventListener("keydown", event => {
      if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
      event.preventDefault();
      openFrom(id, button);
    });
    button.addEventListener("pointerdown", event => {
      clearHold();
      suppress = false;
      if (event.pointerType !== "touch" || !event.isPrimary) return;
      const point = { x: event.clientX, y: event.clientY };
      hold = { ...point, timer: setTimeout(() => {
        if (!button.isConnected) return;
        suppress = true;
        open(id, button, point);
      }, 520) };
    }, { passive: true });
    button.addEventListener("pointermove", event => {
      if (hold && Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > 10) clearHold();
    }, { passive: true });
    for (const type of ["pointerup", "pointercancel", "pointerleave"]) button.addEventListener(type, clearHold);
    button.addEventListener("click", event => {
      if (!suppress) return;
      suppress = false;
      if (event.detail > 0) { event.preventDefault(); event.stopImmediatePropagation(); }
    }, true);
  }

  globalThis.MemoryCollectionMenu = { bind };
})();
