/* A lightweight, dependency-free adaptation of the React Bits "Bounce Cards"
   motion (https://reactbits.dev/components/bounce-cards): cards spring into a
   soft fan, then make room for the one under the pointer. Narrow containers
   switch to a scroll-snap rail with the same staggered entrance. */
(() => {
  const SVG = "http://www.w3.org/2000/svg";
  const PATTERN = [-4.2, 2.8, -1.8, 4.0];
  const ICONS = {
    recent: ["M8.5 12.8 14.9 6.4a3.2 3.2 0 0 1 4.5 4.5l-7.6 7.6a5 5 0 0 1-7.1-7.1l7.2-7.2"],
    digest: ["M12 3 3.5 7.5 12 12l8.5-4.5z", "m3.5 12 8.5 4.5 8.5-4.5", "m3.5 16.5 8.5 4.5 8.5-4.5"],
    guess: ["M12 3.5 13.6 9l5.4 1.6-5.4 1.6L12 17.5l-1.6-5.3L5 10.6 10.4 9z", "M18.5 3v3M20 4.5h-3"],
    resurface: ["M4.5 10a7.5 7.5 0 1 1 1.7 6.1", "M4.5 4.5V10H10", "M12 8v4.5l3 1.8"]
  };

  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function icon(kind) {
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.7");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    for (const d of ICONS[kind] || ICONS.guess) {
      const path = document.createElementNS(SVG, "path");
      path.setAttribute("d", d);
      svg.append(path);
    }
    return svg;
  }

  function arrow() {
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.8");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    for (const d of ["M5 12h13", "m13 6 6 6-6 6"]) {
      const path = document.createElementNS(SVG, "path");
      path.setAttribute("d", d);
      svg.append(path);
    }
    return svg;
  }

  function cardElement(card) {
    const button = make("button", "home-suggestion");
    button.type = "button";
    button.dataset.kind = card.kind || "guess";
    button.dataset.accent = card.accent || "blue";
    button.dataset.suggestion = card.id || "";
    button.dataset.question = card.question || "";
    button.setAttribute("aria-label", card.title + "，问一问");
    const head = make("span", "home-suggestion-head");
    const kind = make("span", "home-suggestion-kind");
    const marker = make("span", "home-suggestion-icon");
    marker.append(icon(card.kind));
    kind.append(marker, make("span", "home-suggestion-label", card.label || "建议"));
    head.append(kind);
    const title = make("strong", "home-suggestion-title", card.title);
    const reason = make("span", "home-suggestion-reason", card.reason || "");
    const foot = make("span", "home-suggestion-foot");
    const total = Number(card.count) || card.memoryIds?.length || 1;
    const count = make("span", "home-suggestion-count", total + " 条记忆");
    const ask = make("span", "home-suggestion-ask");
    ask.append(document.createTextNode("问一问"), arrow());
    foot.append(count, ask);
    button.append(head, title, reason, foot);
    return button;
  }

  class SuggestionFan {
    constructor(stage, { onSelect, animate = true } = {}) {
      this.stage = stage;
      this.onSelect = typeof onSelect === "function" ? onSelect : () => {};
      this.animate = animate !== false;
      this.cards = [];
      this.buttons = [];
      this.items = [];
      this.slots = [];
      this.hovered = -1;
      this.raf = 0;
      this.last = 0;
      this.mode = "";
      this.reduce = matchMedia("(prefers-reduced-motion: reduce)");
      this.pointer = this.pointer.bind(this);
      this.leave = this.leave.bind(this);
      this.focusIn = this.focusIn.bind(this);
      this.focusOut = this.focusOut.bind(this);
      stage.addEventListener("pointermove", this.pointer, { passive: true });
      stage.addEventListener("pointerdown", this.pointer, { passive: true });
      stage.addEventListener("pointerleave", this.leave);
      stage.addEventListener("focusin", this.focusIn);
      stage.addEventListener("focusout", this.focusOut);
      this.lastWidth = 0;
      const remeasure = () => {
        const width = this.stage.clientWidth;
        if (width && width !== this.lastWidth) this.layout();
      };
      if (typeof ResizeObserver === "function") {
        this.observer = new ResizeObserver(remeasure);
        this.observer.observe(stage);
      } else {
        this.observer = null;
        addEventListener("resize", remeasure);
      }
      this.reduce.addEventListener?.("change", () => this.layout());
    }

    setCards(cards) {
      this.cards = Array.isArray(cards) ? cards.slice(0, 4) : [];
      this.buttons = this.cards.map(card => {
        const button = cardElement(card);
        button.addEventListener("click", () => this.onSelect(card));
        return button;
      });
      this.stage.replaceChildren(...this.buttons);
      this.hovered = -1;
      this.layout();
    }

    clear() {
      this.cards = [];
      this.buttons = [];
      this.items = [];
      this.slots = [];
      this.stage.replaceChildren();
      this.stage.classList.remove("is-rail", "is-static");
      this.mode = "";
      this.hovered = -1;
      this.stage.style.removeProperty("height");
      this.stage.style.removeProperty("--fan-card");
      this.stage.style.removeProperty("--fan-card-h");
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }

    layout() {
      if (!this.stage.isConnected || !this.buttons.length) return;
      const width = this.stage.clientWidth;
      if (!width) return;
      this.lastWidth = width;
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      this.hovered = -1;
      const rail = width < 680;
      this.mode = rail ? "rail" : "fan";
      this.stage.classList.toggle("is-rail", rail);
      this.stage.classList.toggle("is-static", this.reduce.matches);
      if (rail) {
        this.items = [];
        this.slots = [];
        this.stage.style.removeProperty("--fan-card");
        this.stage.style.removeProperty("--fan-card-h");
        this.stage.style.removeProperty("height");
        for (const button of this.buttons) button.style.removeProperty("transform");
        this.enterRail();
        return;
      }
      const visible = width >= 920 ? 4 : 3;
      const count = Math.min(visible, this.buttons.length);
      for (let i = this.buttons.length - 1; i >= count; i--) this.buttons[i].remove();
      for (let i = 0; i < count; i++) {
        if (this.buttons[i].parentNode !== this.stage) this.stage.append(this.buttons[i]);
      }
      const overlap = 16;
      const pad = 26;
      const cardW = Math.max(210, Math.min(268, (width - pad * 2 + overlap * (count - 1)) / count));
      this.stage.style.setProperty("--fan-card", Math.round(cardW) + "px");
      const cardH = Math.max(238, Math.min(272, Math.round(cardW * 1.02)));
      this.stage.style.setProperty("--fan-card-h", cardH + "px");
      this.stage.style.height = Math.round(cardH + 58) + "px";
      const spread = cardW - overlap;
      const middle = (count - 1) / 2;
      const reach = Math.max(1, middle);
      this.slots = [];
      this.items = [];
      for (let i = 0; i < count; i++) {
        const offset = i - middle;
        const slot = {
          x: offset * spread,
          y: 7 * Math.pow(offset / reach, 2),
          rotate: PATTERN[i % PATTERN.length],
          z: i + 1
        };
        this.slots.push(slot);
        this.items.push({
          x: slot.x,
          y: slot.y + 12,
          rotate: slot.rotate * 1.5,
          scale: this.reduce.matches || !this.animate ? 1 : 0,
          vx: 0,
          vy: 0,
          vr: 0,
          vs: 0,
          born: performance.now() / 1000,
          button: this.buttons[i]
        });
        this.paint(i);
      }
      if (this.reduce.matches || !this.animate) {
        for (let i = 0; i < count; i++) this.paint(i);
        return;
      }
      this.last = performance.now();
      this.wake();
    }

    enterRail() {
      if (this.reduce.matches || typeof this.buttons[0]?.animate !== "function") return;
      this.buttons.forEach((button, index) => {
        button.animate([
          { opacity: 0, transform: "translateY(18px) scale(.94)" },
          { opacity: 1, transform: "translateY(0) scale(1.012)", offset: .7 },
          { opacity: 1, transform: "translateY(0) scale(1)" }
        ], {
          duration: 560,
          delay: 90 + index * 85,
          easing: "cubic-bezier(.2,.85,.3,1.08)",
          fill: "backwards"
        });
      });
    }

    wake() {
      if (this.raf || this.mode !== "fan") return;
      this.last = performance.now();
      this.raf = requestAnimationFrame(now => this.frame(now));
    }

    frame(now) {
      this.raf = 0;
      const dt = Math.min(1 / 30, Math.max(1 / 240, (now - this.last) / 1000));
      this.last = now;
      const hovered = this.hovered;
      const reduce = this.reduce.matches;
      const count = this.items.length;
      const sub = Math.max(1, Math.ceil(dt / (1 / 240)));
      const h = dt / sub;
      let energy = 0;
      for (let i = 0; i < count; i++) {
        const item = this.items[i];
        const slot = this.slots[i];
        const appeared = reduce || (now / 1000 - item.born) * 1000 > 90 + i * 70;
        const active = hovered === i;
        const push = hovered < 0 ? 0 : (i < hovered ? -1 : 1) * 18;
        const targetX = active || hovered < 0 ? slot.x : slot.x + push;
        const targetY = active ? slot.y - 14 : slot.y;
        const targetRotate = active ? 0 : slot.rotate + (hovered >= 0 && !active ? (i < hovered ? -1 : 1) * 1.1 : 0);
        const targetScale = !appeared ? 0 : active ? 1.035 : hovered >= 0 ? .985 : 1;
        for (let k = 0; k < sub; k++) {
          [item.x, item.vx] = step(item.x, item.vx, targetX, 210, 24, h);
          [item.y, item.vy] = step(item.y, item.vy, targetY, 210, 24, h);
          [item.rotate, item.vr] = step(item.rotate, item.vr, targetRotate, 210, 24, h);
          [item.scale, item.vs] = step(item.scale, item.vs, targetScale, 170, 13, h);
        }
        energy += Math.abs(item.vx) + Math.abs(item.vy) + Math.abs(item.vr) +
          Math.abs(item.vs) * 80 + Math.abs(targetScale - item.scale) * 80 + (appeared ? 0 : 1);
        this.paint(i);
      }
      if (energy > .04) this.raf = requestAnimationFrame(tick => this.frame(tick));
    }

    paint(index) {
      const item = this.items[index];
      if (!item?.button) return;
      item.button.style.transform = "translate(-50%, -50%) translate3d(" +
        item.x.toFixed(2) + "px," + item.y.toFixed(2) + "px,0) rotate(" +
        item.rotate.toFixed(2) + "deg) scale(" + Math.max(0, item.scale).toFixed(3) + ")";
      item.button.style.zIndex = String(this.hovered === index ? this.items.length + 2 : index + 1);
      item.button.classList.toggle("is-active", this.hovered === index);
    }

    pointer(event) {
      if (this.mode !== "fan" || event.pointerType === "touch") return;
      const next = this.pick(event.clientX, event.clientY);
      if (next === this.hovered) return;
      this.hovered = next;
      this.wake();
    }

    pick(clientX, clientY) {
      const rect = this.stage.getBoundingClientRect();
      const px = clientX - rect.left - rect.width / 2;
      const py = clientY - rect.top - rect.height / 2;
      let best = -1;
      let distance = Infinity;
      this.slots.forEach((slot, index) => {
        const gap = Math.abs(px - slot.x);
        if (gap < distance) { distance = gap; best = index; }
      });
      if (best < 0) return -1;
      const slot = this.slots[best];
      const cardW = parseFloat(getComputedStyle(this.stage).getPropertyValue("--fan-card")) || 240;
      if (Math.abs(py - slot.y) > 150 || distance > cardW / 2 + 14) return -1;
      return best;
    }

    leave() {
      if (this.hovered < 0) return;
      this.hovered = -1;
      this.wake();
    }

    focusIn(event) {
      const index = this.buttons.indexOf(event.target);
      if (index >= 0 && index < this.slots.length) {
        this.hovered = index;
        this.wake();
      }
    }

    focusOut(event) {
      if (!this.stage.contains(event.relatedTarget)) this.leave();
    }
  }

  function step(value, velocity, target, stiffness, damping, dt) {
    const next = velocity + ((target - value) * stiffness - velocity * damping) * dt;
    return [value + next * dt, next];
  }

  globalThis.SuggestionFan = SuggestionFan;
})();
