/* Appearance: choose how the library presents collections. Saved immediately,
   so the library tab picks the change up through storage.onChanged. */
(() => {
  const form = document.getElementById("appearance-form");
  if (!form) return;
  const radios = [...form.querySelectorAll('input[name="collection-view"]')];
  const hint = document.getElementById("collection-view-hint");
  const status = document.getElementById("appearance-status");
  const hints = {
    list: "缩略图：在合集卡片上显示内容预览。",
    folder: "文件夹：轻按合集可看到前盖翻开和预览展开。"
  };
  let ready = false;

  const current = () => radios.find(radio => radio.checked)?.value || "folder";
  function paint(value, message = "") {
    hint.textContent = hints[value] || hints.list;
    status.textContent = message;
    status.classList.remove("error");
  }

  readLibrarySettings().then(settings => {
    for (const radio of radios) radio.checked = radio.value === settings.collectionView;
    paint(settings.collectionView);
    ready = true;
    form.dataset.ready = "true";
  }).catch(() => {
    status.textContent = "设置读取失败，请刷新后重试。";
    status.classList.add("error");
  });

  form.addEventListener("change", async event => {
    if (!event.target.matches('input[name="collection-view"]') || !ready) return;
    const value = current();
    paint(value, "正在保存…");
    try {
      await updateLibrarySettings({ collectionView: value });
      paint(value, "已保存，返回记忆夹即可看到新的合集显示。");
    } catch (error) {
      paint(value, "保存失败：" + error.message + "，请重试。");
      status.classList.add("error");
    }
  });
})();
