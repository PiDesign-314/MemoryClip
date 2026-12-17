(() => {
  const prefs = MemoryPhonePreferences;
  const list = document.getElementById("phone-action-order");
  const status = document.getElementById("phone-settings-status");
  let value = prefs.normalize();
  let busy = false;
  let drag;

  function render() {
    list.replaceChildren(...value.order.map(id => {
      const row = document.createElement("li");
      row.className = "setting-row";
      row.dataset.action = id;
      const label = document.createElement("span");
      label.className = "row-label";
      label.textContent = prefs.actions[id];

      const handle = document.createElement("button");
      handle.className = "phone-order-handle";
      handle.type = "button";
      handle.disabled = busy;
      handle.setAttribute("aria-label", "拖动调整「" + prefs.actions[id] + "」的顺序");
      handle.setAttribute("aria-keyshortcuts", "ArrowUp ArrowDown");
      const grip = document.createElement("span");
      grip.setAttribute("aria-hidden", "true");
      handle.append(grip);
      row.append(label, handle);
      return row;
    }));
  }

  async function persist(order, id, focus) {
    if (busy || order.every((item, index) => item === value.order[index])) return;
    busy = true;
    list.setAttribute("aria-busy", "true");
    status.textContent = "";
    try {
      const next = { order };
      await extensionCall(api.storage.local.set.bind(api.storage.local), { [prefs.key]: next });
      value = next;
      status.textContent = prefs.actions[id] + "已移到第 " + (order.indexOf(id) + 1) + " 位。";
    } catch (error) {
      status.textContent = "顺序未保存：" + error.message;
    } finally {
      busy = false;
      list.removeAttribute("aria-busy");
      render();
      if (focus) list.children[value.order.indexOf(id)]?.querySelector("button")?.focus({ preventScroll: true });
    }
  }

  list.addEventListener("pointerdown", event => {
    const handle = event.target.closest(".phone-order-handle");
    if (!handle || !event.isPrimary || event.button !== 0 || busy || drag) return;
    const row = handle.closest("li");
    drag = { id: event.pointerId, row, startY: event.clientY, offset: event.clientY - row.getBoundingClientRect().top };
    list.setPointerCapture(event.pointerId);
  });

  list.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    const { row, startY, offset } = drag;
    if (!drag.moved && Math.abs(event.clientY - startY) < 5) return;
    drag.moved = true;
    row.classList.add("phone-order-dragging");
    const height = row.offsetHeight;
    const center = event.clientY - offset + height / 2;
    const siblings = Array.from(list.children).filter(item => item !== row);
    const listTop = list.getBoundingClientRect().top;
    const index = Math.max(0, Math.min(siblings.length, Math.floor((center - listTop) / height)));
    const next = siblings[index] || null;
    if (row.nextElementSibling !== next) list.insertBefore(row, next);
    row.style.translate = "0 " + (event.clientY - offset - (listTop + row.offsetTop)) + "px";
  });

  function finishDrag(event, apply) {
    if (drag?.id !== event.pointerId) return;
    const { row, moved } = drag;
    drag = undefined;
    row.classList.remove("phone-order-dragging");
    row.style.removeProperty("translate");
    if (!moved) return;
    if (apply) persist(Array.from(list.children, item => item.dataset.action), row.dataset.action, false);
    else render();
  }

  list.addEventListener("pointerup", event => finishDrag(event, true));
  list.addEventListener("pointercancel", event => finishDrag(event, false));
  list.addEventListener("lostpointercapture", event => finishDrag(event, false));
  list.addEventListener("keydown", event => {
    const handle = event.target.closest(".phone-order-handle");
    const indexOffset = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!handle || !indexOffset || busy || drag) return;
    event.preventDefault();
    const order = [...value.order];
    const id = handle.closest("li").dataset.action;
    const index = order.indexOf(id);
    const next = index + indexOffset;
    if (next < 0 || next >= order.length) return;
    [order[index], order[next]] = [order[next], order[index]];
    persist(order, id, true);
  });

  extensionCall(api.storage.local.get.bind(api.storage.local), [prefs.key]).then(data => {
    value = prefs.normalize(data[prefs.key]);
    render();
  }).catch(error => { status.textContent = "无法读取手机设置：" + error.message; });
  api.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || busy || drag || !changes[prefs.key]) return;
    value = prefs.normalize(changes[prefs.key].newValue);
    render();
  });
})();
