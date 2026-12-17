const assert = require("node:assert/strict");
const { readFileSync, existsSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const PHONE_DIR = path.join(__dirname, "../extension-mi-phone");

test("小米手机版清单、资源与静态安全符合规范", () => {
  const manifest = JSON.parse(readFileSync(path.join(PHONE_DIR, "manifest.json"), "utf8"));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.version, "0.9.50");
  assert.equal(manifest.commands, undefined);
  assert.equal(manifest.action.default_popup, "popup.html");
  assert.deepEqual(manifest.permissions, ["storage", "tabs"]);
  assert.equal(manifest.content_scripts[0].run_at, "document_start");
  assert.deepEqual(manifest.content_scripts[0].matches, ["http://*/*", "https://*/*"]);
  assert.ok(manifest.content_scripts[0].js.indexOf("phone-preferences.js") < manifest.content_scripts[0].js.indexOf("page-float.js"));
  assert.ok(manifest.web_accessible_resources[0].resources.includes("icons/icon48.png"));
  for (const icon of [...Object.values(manifest.icons), ...Object.values(manifest.action.default_icon)]) {
    assert.equal(existsSync(path.join(PHONE_DIR, icon)), true, `missing icon: ${icon}`);
  }
  assert.equal(manifest.content_scripts[0].js.includes("memory-shortcuts.js"), false);

  for (const htmlFile of [manifest.action.default_popup, "library.html", "detail.html", "settings.html", "export.html", "share.html", "memory-dialogue.html"]) {
    const html = readFileSync(path.join(PHONE_DIR, htmlFile), "utf8");
    assert.equal(/<script(?![^>]*\bsrc=)[^>]*>|\bon[a-z]+\s*=|\beval\s*\(/i.test(html), false, `inline script in ${htmlFile}`);
    for (const match of html.matchAll(/(?:src|href)="([^"#?]+)"/g)) {
      const ref = match[1];
      if (/^(?:https?:|mailto:|javascript:)/.test(ref)) continue;
      assert.equal(existsSync(path.join(PHONE_DIR, ref)), true, `${htmlFile} missing asset ${ref}`);
    }
  }

  const libraryHtml = readFileSync(path.join(PHONE_DIR, "library.html"), "utf8");
  assert.doesNotMatch(libraryHtml, /导入截图|screenshot-import/);
  assert.doesNotMatch(readFileSync(path.join(PHONE_DIR, "settings.html"), "utf8"), /导入截图|enable-screenshot-import/);
  const modelButton = libraryHtml.match(/<button[^>]+id="chat-service-trigger"[^>]*>([\s\S]*?)<\/button>/);
  assert.ok(modelButton?.[1].includes("<svg") && !modelButton[1].includes("设置中的服务"));
  assert.equal(libraryHtml.includes("18731"), false);
  assert.equal(libraryHtml.includes('value="codex"'), false);
  assert.equal(libraryHtml.includes('id="chat-dock"'), false);
  assert.equal(readFileSync(path.join(PHONE_DIR, "settings.html"), "utf8").includes("shortcuts-settings.js"), false);
  const detailHtml = readFileSync(path.join(PHONE_DIR, "detail.html"), "utf8");
  assert.ok(detailHtml.indexOf("preview-panel") < detailHtml.indexOf("memory-title"));
  assert.doesNotMatch(detailHtml, /原文摘录|saved-content/);
});

test("手机版内容脚本提供触屏取消按钮且不绑定桌面快捷键", () => {
  const source = readFileSync(path.join(PHONE_DIR, "content.js"), "utf8");
  assert.equal(source.includes("MemoryShortcuts"), false);
  assert.equal(source.includes("取消"), true);
  assert.equal(source.includes("pointercancel"), true);
});

test("固定弹窗只保存请求中的当前网页，并复用网页保存消息", async () => {
  const url = "https://example.com/article";
  const sent = [];
  let receive;
  let reply = { ok: true, memory: { id: "saved" } };
  const sandbox = vm.createContext({
    window: {},
    location: { href: url, protocol: "https:" },
    document: { addEventListener() {}, getElementById() { return null; } },
    clearTimeout() {},
    requestAnimationFrame(callback) { callback(); },
    chrome: {
      runtime: {
        getManifest: () => ({ version: "0.9.50" }),
        onMessage: { addListener(fn) { receive = fn; } },
        sendMessage(message, respond) {
          sent.push({ ...message });
          respond(reply);
        }
      }
    }
  });
  vm.runInContext(readFileSync(path.join(PHONE_DIR, "content.js"), "utf8"), sandbox);
  const request = message => new Promise(resolve => receive(message, {}, resolve));
  for (const type of ["REMEMBER_PAGE", "SELECT_REGION"]) {
    assert.equal((await request({ type, url: url + "/different" })).ok, false);
  }
  assert.equal(sent.length, 0);
  assert.equal((await request({ type: "REMEMBER_PAGE", url })).memory.id, "saved");
  assert.deepEqual(sent, [{ type: "SAVE_VISIBLE_PAGE", url }]);
  reply = { ok: false, error: "浏览器存储空间不足" };
  assert.equal((await request({ type: "REMEMBER_PAGE", url })).error, "浏览器存储空间不足");
});

test("手机问答读取分片 SSE，只输出回答文本并识别断流", async () => {
  const sandbox = vm.createContext({ URL, TextDecoder });
  vm.runInContext(readFileSync(path.join(PHONE_DIR, "ai.js"), "utf8"), sandbox);
  const reply = choice => "data: " + JSON.stringify({ choices: [choice] }) + "\r\n\r\n";
  const source = reply({ delta: { reasoning_content: "内部推理" } }) +
    reply({ delta: { content: "湖边" } }) + reply({ delta: { content: "骑行" }, finish_reason: "stop" }) +
    "data: [DONE]\r\n\r\n";
  const splitBytes = value => new ReadableStream({
    start(controller) {
      for (const byte of Buffer.from(value)) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    }
  });
  const updates = [];
  assert.equal(await sandbox.readAiStream(splitBytes(source), text => updates.push(text)), "湖边骑行");
  assert.deepEqual(updates, ["湖边", "湖边骑行"]);
  await assert.rejects(sandbox.readAiStream(splitBytes(reply({ delta: { content: "湖边" } })), () => {}),
    /回答连接已中断/);
});

test("手机问答在兼容接口拒绝流式参数时回退到完整回答", async () => {
  const sandbox = vm.createContext({ URL });
  vm.runInContext(readFileSync(path.join(PHONE_DIR, "ai.js"), "utf8"), sandbox);
  const calls = [];
  const fetcher = async (_url, request) => {
    const body = JSON.parse(request.body);
    calls.push(body);
    return body.stream
      ? { status: 400, ok: false, json: async () => ({ error: { message: "stream is unsupported" } }) }
      : { status: 200, ok: true, json: async () => ({ choices: [{ message: { content: "完整答复" } }] }) };
  };
  const answer = await sandbox.aiCompletion({ endpoint: "http://localhost/v1", model: "fixture" },
    [{ role: "user", content: "提问" }], new AbortController().signal, fetcher, false, () => {});
  assert.equal(answer, "完整答复");
  assert.deepEqual(calls.map(call => call.stream), [true, undefined]);
});

test("手机版记忆库复用已有标签，主动保存保留截图和来源", async () => {
  const storage = { memories: [], collections: [], aiSettings: { enabled: false } };
  let onMessage;
  let onInstalled;
  let captures = 0;
  let askPayload;
  let uuid = 0;
  const opened = [];
  const activated = [];
  const url = "https://example.com/article?section=main#news";
  const library = "chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/library.html";
  const foreground = { id: 7, windowId: 1, url, title: "示例文章" };
  let extractedPage = { title: "示例文章", description: "摘要", url: "https://example.com/article", content: "上下文" };
  const photo = "data:image/jpeg;base64,ZmFrZQ==";
  const sandbox = vm.createContext({
    URL,
    crypto: { randomUUID: () => "11111111-1111-4111-8111-" + String(++uuid).padStart(12, "0") },
    setTimeout,
    clearTimeout,
    console,
    AbortController,
    fetch: async (_url, request) => {
      askPayload = JSON.parse(request.body);
      return { ok: true, json: async () => ({ choices: [{ message: { content: "你保存了示例文章。[[1]]" } }] }) };
    },
    importScripts: (...files) => {
      for (const file of files) {
        vm.runInContext(readFileSync(path.join(PHONE_DIR, file), "utf8"), sandbox);
      }
    },
    chrome: {
      runtime: {
        getURL: p => "chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/" + p,
        onMessage: { addListener: fn => { onMessage = fn; } },
        onInstalled: { addListener: fn => { onInstalled = fn; } }
      },
      storage: {
        local: {
          get: (_keys, cb) => cb(structuredClone(storage)),
          set: (patch, cb) => { Object.assign(storage, patch); cb(); }
        }
      },
      tabs: {
        query: (query, cb) => cb(query.active ? [foreground] : opened.map((url, i) => ({ id: 8 + i, url }))),
        create: ({ url }, cb) => { opened.push(url); cb(); },
        update: (id, _data, cb) => { activated.push(id); cb(); },
        captureVisibleTab: (_w, _o, cb) => { captures++; cb(photo); },
        sendMessage: (_tabId, msg, cb) => {
          cb(msg.type === "EXTRACT_PAGE"
            ? { ok: true, page: extractedPage }
            : { ok: true, image: photo });
        }
      }
    }
  });

  vm.runInContext(readFileSync(path.join(PHONE_DIR, "background.js"), "utf8"), sandbox);
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const sender = { url, tab: foreground, frameId: 0 };
  const send = (message, from = sender) => new Promise(resolve => onMessage(message, from, resolve));
  assert.equal((await send({ type: "OPEN_MEMORY" })).ok, true);
  assert.deepEqual(opened, [library]);
  await send({ type: "OPEN_MEMORY" });
  assert.deepEqual(activated, [8]);
  assert.deepEqual(opened, [library]);

  assert.equal((await send({ type: "SAVE_VISIBLE_PAGE", url }, { ...sender, frameId: 1 })).ok, false);
  assert.equal((await send({ type: "SAVE_VISIBLE_PAGE", url: "https://example.com/elsewhere" })).ok, false);
  assert.equal(captures, 0);

  delete storage.collections;
  delete storage.memories;
  const question = { type: "ASK_PAGE_MEMORY", question: "示例文章", url };
  const empty = await send(question);
  assert.equal(empty.ok, false);
  assert.match(empty.error, /没有可参考的记忆/);
  assert.equal(askPayload, undefined);

  const collection = { id: "reading", name: "阅读" };
  storage.collections = [collection];
  storage.defaultCollectionId = collection.id;
  const page = await send({ type: "SAVE_VISIBLE_PAGE", url });
  assert.equal(page.ok, true);
  assert.equal(page.memory.type, "page");
  assert.equal(page.memory.url, url);
  assert.equal(page.memory.previewImage, photo);
  assert.equal(page.memory.previewOrigin, "page-capture");
  assert.equal(page.memory.content, "上下文");
  assert.deepEqual(Array.from(page.memory.collectionIds), [collection.id]);
  onInstalled({ reason: "update", previousVersion: "0.9.40" });
  await flush();
  assert.equal(storage.memories[0].id, page.memory.id);
  assert.equal(storage.memoryAssets[page.memory.id].previewImage, photo);
  assert.equal(storage.defaultCollectionId, collection.id);
  storage.defaultCollectionId = "";
  const repeated = await send({ type: "SAVE_VISIBLE_PAGE", url });
  assert.equal(repeated.duplicate, true);
  assert.deepEqual(Array.from(repeated.memory.collectionIds), [collection.id]);
  assert.equal(storage.memories.length, 1);
  assert.equal(captures, 2);

  const missingSetup = await send(question);
  assert.equal(missingSetup.ok, false);
  assert.match(missingSetup.error, /配置 AI 服务/);
  storage.aiSettings = { endpoint: "http://127.0.0.1/v1/chat/completions", model: "fixture" };
  delete storage.collections;
  const answer = await send(question);
  assert.equal(answer.ok, true);
  assert.match(answer.text, /示例文章/);
  assert.equal(answer.sources[0].id, page.memory.id);
  assert.match(JSON.stringify(askPayload), /上下文/);
  assert.equal(storage.collections, undefined);

  const response = onMessage({ type: "IMPORT_PHONE_SCREENSHOT", image: photo }, { url: library },
    () => assert.fail("已撤回的截图导入接口仍在响应"));
  assert.equal(response, false);
  assert.equal(storage.memories.length, 1);

  const rankUrl = "https://shopping.baidu.com/rank/singleproduct?tagId=example";
  const old = { id: "old-rank", url: rankUrl, type: "page", title: "搜索智能精选", content: "小米手机排行榜\n综合榜\n红米手机",
    summary: "各类小米手机可供选择", points: ["分类：综合榜和高端手机"], aiStatus: "ready", note: "预算3000元", collectionIds: ["phones"] };
  storage.memories.push(old);
  storage.aiSettings = { enabled: false };
  foreground.url = rankUrl;
  const rankSender = { ...sender, url: rankUrl };
  extractedPage = { title: "小米手机排行榜", url: rankUrl, content: "" };
  const loading = await send({ type: "SAVE_VISIBLE_PAGE", url: rankUrl }, rankSender);
  assert.equal(loading.contentUpdated, undefined);
  assert.equal(loading.memory.content, old.content);
  extractedPage.content = "1. 示例手机 Pro\n适合长时间导航\n6500mAh、6.7英寸\n¥2599 参考价";
  const repaired = await send({ type: "SAVE_VISIBLE_PAGE", url: rankUrl }, rankSender);
  assert.equal(repaired.contentUpdated, true);
  assert.equal(repaired.memory.id, old.id);
  assert.equal(repaired.memory.note, old.note);
  assert.deepEqual(repaired.memory.collectionIds, old.collectionIds);
  assert.equal(repaired.memory.content, extractedPage.content);
  assert.equal(repaired.memory.points.length, 0);
  assert.equal(repaired.memory.summary, "1. 示例手机 Pro：适合长时间导航");
  assert.equal(storage.memories.length, 2);
  const endpoint = "http://127.0.0.1/v1/chat/completions";
  storage.aiSettings = { endpoint, model: "fixture" };
  const detailQuestion = {
    type: "ASK_MEMORY_AI", requestId: "11111111-1111-4111-8111-000000000001", service: "default", endpoint,
    model: "fixture", question: "总结全部记忆", history: [],
    context: { sources: [{ title: "不应发送的其它内容" }] }, memoryId: old.id
  };
  const dialogueUrl = sandbox.chrome.runtime.getURL("memory-dialogue.html?id=" + page.memory.id);
  const scoped = await send(detailQuestion, { url: dialogueUrl });
  assert.equal(scoped.ok, true);
  const context = JSON.parse(askPayload.messages.at(-1).content);
  assert.equal(context.记忆范围, "当前这条记忆");
  assert.deepEqual(context.本轮参考.map(row => row.title), ["示例文章"]);
  assert.doesNotMatch(JSON.stringify(askPayload), /示例手机 Pro|不应发送/);
  assert.equal((await send(detailQuestion, { url: sandbox.chrome.runtime.getURL("memory-dialogue.html?id=missing") })).ok, false);
  assert.equal((await send(detailQuestion, rankSender)).ok, false);

  const librarySender = { url: library };
  const ids = [repaired.memory.id, page.memory.id];
  const createAndCollect = { type: "BATCH_MEMORIES", action: "collect", ids, collectionName: "待核对的资料" };
  assert.equal((await send(createAndCollect, rankSender)).ok, false);
  const collected = await send(createAndCollect, librarySender);
  assert.equal(collected.changed, 2);
  assert.equal(storage.collections.length, 1);
  assert.ok(storage.memories.every(memory => memory.collectionIds.includes(collected.collection.id)));
  assert.ok(storage.memories.find(memory => memory.id === old.id).collectionIds.includes("phones"));
  const repeatedCollect = await send({ ...createAndCollect, collectionName: undefined, collectionId: collected.collection.id }, librarySender);
  assert.equal(repeatedCollect.changed, 0);
  const emptyTarget = await send({ ...createAndCollect, ids: ["missing"], collectionName: "空合集" }, librarySender);
  assert.equal(emptyTarget.ok, false);
  assert.equal(storage.collections.length, 1);
  assert.equal((await send({ type: "BATCH_MEMORIES", action: "delete", ids }, librarySender)).changed, 2);
  assert.equal(storage.memories.length, 0);
});

test("手机版来源名称与域名独立，已保存的网站名和常见站点均可显示", () => {
  const sandbox = vm.createContext({ URL });
  vm.runInContext(readFileSync(path.join(PHONE_DIR, "detail-model.js"), "utf8"), sandbox);
  const model = sandbox.MemoryDetail;
  assert.equal(model.sourceIdentity("https://aistudio.xiaomimimo.com/apps").displayName, "Xiaomi MiMo Studio");
  assert.equal(model.sourceIdentity("https://page.example.net/intro", "", "产品文档").displayName, "产品文档");
  assert.equal(model.sourceIdentity("https://page.example.net/intro", "", "www.example.net").displayName, "example");
  assert.equal(model.sourceIdentity("https://page.example.net/intro").key, "host:page.example.net");
});

test("手机设置按保存的顺序排列浮窗按钮，过滤非法、遗漏与重复值", () => {
  const sandbox = vm.createContext({});
  vm.runInContext(readFileSync(path.join(PHONE_DIR, "phone-preferences.js"), "utf8"), sandbox);
  const prefs = sandbox.MemoryPhonePreferences;
  assert.deepEqual(Array.from(prefs.normalize().order), ["save", "ask", "library", "region"]);
  const configured = prefs.normalize({ order: ["library", "capture", "library", "ask"], screenshotImport: false });
  assert.deepEqual(Array.from(configured.order), ["library", "ask", "save", "region"]);
  assert.deepEqual(Object.keys(configured), ["order"]);
});

test("手机内容脚本不接管系统截图或三指手势", () => {
  const content = readFileSync(path.join(PHONE_DIR, "content.js"), "utf8");
  assert.doesNotMatch(content, /bindThreeFingerCapture|QUICK_CAPTURE|addEventListener\("touch(?:start|end|move)"/);
});

test("旧记忆可从新闻正文补图，排除标志图及无关域名", () => {
  const sandbox = vm.createContext({ URL });
  vm.runInContext(readFileSync(path.join(PHONE_DIR, "cover-image.js"), "utf8"), sandbox);
  const html = '<article><img src="/logo.png"><img src="https://other.example/photo.jpg"><img data-src="https://img2.baidu.com/photo.jpg"></article>';
  assert.deepEqual(Array.from(sandbox.MemoryCovers.articleImages(html, "https://baijiahao.baidu.com/article")),
    ["https://img2.baidu.com/photo.jpg"]);
});

test("手机 AI 整理剔除原文混入的评论区，并解析结论和带标题要点", async () => {
  const sandbox = vm.createContext({ URL, AbortController, setTimeout, clearTimeout });
  for (const file of ["shared.js", "memory-text.js", "ai.js"]) {
    vm.runInContext(readFileSync(path.join(PHONE_DIR, file), "utf8"), sandbox);
  }
  const excerpt = [
    "关注", "双段靠包让腰和背分开承托。头枕和脚踏由两个电机独立调节。",
    "25人看过21小时前", "发弹幕", "68", "38条精选评论", "这款还有其他颜色吗?", "猜你喜欢", "无关推荐"
  ].join("\n");
  assert.equal(sandbox.MemoryText.focus(excerpt), "双段靠包让腰和背分开承托。头枕和脚踏由两个电机独立调节。");
  let payload;
  const result = await sandbox.analyzeViaCloud({
    title: "功能沙发怎么选", url: "https://example.com/sofa", type: "page", content: excerpt
  }, { endpoint: "http://127.0.0.1/v1/chat/completions", model: "fixture" }, [], async (_url, request) => {
    payload = JSON.parse(request.body);
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({
      summary: "选功能沙发时，优先核对腰背支撑和头脚调节能否独立。",
      points: ["- **支撑**：双段靠包让腰和背分开承托。", "电机：头枕和脚踏独立调节。", "电机：头枕和脚踏独立调节。", "热度：25人看过21小时前。"]
    }) } }] }) };
  });
  assert.match(payload.messages[1].content, /适用场景/);
  assert.doesNotMatch(payload.messages[1].content, /还有其他颜色|无关推荐|人看过/);
  assert.match(result.summary, /腰背支撑/);
  assert.deepEqual(Array.from(result.points), ["支撑：双段靠包让腰和背分开承托。", "电机：头枕和脚踏独立调节。"]);
});

