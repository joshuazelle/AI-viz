/* Agent A helpers, prepended to every chart module by build_figures.py.
   1. The standalone figkit page has no #tooltip element, and core/tooltip.js looks it up once at load.
      If it is missing, create it and rebind V.tooltip with the same API (same markup and classes).
   2. A play button that steps a slider through the layers. */
(function (V) {
  if (!document.getElementById("tooltip")) {
    const tip = document.createElement("div");
    tip.id = "tooltip";
    tip.className = "tooltip";
    tip.setAttribute("role", "tooltip");
    tip.hidden = true;
    document.body.append(tip);
    const build = (c) => {
      tip.replaceChildren();
      if (c.title) {
        const h = document.createElement("div");
        h.className = "tt-title";
        h.textContent = c.title;
        tip.append(h);
      }
      for (const r of c.rows || []) {
        const row = document.createElement("div");
        row.className = "tt-row";
        if (r.color) {
          const k = document.createElement("span");
          k.className = r.dot ? "tt-key tt-key--dot" : "tt-key";
          k.style.background = r.color;
          row.append(k);
        }
        const v = document.createElement("strong");
        v.textContent = r.value;
        row.append(v);
        if (r.label) {
          const l = document.createElement("span");
          l.className = "tt-label";
          l.textContent = r.label;
          row.append(l);
        }
        tip.append(row);
      }
      if (c.note) {
        const n = document.createElement("div");
        n.className = "tt-note";
        n.textContent = c.note;
        tip.append(n);
      }
    };
    const place = (x, y) => {
      const pad = 14;
      const { width, height } = tip.getBoundingClientRect();
      let left = x + pad;
      let top = y + pad;
      if (left + width > window.innerWidth - 8) left = x - width - pad;
      if (top + height > window.innerHeight - 8) top = y - height - pad;
      tip.style.transform = `translate(${Math.max(8, left)}px, ${Math.max(8, top)}px)`;
    };
    V.tooltip = {
      show(e, c) { build(c); tip.hidden = false; V.tooltip.move(e); },
      move(e) {
        if (tip.hidden) return;
        if (e && "clientX" in e && e.type !== "focus") place(e.clientX, e.clientY);
        else if (e && e.target && e.target.getBoundingClientRect) { const b = e.target.getBoundingClientRect(); place(b.right, b.top); }
      },
      hide() { tip.hidden = true; },
      bind(sel, content, { focusable = true } = {}) {
        sel.attr("data-mark", "")
          .on("pointerenter", (e, d) => V.tooltip.show(e, content(d)))
          .on("pointermove", (e, d) => (tip.hidden ? V.tooltip.show(e, content(d)) : V.tooltip.move(e)))
          .on("pointerleave", () => V.tooltip.hide());
        if (focusable) sel.attr("tabindex", 0).on("focus", (e, d) => V.tooltip.show(e, content(d))).on("blur", () => V.tooltip.hide());
        return sel;
      },
    };
    window.addEventListener("scroll", () => V.tooltip.hide(), { passive: true });
  }

  V.agentA = {
    /** Play button that walks `values` (layers) and calls onStep(v); returns {stop}. */
    play(container, values, getValue, onStep, label = "Play through the layers", ms = 420) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "play-btn";
      let timer = 0;
      const paint = () => {
        b.innerHTML = timer
          ? '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 1h2v8H2zM6 1h2v8H6z" fill="currentColor"/></svg>Stop'
          : `<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 1l7 4-7 4z" fill="currentColor"/></svg>${label}`;
      };
      const stop = () => { if (timer) clearInterval(timer); timer = 0; paint(); };
      b.addEventListener("click", () => {
        if (timer) return stop();
        let k = values.indexOf(getValue());
        if (k < 0 || k >= values.length - 1) k = -1;
        timer = setInterval(() => {
          k += 1;
          if (k >= values.length) return stop();
          onStep(values[k]);
        }, V.util.reduced() ? 60 : ms);
        paint();
      });
      paint();
      container.append(b);
      return { stop };
    },
    /** Small arrow-head marker in the given colour (id must be unique per svg). */
    marker(svg, id, color) {
      svg.append("defs").append("marker").attr("id", id).attr("viewBox", "0 0 10 10").attr("refX", 8).attr("refY", 5)
        .attr("markerWidth", 6).attr("markerHeight", 6).attr("orient", "auto-start-reverse")
        .append("path").attr("d", "M0,0L10,5L0,10z").style("fill", color);
    },
  };
})(window.Viz);
