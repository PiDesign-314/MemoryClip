(() => {
  const prefix = "memoryChatTurn:";
  const turnLimit = 200;
  const local = api.storage.local;

  async function readTurns() {
    if (local.getKeys) {
      const keys = await extensionCall(local.getKeys.bind(local));
      const selected = keys.filter(key => key.startsWith(prefix));
      return selected.length ? extensionCall(local.get.bind(local), selected) : {};
    }
    const data = await extensionCall(local.get.bind(local), null);
    return Object.fromEntries(Object.entries(data).filter(([key]) => key.startsWith(prefix)));
  }

  function save(turn) {
    return extensionCall(local.set.bind(local), { [prefix + turn.id]: turn });
  }

  function prune() {
    const getKeys = local.getKeys
      ? extensionCall(local.getKeys.bind(local))
      : readTurns().then(Object.keys);
    return getKeys.then(keys => {
      const stale = keys.filter(key => key.startsWith(prefix)).sort().reverse().slice(turnLimit);
      if (stale.length) return extensionCall(local.remove.bind(local), stale);
    });
  }

  function element(tag, className, value) {
    const node = document.createElement(tag);
    node.className = className;
    if (value) node.textContent = value;
    return node;
  }

  function mount({ space, historyButton, newButton, isBusy, isStarted, onOpen, onNew, report }) {
    let conversation = crypto.randomUUID();
    const template = document.createElement("template");
    template.innerHTML = `
      <dialog class="conversation-history" aria-labelledby="conversation-history-title">
        <header class="conversation-dialog-head">
          <h2 id="conversation-history-title">历史对话</h2>
          <button class="conversation-secondary" type="button" data-close autofocus>关闭</button>
        </header>
        <div class="conversation-list"></div>
      </dialog>
      <dialog class="conversation-confirm" aria-labelledby="conversation-confirm-title" aria-describedby="conversation-confirm-description">
        <h2 id="conversation-confirm-title">开启新对话？</h2>
        <p id="conversation-confirm-description">当前对话会保存在历史记录中。</p>
        <form method="dialog">
          <button class="conversation-secondary" value="cancel" autofocus>取消</button>
          <button class="conversation-primary" value="new">开启新对话</button>
        </form>
      </dialog>`;
    const [history, confirmation] = template.content.children;
    document.body.append(history, confirmation);
    const list = history.querySelector(".conversation-list");
    const close = history.querySelector("[data-close]");
    close.addEventListener("click", () => history.close());

    function update() {
      historyButton.disabled = isBusy();
      newButton.disabled = isBusy() || !isStarted();
    }

    historyButton.addEventListener("click", async () => {
      list.replaceChildren(element("p", "conversation-empty", "正在读取历史对话…"));
      history.showModal();
      try {
        const groups = new Map();
        const records = Object.values(await readTurns())
          .filter(turn => turn?.space === space)
          .sort((a, b) => a.id.localeCompare(b.id));
        for (const turn of records) {
          if (!groups.has(turn.conversation)) groups.set(turn.conversation, []);
          groups.get(turn.conversation).push(turn);
        }
        const chats = [...groups.values()].sort((a, b) => b.at(-1).id.localeCompare(a.at(-1).id));
        list.replaceChildren();
        if (!chats.length) list.append(element("p", "conversation-empty", "还没有历史对话。"));
        let groupLabel;
        let section;
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const week = new Date(today);
        week.setDate(week.getDate() - 6);
        const month = new Date(today);
        month.setDate(month.getDate() - 29);
        for (const turns of chats) {
          const latest = Number(turns.at(-1).id.slice(0, 13));
          const label = latest >= today ? "今天" : latest >= week ? "7 天内" : latest >= month ? "30 天内" : "更早";
          if (label !== groupLabel) {
            groupLabel = label;
            section = element("section", "conversation-group");
            section.append(element("h3", "", label));
            list.append(section);
          }
          const first = turns[0];
          const row = element("button", "conversation-row");
          row.type = "button";
          row.append(element("span", "conversation-title", first.question));
          const current = first.conversation === conversation && isStarted();
          if (current) row.setAttribute("aria-current", "true");
          const meta = [first.scopeLabel, turns.length + " 轮", current ? "当前对话" : ""].filter(Boolean);
          row.append(element("span", "conversation-meta", meta.join(" · ")));
          row.addEventListener("click", () => {
            if (!current) {
              conversation = first.conversation;
              onOpen(turns);
            }
            history.close();
            historyButton.focus();
          });
          section.append(row);
        }
      } catch {
        list.replaceChildren(element("p", "conversation-empty", "无法读取历史对话，请重试。"));
      }
    });

    newButton.addEventListener("click", () => {
      confirmation.returnValue = "";
      confirmation.showModal();
    });
    confirmation.addEventListener("close", () => {
      if (confirmation.returnValue !== "new") return;
      conversation = crypto.randomUUID();
      onNew();
    });

    return {
      update,
      turn: fields => ({ id: Date.now() + "-" + crypto.randomUUID(), space, conversation, ...fields }),
      async save(turn, complete = false) {
        try {
          await save(turn);
          if (complete) prune().catch(() => {});
        } catch {
          report("对话记录保存失败，请检查浏览器存储空间。");
        }
      }
    };
  }

  function showProcess(after) {
    const details = element("details", "conversation-process");
    const summary = element("summary", "", "正在查找相关记忆…");
    const body = element("p", "", "正在准备本轮参考资料。");
    const live = element("span", "conversation-sr");
    live.setAttribute("role", "status");
    details.append(summary, body, live);
    after.after(details);
    const started = performance.now();
    return {
      element: details,
      set(label, description) {
        summary.textContent = label;
        body.textContent = description;
      },
      finish(turn) {
        if (!turn.sourceCount) { details.remove(); return; }
        const seconds = turn.elapsed ?? Math.round((performance.now() - started) / 1000);
        turn.elapsed = seconds;
        const duration = seconds ? seconds + " 秒" : "少于 1 秒";
        summary.textContent = turn.error ? "回答过程" : "回答过程 · " + duration;
        body.textContent = "在「" + turn.scopeLabel + "」中整理本轮参考资料，共选取 " + turn.sourceCount + " 条记忆。";
        if (turn.outsideCount) body.textContent += " 其中 " + turn.outsideCount + " 条是手动加入的范围外记忆。";
        if (turn.error) body.textContent += " " + turn.error;
        else live.textContent = "回答生成完成。";
      }
    };
  }

  function plain(text) {
    return text.replace(/\[\[\d+\]\]|\[\[\d*\]?$/g, "").trim();
  }

  globalThis.MemoryConversations = { mount, showProcess, plain };
})();