test("旧网页提要从正文选取知识点，跳过截图中的引导、热榜和浏览量", () => {
  const sandbox = vm.createContext({});
  vm.runInContext(readFileSync(path.join(PHONE_DIR, "memory-text.js"), "utf8"), sandbox);
  const title = "杠杆原理与生活应用全解析";
  const definition = "杠杆指能围绕固定支点旋转的刚性物体，日常生活中常见的跷跷板就是典型代表。";
  const equation = "动力×动力臂＝阻力×阻力臂时，杠杆处于平衡状态。";
  const content = ["直接播放背景乐", "APP内看高清图", "得到更好的918", "河北", title,
    "◇ 杠杆定义与例子", "1.什么是杠杆：" + definition, "2.平衡条件：" + equation,
    "全球首艘、刷新纪录！多领域获新突破", "福建隧道事故死者主要为大巴车人员",
    "河南一裁缝店火了 修衣服也要排队", "精彩推荐", "红星新闻",
    "895人看过7小时前", "25人看过21小时前", "正在加载…"].join("\n");
  const memory = { title, content, aiStatus: "local", summary: "直接播放背景乐 APP内看高清图 得到更好的918 河北" };
  const model = sandbox.MemoryText;
  assert.match(model.content(memory), /动力×动力臂/);
  assert.doesNotMatch(model.content(memory), /播放背景|APP内|河北|隧道事故|红星新闻|人看过/);
  assert.equal(model.summary(memory), definition + " 平衡条件：" + equation);
  assert.equal(model.localSummary("895人看过7小时前\n25 人看过 · 21 小时前\n正在加载…", title), "");
  assert.equal(model.focus("杠杆原理用于扭矩计算。\n25人看过21小时前\n手柄长度为25厘米。", title),
    "杠杆原理用于扭矩计算。\n手柄长度为25厘米。");
  assert.equal(model.removeChrome("热度：25人看过21小时前。手柄长度为25厘米。"), "手柄长度为25厘米。");
});

