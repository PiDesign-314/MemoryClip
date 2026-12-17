(() => {
  const presets = {
    custom: { endpoint: "", model: "", apiKey: "" }
  };
  const get = id => document.getElementById(id);
  const selector = get("chat-service");
  const serviceMenu = MemoryListbox.attach(selector, get("chat-service-trigger"), "end");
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
  const supported = id => Object.hasOwn(presets, id);

  function load() {
    return extensionCall(api.storage.local.get.bind(api.storage.local), ["chatServices", "chatServiceId"]);
  }

  function write(data) {
    return extensionCall(api.storage.local.set.bind(api.storage.local), data);
  }

  function refresh(data) {
    profiles = data.chatServices || {};
    const id = data.chatServiceId;
    active = supported(id) && profiles[id] ? id : "default";
    selector.value = active;
    serviceMenu.sync();
  }

  function status(text) {
    message.hidden = !text;
    message.textContent = text;
  }

  function populate() {
    const profile = profiles[kind.value] || presets[kind.value];
    endpointField.value = profile.endpoint;
    modelField.value = profile.model;
    keyField.value = profile.apiKey || "";
    get("chat-service-hint").textContent = "填写兼容 Chat Completions 的 HTTPS 接口；手机上如使用局域网或自建网关，建议通过 HTTPS 接入。";
    status("");
  }

  function edit(id) {
    kind.value = supported(id) ? id : "custom";
    populate();
    if (!dialog.open) dialog.showModal();
  }

  selector.addEventListener("change", async () => {
    const next = selector.value;
    selector.value = active;
    if (next === "manage") { edit(active); return; }
    if (supported(next) && !profiles[next]) { edit(next); return; }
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
      refresh(data);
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
    if (area === "local" && (changes.chatServices || changes.chatServiceId)) load().then(refresh).catch(() => {});
  });

  globalThis.MemoryChatServices = {
    selected: () => active,
    resolve: (id, data) => id === "default" ? data.aiSettings : data.chatServices?.[id]
  };
})();
