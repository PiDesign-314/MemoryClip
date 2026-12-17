(() => {
  const key = "phonePreferences";
  const actions = {
    save: "记住此页",
    ask: "问 AI",
    library: "记忆夹",
    region: "框选局部"
  };
  const defaults = Object.keys(actions);

  function normalize(value) {
    const known = Array.isArray(value?.order) ? value.order.filter(id => defaults.includes(id)) : [];
    return { order: [...new Set([...known, ...defaults])] };
  }

  globalThis.MemoryPhonePreferences = { key, actions, normalize };
})();
