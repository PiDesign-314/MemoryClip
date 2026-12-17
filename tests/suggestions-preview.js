(() => {
  const now = Date.now();
  const day = 86400000;
  const memories = [
    { id: "m1", title: "Code Morph 代码变形组件文档 - React Bits", createdAt: new Date(now - day * .2).toISOString(), tags: ["React Bits", "动效", "组件"], collectionIds: ["design"], summary: "React Bits 的代码变形组件，适合展示代码片段之间的过渡。", site: "reactbits.dev" },
    { id: "m2", title: "Receipt Printer 小票打印机组件", createdAt: new Date(now - day * 1).toISOString(), tags: ["React Bits", "动效"], collectionIds: ["design"], summary: "用打印小票的方式展示列表内容，适合做结算或订单界面。", site: "reactbits.dev" },
    { id: "m3", title: "AI 输入框把任务编排讲明白了", createdAt: new Date(now - day * 2).toISOString(), tags: ["AI 应用", "交互"], collectionIds: ["ai"], summary: "把复杂任务拆成可编辑的步骤，输入框本身成为任务编排器。", site: "xiaohongshu.com" },
    { id: "m4", title: "长沙三日骑行路线", createdAt: new Date(now - day * 9).toISOString(), tags: ["长沙", "旅行"], collectionIds: ["trip"], summary: "沿湘江骑行，第一天橘子洲，第二天岳麓山，第三天老街。", site: "xiaohongshu.com" },
    { id: "m5", title: "Vibe Coding 的工作流笔记", createdAt: new Date(now - day * 13).toISOString(), tags: ["VibeCoding", "AI 应用"], collectionIds: ["design", "ai"], summary: "从需求到原型的快速迭代方式，强调先跑起来再收敛。", site: "reactbits.dev" },
    { id: "m6", title: "功能沙发怎么选", createdAt: new Date(now - day * 21).toISOString(), tags: ["家居"], collectionIds: ["home"], summary: "优先看腰背支撑和头脚能否独立调节。", site: "zhihu.com" }
  ];
  const collections = [
    { id: "design", name: "VibeCoding设计" },
    { id: "ai", name: "AI 应用" },
    { id: "trip", name: "长沙旅游" },
    { id: "home", name: "家居" }
  ];
  const stage = document.getElementById("suggestion-stage");
  const status = document.getElementById("home-suggestion-status");
  const query = new URLSearchParams(location.search);
  let offset = 0;
  const fan = new SuggestionFan(stage, {
    animate: !query.has("static"),
    onSelect: card => {
      status.textContent = "已选择：" + card.question + "（真实页面会在这里打开「问一问」）";
    }
  });
  function render() {
    const cards = MemorySuggest.localCards(memories, collections, { offset, limit: 4 });
    fan.setCards(cards);
    document.getElementById("home-greeting").textContent =
      "晚上好，从 " + (53 + offset) + " 条记忆里挑了几个可以接着聊的话题。";
  }
  document.getElementById("home-suggestion-refresh").addEventListener("click", () => {
    offset++;
    render();
  });
  render();
  if (query.has("rail")) {
    stage.style.maxWidth = "640px";
  }
  if (query.has("debug")) {
    status.textContent = "viewport " + innerWidth + " · shell " +
      document.querySelector(".library-shell").clientWidth + " · stage " + stage.clientWidth +
      " · cards " + stage.children.length;
  }
})();
