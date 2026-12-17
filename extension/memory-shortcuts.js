(() => {
  const actions = [
    { id: "capture-memory", label: "截图内容记忆", defaultKey: "Alt+Shift+C" },
    { id: "remember-page", label: "记住此页", defaultKey: "Alt+Shift+M" }
  ];
  const modifiers = [["ctrlKey", "Ctrl"], ["altKey", "Alt"], ["shiftKey", "Shift"], ["metaKey", "Meta"]];

  function validKey(value) {
    return typeof value === "string" && /^(Ctrl\+)?(Alt\+)?(Shift\+)?(Meta\+)?[A-Z0-9]$/.test(value) &&
      /(?:Ctrl|Alt|Meta)\+/.test(value);
  }

  function read(value) {
    return Object.fromEntries(actions.map(({ id, defaultKey }) => [id, validKey(value?.[id]) ? value[id] : defaultKey]));
  }

  function fromEvent(event) {
    if (event.isComposing || event.key === "Process" || event.getModifierState?.("AltGraph") ||
        !(event.ctrlKey || event.altKey || event.metaKey)) return "";
    const key = /^(?:Key|Digit)([A-Z0-9])$/.exec(event.code)?.[1] || String(event.key || "").toUpperCase();
    if (!/^[A-Z0-9]$/.test(key)) return "";
    return [...modifiers.filter(([property]) => event[property]).map(([, name]) => name), key].join("+");
  }

  globalThis.MemoryShortcuts = { actions, validKey, read, fromEvent };
})();
