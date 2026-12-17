/* Appearance is intentionally fixed to folders. Reading through shared.js
   normalizes any legacy "list" value to folder; no separate control remains. */
(() => {
  const form = document.getElementById("appearance-form");
  if (!form) return;
  const status = document.getElementById("appearance-status");
  readLibrarySettings().then(() => {
    form.dataset.ready = "true";
    if (status) status.textContent = "";
  }).catch(() => {
    if (status) {
      status.textContent = "设置读取失败，请刷新后重试。";
      status.classList.add("error");
    }
  });
})();
