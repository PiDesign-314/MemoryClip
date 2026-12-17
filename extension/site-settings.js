/* Ignore-list management. Every change is persisted immediately and reaches open
   tabs through storage.onChanged, so no reload is required. */
(() => {
  const Sites = globalThis.MemorySites;
  if (!Sites) return;
  const presetNode = document.getElementById("preset-sites");
  const customNode = document.getElementById("custom-sites");
  const customTitle = document.getElementById("custom-title");
  const customGroup = document.getElementById("custom-group");
  const input = document.getElementById("site-input");
  const addButton = document.getElementById("add-site");
  const errorNode = document.getElementById("site-error");
  const statusNode = document.getElementById("sites-status");
  let favorite = null;
  let queue = Promise.resolve();

  const showError = value => { errorNode.textContent = value; errorNode.hidden = !value; };
  const showStatus = value => { statusNode.textContent = value; };

  function persist(list) {
    queue = queue.then(() => updateFavoriteSettings({ ignoredSites: list }))
      .catch(error => showStatus("保存失败：" + error.message + "，请重试。"));
  }

  function update(mutate) {
    if (!favorite) return;
    favorite = { ...favorite, ignoredSites: Sites.normalizeList(mutate(favorite.ignoredSites.slice())) };
    render();
    showStatus("已保存，立即生效；已打开的网页无需刷新。");
    persist(favorite.ignoredSites);
  }

  function presetRow(preset) {
    const item = document.createElement("li");
    item.className = "site-preset";
    const icon = document.createElement("img");
    icon.className = "site-preset-icon";
    const resolveAsset = (globalThis.chrome || globalThis.browser)?.runtime?.getURL;
    icon.src = resolveAsset ? resolveAsset("icons/sites/" + preset.id + ".png") : "icons/sites/" + preset.id + ".png";
    icon.alt = "";
    icon.width = 22;
    icon.height = 22;
    icon.setAttribute("aria-hidden", "true");
    const copy = document.createElement("div");
    copy.className = "site-preset-copy";
    const name = document.createElement("strong");
    name.textContent = preset.name;
    const meta = document.createElement("small");
    meta.textContent = preset.hosts[0] + " · " + (preset.adapted ? preset.note : "通用识别，未写专用规则");
    copy.append(name, meta);
    const label = document.createElement("label");
    label.className = "site-switch";
    const toggle = document.createElement("input");
    toggle.type = "checkbox";
    toggle.checked = Sites.presetEnabled(favorite.ignoredSites, preset.id);
    toggle.setAttribute("aria-label", "自动收藏" + preset.name);
    toggle.addEventListener("change", () => {
      showError("");
      update(list => Sites.setPresetEnabled(list, preset.id, toggle.checked));
      showStatus(toggle.checked ? "已开启" + preset.name + "自动收藏，立即生效。" : "已关闭" + preset.name + "自动收藏，立即生效。");
    });
    label.append(toggle);
    item.append(icon, copy, label);
    return item;
  }

  function customRow(rule) {
    const item = document.createElement("li");
    item.className = "site-chip";
    const value = document.createElement("span");
    value.textContent = rule;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", "恢复 " + rule + " 的自动收藏");
    remove.addEventListener("click", () => {
      showError("");
      update(list => list.filter(entry => entry !== rule));
      showStatus("已恢复 " + rule + " 的自动收藏。");
    });
    item.append(value, remove);
    return item;
  }

  function render() {
    presetNode.textContent = "";
    for (const preset of Sites.PRESETS) presetNode.append(presetRow(preset));
    const custom = Sites.customRules(favorite.ignoredSites);
    customNode.textContent = "";
    customNode.hidden = custom.length === 0;
    customTitle.hidden = custom.length === 0;
    if (customGroup) customGroup.hidden = custom.length === 0;
    for (const rule of custom) customNode.append(customRow(rule));
  }

  function add() {
    if (!favorite) return;
    const result = Sites.addIgnored(favorite.ignoredSites, input.value);
    if (!result.ok) {
      showError(result.error);
      input.focus();
      return;
    }
    showError("");
    input.value = "";
    update(() => result.list);
    showStatus("已关闭 " + result.host + " 的自动收藏，立即生效。");
  }

  addButton.addEventListener("click", add);
  input.addEventListener("keydown", event => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    add();
  });
  input.addEventListener("input", () => showError(""));

  readFavoriteSettings().then(value => {
    favorite = value;
    render();
  }).catch(() => showError("网站设置读取失败，请刷新后重试。"));

  const api = globalThis.chrome || globalThis.browser;
  api?.storage?.onChanged?.addListener((changes, area) => {
    if (area !== "local" || !changes.favoriteSettings || !favorite) return;
    const value = changes.favoriteSettings.newValue || {};
    favorite = { syncUncollect: value.syncUncollect === true, ignoredSites: Sites.normalizeList(value.ignoredSites) };
    render();
  });
})();

