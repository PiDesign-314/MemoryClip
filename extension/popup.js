const currentPage = document.getElementById("current-page");
const statusEl = document.getElementById("status");
const savePageButton = document.getElementById("save-page");
const saveRegionButton = document.getElementById("save-region");
const refreshPageButton = document.getElementById("refresh-page");
const soundPlayer = globalThis.MemorySound?.createPlayer();
let pageReady = false;
let busy = false;
let refreshTargetId = null;

function renderButtons() {
  savePageButton.disabled = saveRegionButton.disabled = busy || !pageReady;
  refreshPageButton.disabled = busy;
}

function isConnectionError(error) {
  return /extension context invalidated|receiving end does not exist|could not establish connection|message port closed/i.test(error?.message || "");
}

function showRecovery(tab) {
  pageReady = false;
  refreshTargetId = tab.id;
  refreshPageButton.hidden = false;
  status("暂时无法连接网页。请刷新此页，再打开扩展保存。", true);
  renderButtons();
}

async function checkConnection(tab) {
  try {
    // Probe the actual action, not a version-specific handshake. Older content
    // scripts can still extract pages even if GET_PAGE_STATUS is unavailable.
    const extracted = await extensionCall(api.tabs.sendMessage.bind(api.tabs), tab.id, { type: "EXTRACT_PAGE" });
    if (!extracted?.ok || !extracted.page || !/^https?:/.test(extracted.page.url || "")) {
      showRecovery(tab);
      return false;
    }
    pageReady = true;
    refreshTargetId = null;
    refreshPageButton.hidden = true;
    renderButtons();
    return extracted;
  } catch {
    showRecovery(tab);
    return false;
  }
}

function handleError(error, tab) {
  if (tab && isConnectionError(error)) showRecovery(tab);
  else status(error.message, true);
}

async function getTab() {
  const tabs = await extensionCall(api.tabs.query.bind(api.tabs), { active: true, currentWindow: true });
  const tab = tabs[0];
  if (!tab?.id || !/^https?:/.test(tab.url || "")) throw new Error("请先打开一个普通网页。");
  return tab;
}

function status(text, error = false) {
  statusEl.textContent = text;
  statusEl.classList.toggle("error", error);
}

async function updateCurrentPage() {
  pageReady = false;
  refreshPageButton.hidden = true;
  renderButtons();
  try {
    const tab = await getTab();
    currentPage.textContent = tab.title || tab.url;
    currentPage.title = tab.title || tab.url;
    if (await checkConnection(tab)) status("");
  } catch (error) {
    currentPage.textContent = error.message;
    renderButtons();
  }
}

savePageButton.addEventListener("click", async () => {
  soundPlayer?.prime();
  let tab;
  busy = true;
  renderButtons();
  status("正在保存…");
  try {
    tab = await getTab();
    const result = await checkConnection(tab);
    if (!result) return;
    if (!result?.ok) throw new Error(result?.error || "网页内容读取失败，请刷新网页再试。");
    const saved = await send({ type: "SAVE_MEMORY", tabId: tab.id, memory: { ...result.page, type: "page", refreshPreview: true } });
    if (!saved?.ok) throw new Error(saved?.error || "保存失败");
    if (!saved.duplicate) void soundPlayer?.play();
    status(saved.duplicate ? saved.previewError || (saved.previewUpdated ? "预览已自动更新。原有内容和备注已保留。" : "此页已经在记忆夹中。") :
      saved.aiError ? "已本地保存；模型整理失败：" + saved.aiError :
        saved.aiPending ? "已保存，AI 正在整理。" : "已保存。可以在记忆夹中查看。");
  } catch (error) { handleError(error, tab); }
  finally { busy = false; renderButtons(); }
});

saveRegionButton.addEventListener("click", async () => {
  let tab;
  busy = true;
  renderButtons();
  try {
    tab = await getTab();
    if (!await checkConnection(tab)) return;
    const response = await extensionCall(api.tabs.sendMessage.bind(api.tabs), tab.id, { type: "SELECT_REGION" });
    if (!response?.ok) throw new Error("无法开始区域选择。");
    window.close();
  } catch (error) { handleError(error, tab); }
  finally { busy = false; renderButtons(); }
});

refreshPageButton.addEventListener("click", async () => {
  busy = true;
  renderButtons();
  try {
    const tab = await getTab();
    // A user may have switched tabs while the popup was open. Never reload a
    // different tab than the one for which the recovery action was offered.
    if (tab.id !== refreshTargetId) { await updateCurrentPage(); return; }
    await extensionCall(api.tabs.reload.bind(api.tabs), tab.id);
    status("已刷新网页，请重新打开扩展后保存。");
    window.close();
  } catch {
    status("未能刷新网页，请关闭弹窗后手动刷新，再打开扩展。", true);
  } finally { busy = false; renderButtons(); }
});

document.getElementById("open-library").addEventListener("click", async () => {
  try {
    await extensionCall(api.tabs.create.bind(api.tabs), { url: api.runtime.getURL("library.html") });
    window.close();
  } catch (error) { status("无法打开记忆夹：" + error.message, true); }
});

updateCurrentPage();