test("购物榜单仅使用有正文的商品卡片，旧导航摘录不进入详情或 AI", async () => {
  const sandbox = vm.createContext({ URL });
  for (const file of ["memory-text.js", "ai.js"]) {
    vm.runInContext(readFileSync(path.join(PHONE_DIR, file), "utf8"), sandbox);
  }
  const model = sandbox.MemoryText;
  const legacy = { type: "page", url: "https://shopping.baidu.com/rank/singleproduct?word=测试", title: "搜索智能精选",
    content: "小米手机排行榜\n小米手机排行榜\n综合排序，每月1日更新\n综合榜\n红米手机\n小米高分辨率手机",
    summary: "主要分类包括红米手机和高分辨率手机。", points: ["分类：红米手机"], aiStatus: "ready" };
  assert.equal(model.content(legacy), "");
  assert.equal(model.summary(legacy), "");
  assert.equal(model.organized(legacy).points.length, 0);
  const insufficient = await sandbox.analyzeViaCloud(legacy, { endpoint: "http://localhost/v1", model: "test" }, [],
    () => assert.fail("旧榜单分类不应发送给 AI"));
  assert.equal(insufficient.insufficient, true);

  const products = "1. 示例手机 A\n轻巧机身，适合单手操作\n屏幕6.1英寸\n\n2. 示例手机 B\n大屏，适合阅读";
  const saved = { ...legacy, content: "综合榜\n\n" + products + "\n\n查看全部", points: [], aiStatus: "local" };
  assert.equal(model.content(saved), products);
  assert.equal(model.summary(saved), "1. 示例手机 A：轻巧机身，适合单手操作；2. 示例手机 B：大屏，适合阅读");
  assert.equal(model.content({ ...saved, type: "region", content: "选中的文字" }), "选中的文字");
});

