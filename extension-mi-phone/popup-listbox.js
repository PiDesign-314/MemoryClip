(() => {
  let opened;
  const viewport = window.visualViewport;

  function position() {
    if (!opened) return;
    const { button, menu, align } = opened;
    const bounds = button.getBoundingClientRect();
    const x = viewport?.offsetLeft || 0;
    const y = viewport?.offsetTop || 0;
    const width = viewport?.width || document.documentElement.clientWidth;
    const height = viewport?.height || window.innerHeight;
    const pad = 10;
    const gap = 7;
    const above = bounds.top - y - pad - gap;
    const below = y + height - bounds.bottom - pad - gap;
    const desired = Math.min(menu.scrollHeight, 290);
    const top = above >= desired || above >= below;
    const menuWidth = Math.min(235, width - pad * 2);
    const left = align === "end" ? bounds.right - menuWidth : bounds.left;
    menu.style.width = menuWidth + "px";
    menu.style.maxHeight = Math.max(0, Math.min(290, top ? above : below)) + "px";
    menu.style.left = Math.max(x + pad, Math.min(left, x + width - menuWidth - pad)) + "px";
    menu.style.top = (top ? bounds.top - gap - menu.offsetHeight : bounds.bottom + gap) + "px";
  }

  function close(restoreFocus = false) {
    if (!opened) return;
    const { button, menu } = opened;
    opened = undefined;
    menu.hidden = true;
    button.setAttribute("aria-expanded", "false");
    if (restoreFocus) button.focus({ preventScroll: true });
  }

  document.addEventListener("pointerdown", event => {
    if (opened && !opened.menu.contains(event.target) && !opened.button.contains(event.target)) close();
  });
  window.addEventListener("scroll", event => { if (event.target !== opened?.menu) position(); }, { capture: true, passive: true });
  window.addEventListener("resize", position);
  viewport?.addEventListener("resize", position);
  viewport?.addEventListener("scroll", position);

  function attach(select, button, align = "start") {
    const menu = document.createElement("div");
    menu.className = "popup-listbox";
    menu.id = select.id + "-options";
    menu.hidden = true;
    menu.setAttribute("role", "listbox");
    menu.setAttribute("aria-label", select.getAttribute("aria-label"));
    document.body.append(menu);
    button.setAttribute("aria-controls", menu.id);
    button.setAttribute("aria-haspopup", "listbox");
    button.setAttribute("aria-expanded", "false");
    const label = button.querySelector("[data-menu-label]");

    function sync() {
      const current = select.selectedOptions[0]?.textContent || "";
      button.disabled = select.disabled;
      button.setAttribute("aria-label", select.getAttribute("aria-label") + (current ? "，" + current : ""));
      if (label) label.textContent = current;
      if (opened?.menu === menu) close(true);
    }

    function open() {
      close();
      menu.replaceChildren(...[...select.options].filter(option => !option.disabled).map(option => {
        const item = document.createElement("button");
        item.type = "button";
        item.tabIndex = -1;
        item.className = "popup-listbox__row";
        if (option.value === "manage") item.classList.add("popup-listbox__action");
        item.setAttribute("role", "option");
        item.setAttribute("aria-selected", String(option.selected));
        item.textContent = option.textContent;
        item.addEventListener("click", () => {
          close(true);
          if (select.value === option.value) return;
          select.value = option.value;
          select.dispatchEvent(new Event("change", { bubbles: true }));
          sync();
        });
        return item;
      }));
      menu.hidden = false;
      opened = { button, menu, align };
      button.setAttribute("aria-expanded", "true");
      position();
      (menu.querySelector('[aria-selected="true"]') || menu.firstElementChild)?.focus();
    }

    button.addEventListener("click", () => {
      if (opened?.menu === menu) close(true);
      else open();
    });
    button.addEventListener("keydown", event => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        open();
      }
    });
    menu.addEventListener("keydown", event => {
      if (event.key === "Escape" || event.key === "Tab") {
        if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); }
        close(true);
        return;
      }
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const rows = [...menu.children];
      const index = rows.indexOf(document.activeElement);
      const next = event.key === "Home" ? 0 : event.key === "End" ? rows.length - 1
        : (index + (event.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length;
      rows[next]?.focus();
    });
    sync();
    return { sync };
  }

  globalThis.MemoryListbox = { attach };
})();
