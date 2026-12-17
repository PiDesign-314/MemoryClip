const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../extension/memory-suggest.js"), "utf8");
const context = vm.createContext({ URL, Date, Math, String, Array, Object, Number, console });
vm.runInContext(source, context);
const Suggest = context.MemorySuggest;

const now = Date.parse("2026-12-11T20:00:00+08:00");
const day = 86400000;
const memories = [
  { id: "a", title: "Code Morph 代码变形组件文档 - React Bits", createdAt: new Date(now - day * .2).toISOString(), tags: ["动效", "React Bits"], collectionIds: ["design"], summary: "代码片段之间的过渡。", site: "reactbits.dev" },
  { id: "b", title: "Receipt Printer 小票打印机组件", createdAt: new Date(now - day * 1).toISOString(), tags: ["动效", "React Bits"], collectionIds: ["design"], summary: "用小票样式展示列表。", site: "reactbits.dev" },
  { id: "c", title: "AI 输入框把任务编排讲明白了", createdAt: new Date(now - day * 2).toISOString(), tags: ["AI 应用", "交互"], collectionIds: ["ai"], summary: "输入框成为任务编排器。", site: "xiaohongshu.com" },
  { id: "d", title: "长沙三日骑行路线", createdAt: new Date(now - day * 9).toISOString(), tags: ["长沙", "旅行"], collectionIds: ["trip"], summary: "沿湘江骑行。", site: "xiaohongshu.com" },
  { id: "e", title: "Vibe Coding 的工作流笔记", createdAt: new Date(now - day * 13).toISOString(), tags: ["VibeCoding", "AI 应用"], collectionIds: ["design", "ai"], summary: "先跑起来再收敛。", site: "reactbits.dev" }
];
const collections = [
  { id: "design", name: "VibeCoding设计" },
  { id: "ai", name: "AI 应用" },
  { id: "trip", name: "长沙旅游" }
];

test("local cards cover recent, digest and guess angles with valid memory ids", () => {
  const cards = Suggest.localCards(memories, collections, { now });
  assert.ok(cards.length >= 3 && cards.length <= 4);
  const kinds = new Set(cards.map(card => card.kind));
  assert.ok(kinds.has("recent"));
  assert.ok(kinds.has("digest"));
  assert.ok(kinds.has("guess"));
  const ids = new Set(memories.map(memory => memory.id));
  for (const card of cards) {
    assert.ok(card.title && card.question);
    assert.ok(card.memoryIds.length >= 1);
    assert.ok(card.memoryIds.every(id => ids.has(id)));
    assert.ok(card.memoryIds.length <= 8);
    assert.match(card.title, /[？?]/);
  }
  assert.equal(new Set(cards.map(card => card.question)).size, cards.length);
  assert.ok(cards.some(card => card.question.includes("VibeCoding设计")));
  const digest = cards.find(card => card.kind === "digest");
  assert.ok(digest.count >= digest.memoryIds.length);
});

test("refresh offset changes the local selection", () => {
  const first = Suggest.localCards(memories, collections, { now, offset: 0 });
  const next = Suggest.localCards(memories, collections, { now, offset: 1 });
  assert.notEqual(first[0].question, next[0].question);
});

test("a single memory still yields a usable card set", () => {
  const cards = Suggest.localCards([memories[0]], collections, { now });
  assert.ok(cards.length >= 1);
  assert.ok(cards.every(card => card.memoryIds.includes("a")));
  assert.equal(Suggest.localCards([], collections, { now }).length, 0);
});

test("AI output is validated, de-duplicated and limited to known memories", () => {
  const raw = JSON.stringify({ cards: [
    { kind: "recent", label: "刚夹的", title: "刚夹的这篇最值得记住什么？", question: "刚夹的这篇最值得记住什么？", reason: "今天保存", memoryIds: ["a", "missing"] },
    { kind: "digest", title: "设计合集的共同点是什么？", question: "设计合集的共同点是什么？", reason: "跨 3 条", memoryIds: ["a", "b", "e"] },
    { kind: "guess", title: "刚夹的这篇最值得记住什么？", question: "刚夹的这篇最值得记住什么？", reason: "重复", memoryIds: ["b"] },
    { kind: "guess", title: "缺", question: "缺", memoryIds: ["a"] },
    { kind: "resurface", title: "再看一眼长沙路线？", question: "再看一眼长沙路线？", reason: "较早", memoryIds: ["d"] }
  ] });
  const cards = Suggest.normalizeAi("```json\n" + raw + "\n```", memories, collections);
  assert.equal(cards.length, 3);
  assert.deepEqual(Array.from(cards[0].memoryIds), ["a"]);
  assert.equal(cards[1].kind, "digest");
  assert.equal(Array.from(cards[1].memoryIds).join(","), "a,b,e");
  assert.equal(cards[2].kind, "resurface");
  assert.ok(cards.every(card => card.accent && card.label));
});

test("signature changes when the saved content changes", () => {
  const first = Suggest.signature(memories, collections);
  const same = Suggest.signature(memories.map(memory => ({ ...memory })), collections);
  assert.equal(first, same);
  const added = Suggest.signature([...memories, { id: "f", title: "新内容", createdAt: new Date(now).toISOString(), collectionIds: [] }], collections);
  assert.notEqual(first, added);
  const renamed = Suggest.signature(memories.map(memory => memory.id === "a" ? { ...memory, title: "新标题" } : memory), collections);
  assert.notEqual(first, renamed);
});