test("分节整理区分部分正文、可见截图与不足以总结的材料", async () => {
  const sandbox = vm.createContext({ URL, AbortController, setTimeout, clearTimeout });
  for (const file of ["shared.js", "memory-text.js", "ai.js", "backup.js", "detail-model.js"]) {
    vm.runInContext(readFileSync(path.join(PHONE_DIR, file), "utf8"), sandbox);
  }
  const image = "data:image/jpeg;base64,AAAA";
  const settings = { endpoint: "https://api.deepseek.com/chat/completions", model: "deepseek-flash", apiKey: "fixture" };
  const memory = { id: "fixture", type: "page", url: "https://example.com/guide", title: "测试资料",
    content: "按下复位键并等待指示灯闪烁三次。", sourcePartial: true, previewImage: image, previewOrigin: "page-capture" };
  const calls = [];
  const fetcher = async (_url, request) => {
    calls.push(JSON.parse(request.body));
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({
      status: "ready", summary: "指示灯闪三次后再操作。",
      sections: [{ title: "复位步骤", kind: "steps", items: ["按下复位键。", "按下复位键。", "热度：25人看过。"] }]
    }) } }] }) };
  };
  const partial = await sandbox.analyzeViaCloud(memory, settings, [], fetcher);
  assert.equal(partial.analysisScope, "partial");
  assert.equal(calls[0].response_format.type, "json_object");
  assert.equal(typeof calls[0].messages[1].content, "string");
  assert.deepEqual(Array.from(partial.sections[0].items), ["按下复位键。"]);
  const screen = await sandbox.analyzeViaCloud({ ...memory, content: "登录\n首页" }, settings, [], fetcher);
  assert.equal(screen.analysisScope, "screen");
  assert.equal(calls[1].messages[1].content[1].image_url.url, image);
  const unsupported = await sandbox.analyzeViaCloud({ ...memory, content: "" }, { ...settings, model: "deepseek-v4-pro" }, [], fetcher);
  assert.equal(unsupported.insufficient, true);
  const cover = await sandbox.analyzeViaCloud({ ...memory, content: "", previewOrigin: "cover" }, settings, [], fetcher);
  assert.equal(cover.insufficient, true);
  assert.equal(calls.length, 2);
  const saved = { ...memory, ...partial, aiStatus: "ready", title: memory.title, note: "仅个人可见" };
  assert.equal(sandbox.MemoryText.shareSummary(saved), "指示灯闪三次后再操作。");
  const backup = sandbox.MemoryBackup.create({ memories: [saved], collections: [] });
  assert.equal(backup.memories[0].analysisScope, "partial");
  assert.equal(backup.memories[0].sections[0].title, "复位步骤");
  const markdown = sandbox.MemoryDetail.markdown(saved);
  assert.match(markdown, /### 复位步骤/);
  assert.doesNotMatch(markdown, /仅个人可见/);
});
