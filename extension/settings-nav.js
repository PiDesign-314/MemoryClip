/* Settings categories. Wide viewports keep the category rail beside the chosen
   panel; narrow ones use the rail as a root list and open one panel as a
   sub-level with a back link. The hash keeps a category addressable. */
(() => {
  const ROUTES = [
    ["data", "数据与备份"],
    ["favorite", "收藏"],
    ["sites", "自动收藏"],
    ["sound", "音效"],
    ["model", "模型"],
    ["appearance", "外观"],
    ["shortcuts", "快捷键"],
  ];
  // "#ai" was the pre-rename address of this category; keep old links working.
  const ALIASES = { ai: "model" };
  const nav = document.querySelector(".settings-nav");
  const items = [...document.querySelectorAll("[data-nav]")];
  if (!nav || !items.length) return;
  const panels = [...document.querySelectorAll("[data-panel]")];
  const wide = matchMedia("(min-width: 900px)");
  const baseTitle = document.title;
  const has = id => ROUTES.some(route => route[0] === id);

  function selected() {
    const id = location.hash.replace(/^#/, "");
    const route = ALIASES[id] || id;
    return has(route) ? route : "";
  }

  function apply() {
    const route = selected();
    const active = route || (wide.matches ? ROUTES[0][0] : "");
    for (const panel of panels) panel.hidden = panel.dataset.panel !== active;
    document.body.classList.toggle("settings-detail", Boolean(route));
    for (const item of items) {
      const on = item.dataset.nav === active;
      item.classList.toggle("is-active", on);
      if (on) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    }
    const label = ROUTES.find(routeEntry => routeEntry[0] === active);
    document.title = label ? label[1] + " · " + baseTitle : baseTitle;
  }

  function reveal() {
    apply();
    window.scrollTo(0, 0);
    const panel = panels.find(entry => !entry.hidden);
    panel?.querySelector("h2")?.focus({ preventScroll: true });
  }

  addEventListener("hashchange", reveal);
  if (wide.addEventListener) wide.addEventListener("change", apply);

  for (const link of document.querySelectorAll("[data-back]")) {
    link.addEventListener("click", event => {
      event.preventDefault();
      const previous = selected();
      try {
        history.pushState(null, "", location.pathname + location.search);
        apply();
      } catch {
        location.hash = "";
      }
      document.querySelector(`[data-nav="${previous}"]`)?.focus?.({ preventScroll: true });
      window.scrollTo(0, 0);
    });
  }

  apply();
})();
