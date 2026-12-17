const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function loadChatServices(initialStorage = {}) {
  const storage = { ...initialStorage };
  const listeners = new Map();
  let dialogOpen = false;
  let dialogShowCalls = 0;

  function makeElement(id) {
    const elListeners = new Map();
    return {
      id,
      value: "",
      textContent: "",
      hidden: false,
      disabled: false,
      get open() { return dialogOpen; },
      showModal() { dialogOpen = true; dialogShowCalls++; },
      close() { dialogOpen = false; },
      querySelector() { return makeElement(id + "-submit"); },
      addEventListener(type, fn) {
        if (!elListeners.has(type)) elListeners.set(type, []);
        elListeners.get(type).push(fn);
      },
      async trigger(type, event = {}) {
        for (const fn of elListeners.get(type) || []) {
          await fn({ preventDefault() {}, ...event });
        }
      }
    };
  }

  const elements = new Map([
    "chat-service",
    "chat-service-trigger",
    "chat-service-dialog",
    "chat-service-form",
    "chat-config-service",
    "chat-config-endpoint",
    "chat-config-model",
    "chat-config-key",
    "chat-service-status",
    "chat-service-hint",
    "chat-service-cancel"
  ].map(id => [id, makeElement(id)]));
  elements.get("chat-service").options = ["default", "codex", "deepseek-harness", "custom", "manage"]
    .map(value => ({ value, textContent: "" }));

  const chrome = {
    storage: {
      local: {
        get(keys, cb) {
          const out = {};
          for (const key of keys) if (key in storage) out[key] = storage[key];
          cb(out);
        },
        set(patch, cb) {
          Object.assign(storage, patch);
          cb();
        }
      },
      onChanged: {
        addListener(fn) { listeners.set("storage", fn); }
      }
    }
  };

  const statusMessages = [];
  const sandbox = vm.createContext({
    URL,
    AbortController,
    setTimeout,
    clearTimeout,
    fetch: async () => ({ ok: false, status: 503 }),
    chrome,
    MemoryListbox: { attach: () => ({ sync() {} }) },
    showStatus: (msg, err) => statusMessages.push({ msg, err }),
    document: { getElementById: id => elements.get(id) }
  });

  for (const file of ["shared.js", "ai.js", "chat-services.js"]) {
    vm.runInContext(readFileSync(path.join(__dirname, "../extension", file), "utf8"), sandbox);
  }

  return {
    sandbox,
    storage,
    elements,
    statusMessages,
    getDialogShowCalls: () => dialogShowCalls
  };
}

test("选择 Codex 本机或 DSH 本机时直接切换并免密钥解析默认配置", async () => {
  const env = loadChatServices();
  await new Promise(resolve => setTimeout(resolve, 10));
  const selector = env.elements.get("chat-service");

  selector.value = "codex";
  await selector.trigger("change");
  assert.equal(env.getDialogShowCalls(), 0);
  assert.equal(env.sandbox.MemoryChatServices.selected(), "codex");
  const codexSettings = env.sandbox.MemoryChatServices.resolve("codex", env.storage);
  assert.equal(codexSettings.endpoint, "http://127.0.0.1:18731/v1/chat/completions");
  assert.equal(codexSettings.model, "codex");
  assert.equal(codexSettings.apiKey, "");

  selector.value = "deepseek-harness";
  await selector.trigger("change");
  assert.equal(env.getDialogShowCalls(), 0);
  assert.equal(env.sandbox.MemoryChatServices.selected(), "deepseek-harness");
  const dshSettings = env.sandbox.MemoryChatServices.resolve("deepseek-harness", env.storage);
  assert.equal(dshSettings.endpoint, "http://127.0.0.1:18731/v1/chat/completions");
  assert.equal(dshSettings.model, "deepseek-harness");
  assert.equal(dshSettings.apiKey, "");
});

test("模型选择器显示默认、预设及自定义模型的实际名称", async () => {
  const env = loadChatServices({
    aiSettings: { model: "default-model" },
    chatServices: { custom: { model: "custom-model" }, codex: { model: "local-model" } }
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(env.elements.get("chat-service").options.slice(0, 4).map(option => option.textContent),
    ["default-model", "local-model", "deepseek-harness", "custom-model"]);
});

test("管理对话服务允许本机 18731 和自定义本机服务留空密钥保存", async () => {
  const env = loadChatServices();
  await new Promise(resolve => setTimeout(resolve, 10));
  const selector = env.elements.get("chat-service");
  const form = env.elements.get("chat-service-form");

  selector.value = "manage";
  await selector.trigger("change");
  assert.equal(env.getDialogShowCalls(), 1);
  assert.equal(env.elements.get("chat-config-key").value, "");

  await form.trigger("submit");
  assert.equal(env.elements.get("chat-service-dialog").open, false);
  assert.equal(env.storage.chatServices.codex.apiKey, "");
  assert.equal(env.storage.chatServices.codex.endpoint, "http://127.0.0.1:18731/v1/chat/completions");
});
