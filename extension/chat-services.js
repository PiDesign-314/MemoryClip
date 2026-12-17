(() => {
  const bridgeEndpoint = "http://127.0.0.1:18731/v1/chat/completions";
  const presets = {
    codex: { endpoint: bridgeEndpoint, model: "codex", apiKey: "" },
    "deepseek-harness": { endpoint: bridgeEndpoint, model: "deepseek-harness", apiKey: "" },
    custom: { endpoint: "", model: "" }
  };
  const get = id => document.getElementById(id);
  const selector = get("chat-service");
  const serviceMenu = MemoryListbox.attach(selector, get("chat-service-trigger"));
  const dialog = get("chat-service-dialog");
  const form = get("chat-service-form");
  const kind = get("chat-config-service");
  const endpointField = get("chat-config-endpoint");
  const modelField = get("chat-config-model");
  const keyField = get("chat-config-key");
  const message = get("chat-service-status");
  let profiles = {};
  let active = "default";
  let pendingChoice = false;
  let probeToken = 0;
  const supported = id => Object.hasOwn(presets, id);
  const isLocalPreset = id => id === "codex" || id === "deepseek-harness";

  function load() {
    return extensionCall(api.storage.local.get.bind(api.storage.local), ["chatServices", "chatServiceId", "aiSettings"]);
  }

  function write(data) {
    return extensionCall(api.storage.local.set.bind(api.storage.local), data);
  }

  function refresh(data) {
    profiles = data.chatServices || {};
    const id = data.chatServiceId;
    active = supported(id) && (profiles[id] || isLocalPreset(id)) ? id : "default";
    for (const option of selector.options) {
      if (option.value === "default") option.textContent = data.aiSettings?.model?.trim() || "未配置模型";
      else if (supported(option.value)) option.textContent =
        profiles[option.value]?.model?.trim() || presets[option.value].model || "配置自定义模型…";
    }
    selector.value = active;
    serviceMenu.sync();
  }

  function status(text) {
    message.hidden = !text;
    message.textContent = text;
  }

  async function probeLocalAssistant(id) {
    if (!isLocalPreset(id)) return;
    let endpoint;
    try { endpoint = new URL(endpointField.value.trim()); } catch { return; }
    if (endpoint.origin !== new URL(bridgeEndpoint).origin) return;
    const current = ++probeToken;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1800);
    status("正在检测本机服务状态…");
    try {
      const headers = {};
      const key = keyField.value.trim();
      if (key) headers.Authorization = "Bearer " + key;
      const response = await fetch(endpoint.origin + "/health", { headers, credentials: "omit", signal: controller.signal });
      if (current !== probeToken) return;
      if (response.status === 401) {
        status("本机服务已启动，但开启了连接令牌校验，请填写启动令牌。");
        return;
      }
      if (!response.ok) {
        status("本机服务返回 HTTP " + response.status + "。");
        return;
      }
      const health = await response.json().catch(() => null);
      const info = health?.assistants?.[id];
      const name = id === "codex" ? "Codex" : "DSH";
      if (info?.ready) {
        status("本机 " + name + " 已就绪，无需填写密钥即可直接对话。");
      } else if (info?.installed) {
        status("本机服务已启动，已检测到 " + name + "，请先在本机完成登录或配置后使用。");
      } else {
        status("本机服务已启动，但未检测到 " + name + "，请先在本机安装并登录 " + name + "。");
      }
    } catch {
      if (current !== probeToken) return;
      status("未连接到本机服务（127.0.0.1:18731）。请先运行 tools/chat_bridge.py（或双击 tools/start_chat_bridge.bat）。");
    } finally {
      clearTimeout(timer);
    }
  }

  function populate() {
    probeToken++;
    const saved = profiles[kind.value];
    const preset = presets[kind.value];
    const profile = saved ? { ...preset, ...saved } : preset;
    endpointField.value = profile.endpoint;
    modelField.value = profile.model;
    keyField.value = profile.apiKey || "";
    get("chat-service-hint").textContent = kind.value === "custom"
      ? "填写兼容 Chat Completions 的云端或本机接口。本机地址可留空密钥。"
      : "无需填写 API Key 或连接令牌。只要本机已运行本地桥接服务且已登录 Codex / DSH，即可直接调用；也可改为已有的兼容网关。";
    status("");
    if (dialog.open && isLocalPreset(kind.value)) probeLocalAssistant(kind.value);
  }

  function edit(id) {
    kind.value = supported(id) ? id : "codex";
    if (!dialog.open) dialog.showModal();
    populate();
  }

  selector.addEventListener("change", async () => {
    const next = selector.value;
    selector.value = active;
    if (next === "manage") { edit(active); return; }
    if (next === "custom" && !profiles[next]) { edit(next); return; }
    selector.disabled = true;
    serviceMenu.sync();
    try {
      await write({ chatServiceId: next });
      active = next;
      selector.value = next;
    } catch {
      showStatus("AI 服务切换失败，请重试。", true);
    } finally {
      selector.disabled = false;
      serviceMenu.sync();
    }
  });

  kind.addEventListener("change", populate);
  get("chat-service-cancel").addEventListener("click", () => dialog.close());
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (pendingChoice) return;
    const id = kind.value;
    const model = modelField.value.trim();
    const apiKey = keyField.value.trim();
    let endpoint;
    try {
      endpoint = aiEndpoint(endpointField.value.trim());
      if (!model) throw new Error("请填写模型名称。");
      if (!apiKey && endpoint.protocol !== "http:") {
        throw new Error("请填写 API Key。");
      }
      const previous = profiles[id];
      if (previous?.apiKey && apiKey === previous.apiKey && new URL(previous.endpoint).origin !== endpoint.origin) {
        keyField.value = "";
        throw new Error("服务地址已变化，请重新填写对应密钥。");
      }
    } catch (error) {
      status(error instanceof TypeError ? "请输入有效的服务地址。" : error.message);
      return;
    }
    pendingChoice = true;
    const save = form.querySelector('[type="submit"]');
    save.disabled = true;
    try {
      const latest = await load();
      const data = { chatServices: { ...latest.chatServices, [id]: { endpoint: endpoint.toString(), model, apiKey } }, chatServiceId: id };
      await write(data);
      refresh({ ...latest, ...data });
      dialog.close();
    } catch {
      status("保存服务失败，请重试。");
    } finally {
      pendingChoice = false;
      save.disabled = false;
    }
  });

  selector.disabled = true;
  serviceMenu.sync();
  load().then(refresh).catch(() => showStatus("对话服务读取失败。", true))
    .finally(() => { selector.disabled = false; serviceMenu.sync(); });
  api.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && (changes.chatServices || changes.chatServiceId || changes.aiSettings)) load().then(refresh).catch(() => {});
  });

  globalThis.MemoryChatServices = {
    selected: () => active,
    resolve: (id, data) => {
      if (id === "default") return data.aiSettings;
      const saved = data.chatServices?.[id];
      if (saved?.endpoint && saved?.model) return saved;
      return isLocalPreset(id) ? { ...presets[id], ...(saved || {}) } : saved;
    }
  };
})();
