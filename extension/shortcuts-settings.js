(() => {
  const list = document.getElementById("shortcut-list");
  const shortcuts = globalThis.MemoryShortcuts;
  let bindings = shortcuts.read();
  let recording = null;
  let saving = false;
  const rows = new Map();

  function render() {
    for (const [id, { action, record, reset }] of rows) {
      const active = recording === id;
      record.textContent = active ? "按下组合键" : bindings[id] + " · 修改";
      record.setAttribute("aria-label", action.label + " " + record.textContent);
      record.setAttribute("aria-pressed", String(active));
      record.disabled = saving;
      reset.hidden = bindings[id] === action.defaultKey;
      reset.disabled = saving;
    }
  }

  async function save(action, key) {
    recording = null;
    saving = true;
    const { status, record } = rows.get(action.id);
    status.textContent = "";
    render();
    try {
      const result = await send({ type: "SET_MEMORY_SHORTCUT", action: action.id, key });
      if (!result?.ok) throw new Error(result?.error || "快捷键保存失败。");
      bindings = shortcuts.read(result.bindings);
      status.textContent = "已保存";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      saving = false;
      render();
      record.focus();
    }
  }

  for (const action of shortcuts.actions) {
    const item = document.createElement("div");
    item.className = "shortcut-row";
    const label = document.createElement("span");
    label.className = "row-label";
    label.textContent = action.label;
    const controls = document.createElement("div");
    controls.className = "shortcut-key";
    const record = document.createElement("button");
    record.type = "button";
    record.className = "button secondary shortcut-record";
    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "text-button shortcut-reset";
    reset.textContent = "恢复默认";
    reset.setAttribute("aria-label", "恢复「" + action.label + "」的默认快捷键");
    const status = document.createElement("div");
    status.className = "shortcut-status";
    status.setAttribute("role", "status");
    rows.set(action.id, { action, record, reset, status });
    record.addEventListener("click", () => {
      recording = recording === action.id ? null : action.id;
      status.textContent = recording ? "Esc 取消" : "";
      render();
    });
    record.addEventListener("blur", () => {
      if (recording !== action.id) return;
      recording = null;
      status.textContent = "";
      render();
    });
    record.addEventListener("keydown", event => {
      if (recording !== action.id || event.key === "Tab") return;
      event.preventDefault();
      if (event.repeat || event.isComposing) return;
      if (event.key === "Escape") {
        recording = null;
        status.textContent = "";
        render();
        return;
      }
      if (["Control", "Alt", "Shift", "Meta"].includes(event.key)) return;
      const key = shortcuts.fromEvent(event);
      if (key) void save(action, key);
      else status.textContent = "请按 Ctrl、Alt 或 Meta，搭配字母或数字。";
    });
    reset.addEventListener("click", () => { void save(action, null); });
    controls.append(record, reset, status);
    item.append(label, controls);
    list.append(item);
  }
  render();
  extensionCall(api.storage.local.get.bind(api.storage.local), ["memoryShortcuts"]).then(data => {
    bindings = shortcuts.read(data?.memoryShortcuts);
    render();
  }).catch(error => {
    for (const { status } of rows.values()) status.textContent = "读取快捷键失败：" + error.message;
  });
  api.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes.memoryShortcuts) return;
    bindings = shortcuts.read(changes.memoryShortcuts.newValue);
    render();
  });
})();
