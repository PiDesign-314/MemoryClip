const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const sandbox = vm.createContext({ URL, fetch });
for (const file of ["shared.js", "ai.js", "memory-chat.js"]) {
  vm.runInContext(readFileSync(path.join(__dirname, "../extension", file), "utf8"), sandbox);
}
const { prepare, ask } = sandbox.MemoryChat;

const data = {
  collections: [{ id: "design", name: "设计" }],
  memories: [
    { id: "a", title: "页面动效", content: "展".repeat(2000) + "回形针交互与弹性过渡", collectionIds: ["design"], createdAt: "2026-10-01" },
    { id: "b", title: "照片参考", type: "region", summary: "拍摄参考", image: "data:image/png;base64,fixture", createdAt: "2026-10-02" },
    { id: "c", title: "菜谱", note: "这个配方要试一下", createdAt: "2026-10-03" }
  ]
};

test("相关摘录保留深处的命中内容，固定的来源优先", () => {
  const result = prepare(data, "回形针动效", "", ["b"]);
  assert.equal(result.sources.map(source => source.id).join(","), "b,a");
  assert.match(result.sources[1].content, /回形针交互/);
  assert.ok(result.sources[1].content.length < 1200);
});

test("全库报告使用实际总数和合集计数，并限制引文数量", () => {
  const memories = [...data.memories, ...Array.from({ length: 22 }, (_, i) => ({
    id: "page-" + i, title: "排版参考", collectionIds: ["design", "design"]
  }))];
  const result = prepare({ ...data, memories }, "请根据我的记忆夹生成一份内容报告");
  assert.equal(result.stats.总条数, 25);
  assert.equal(result.stats.合集[0].count, 23);
  assert.equal(result.stats.类型.截图, 1);
  assert.equal(result.stats.未分类, 2);
  assert.equal(result.sources.length, 12);
  assert.equal(result.sources.some(source => source.type === "截图"), true);
});

test("请求使用已配置模型和取消信号，参考资料不携带本地 ID 或图片", async () => {
  const controller = new AbortController();
  const settings = { endpoint: "http://localhost:11434/v1/chat/completions", model: "fixture-vision" };
  const context = prepare(data, "内容总览");
  const text = await ask({
    settings, question: "内容总览", context, history: [], signal: controller.signal,
    fetcher: async (url, options) => {
      assert.equal(url, settings.endpoint);
      assert.equal(options.signal, controller.signal);
      assert.equal(options.redirect, "manual");
      const body = JSON.parse(options.body);
      const payload = JSON.parse(body.messages.at(-1).content);
      assert.equal(body.model, settings.model);
      assert.equal(payload.本轮参考[0].number, 1);
      assert.equal(payload.本轮参考.some(source => "id" in source || "image" in source), false);
      assert.equal(payload.记忆库统计.总条数, 3);
      return { ok: true, json: async () => ({ choices: [{ message: { content: "这是总览。[[1]]" } }] }) };
    }
  });
  assert.equal(text, "这是总览。[[1]]");
});

test("缺少设置、接口错误和空回答会明确失败", async () => {
  const context = prepare(data, "概览");
  const details = { question: "概览", context, history: [] };
  await assert.rejects(ask({ ...details, settings: {} }), /服务地址和模型/);
  const settings = { endpoint: "https://example.com/v1/chat/completions", model: "fixture", apiKey: "example" };
  await assert.rejects(ask({
    ...details, settings, fetcher: async () => ({ ok: false, status: 401 })
  }), /HTTP 401/);
  await assert.rejects(ask({
    ...details,
    settings: { endpoint: "http://127.0.0.1:18731/v1/chat/completions", model: "codex", apiKey: "" },
    fetcher: async () => ({ ok: false, status: 503, json: async () => ({ error: { message: "未检测到本机 Codex CLI" } }) })
  }), /未检测到本机 Codex CLI/);
  await assert.rejects(ask({
    ...details, settings, fetcher: async () => ({ ok: true, json: async () => ({ choices: [] }) })
  }), /未返回可用的文字/);
});

test("本机 Codex 和 DSH 无需填写 API Key 即可发起请求", async () => {
  const context = prepare(data, "概览");
  for (const model of ["codex", "deepseek-harness"]) {
    const text = await ask({
      settings: { endpoint: "http://127.0.0.1:18731/v1/chat/completions", model, apiKey: "" },
      question: "概览",
      context,
      history: [],
      fetcher: async (url, options) => {
        assert.equal(url, "http://127.0.0.1:18731/v1/chat/completions");
        assert.equal("Authorization" in options.headers, false);
        assert.equal(JSON.parse(options.body).model, model);
        return { ok: true, json: async () => ({ choices: [{ message: { content: "本机回答 [[1]]" } }] }) };
      }
    });
    assert.equal(text, "本机回答 [[1]]");
  }
});

test("连接失败、重定向与非接口响应提供不同提示", async () => {
  const context = prepare(data, "概览");
  const settings = { endpoint: "https://example.com/v1/", model: "fixture", apiKey: "example" };
  const request = { settings, question: "概览", context, history: [] };
  await assert.rejects(ask({
    ...request, fetcher: async () => { throw new TypeError("Failed to fetch"); }
  }), /无法连接.*example\.com/);
  await assert.rejects(ask({
    ...request, fetcher: async () => ({ ok: false, type: "opaqueredirect", status: 0 })
  }), /重定向/);
  await assert.rejects(ask({
    ...request, fetcher: async () => ({ ok: true, json: async () => { throw new SyntaxError("HTML"); } })
  }), /未返回 JSON/);
});

test("当前合集限定检索和统计，拖入的跨合集记忆单独附上", () => {
  const result = prepare(data, "请生成内容总览", "", ["b"], ["c"], "design");
  assert.equal(result.scope, "设计");
  assert.equal(result.stats.总条数, 1);
  assert.equal(result.stats.类型.截图, 0);
  assert.equal(result.sources.map(source => source.id).join(","), "b,a");
  assert.equal(result.sources[0].范围外补充, true);
  assert.equal(result.sources[0].用户指定, true);
  const empty = prepare(data, "菜谱", "", [], ["c"], "empty");
  assert.equal(empty.sources.length, 0);
});

test("多选合集按并集检索，范围名称完整列出", () => {
  const multi = {
    collections: [{ id: "design", name: "设计" }, { id: "trip", name: "长沙旅游" }],
    memories: [
      { id: "a", title: "动效参考", collectionIds: ["design"], createdAt: "2026-10-01" },
      { id: "b", title: "行程清单", collectionIds: ["trip"], createdAt: "2026-10-02" },
      { id: "c", title: "两处都收", collectionIds: ["design", "trip"], createdAt: "2026-10-03" },
      { id: "d", title: "未分类菜谱", collectionIds: [], createdAt: "2026-10-04" }
    ]
  };
  const result = prepare(multi, "请生成内容总览", "", [], [], ["design", "trip"]);
  assert.equal(result.scope, "设计、长沙旅游");
  assert.equal(result.stats.总条数, 3);
  assert.equal(result.sources.map(source => source.id).sort().join(","), "a,b,c");
  const all = prepare(multi, "请生成内容总览", "", [], [], ["all"]);
  assert.equal(all.scope, "全部记忆");
  assert.equal(all.stats.总条数, 4);
});
