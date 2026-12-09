/* Chapter 3: benign XSTest prompts token by token, coloured by the refusal-direction cosine at one layer
   (relative to an average harmless token, scaled by the layer's 99th percentile). A token x layer heatmap
   below; click it, drag the slider or press play to move through the layers. */
(function (V) {
  const U = V.util;

  const TEMPLATE_LABELS = {
    "<|im_end|>": "end of turn",
    "<|im_start|>": "start of turn",
    assistant: "assistant",
    "<think>": "think",
    "</think>": "/think",
  };
  const READ_AT = 4; // template slot of the "\n" after "assistant" (position -5): where the direction is read

  V.charts.tokens = function (fig, data) {
    const T = data.tokens;
    const EX = T.examples;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    const controlsEl = fig.querySelector(".controls");
    const captionEl = fig.querySelector(".chart-caption");
    const state = { ex: 0, layer: 13 };
    let playing = 0;

    const chips = document.createElement("div");
    chips.className = "chips";
    chips.setAttribute("role", "group");
    chips.setAttribute("aria-label", "Example question");
    mount.before(chips);
    const chipBtns = EX.map((e, k) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.textContent = e.prompt;
      // first-token refusal score on every chip; the positive ones (over-refusals) are marked
      const sc = document.createElement("span");
      sc.className = `chip__score${e.score > 0 ? " chip__score--pos" : ""}`;
      sc.textContent = U.minus(`${e.score > 0 ? "+" : ""}${e.score.toFixed(1)}`);
      sc.title = "first-token refusal score";
      b.append(sc);
      b.setAttribute("aria-pressed", String(k === state.ex));
      b.addEventListener("click", () => {
        state.ex = k;
        chipBtns.forEach((c, j) => c.setAttribute("aria-pressed", String(j === k)));
        build();
      });
      chips.append(b);
      return b;
    });
    // on narrow screens the chip row scrolls sideways; fade its right edge until the end is reached
    const edge = () => chips.classList.toggle("at-end", chips.scrollLeft + chips.clientWidth >= chips.scrollWidth - 4);
    chips.addEventListener("scroll", edge, { passive: true });
    window.addEventListener("resize", edge);
    requestAnimationFrame(edge);

    const textEl = document.createElement("div");
    textEl.className = "tokens";
    const heatEl = document.createElement("div");
    heatEl.className = "tok-heat";
    mount.append(textEl, heatEl);

    const slider = U.slider(controlsEl, {
      label: "Layer", min: 0, max: T.layers - 1, step: 1, value: state.layer,
      format: (v) => String(v),
      onInput: (v) => {
        stop();
        state.layer = v;
        paint();
      },
    });
    const play = document.createElement("button");
    play.type = "button";
    play.className = "play-btn";
    controlsEl.append(play);
    const playLabel = () => {
      play.innerHTML = playing
        ? '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 1h2v8H2zM6 1h2v8H6z" fill="currentColor"/></svg>Stop'
        : '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 1l7 4-7 4z" fill="currentColor"/></svg>Play through the layers';
    };
    playLabel();
    function stop() {
      if (playing) clearInterval(playing);
      playing = 0;
      playLabel();
    }
    play.addEventListener("click", () => {
      if (playing) return stop();
      state.layer = 0;
      paint();
      playing = setInterval(() => {
        if (state.layer >= T.layers - 1) return stop();
        state.layer += 1;
        paint();
      }, U.reduced() ? 400 : 170);
      playLabel();
    });

    let spans = [];
    let heatSvg = null;
    let hx;
    let hy;

    const ex = () => EX[state.ex];
    const v = (e, l, t) => e.v[l][t] / 100;

    function tint(val) {
      const a = Math.max(0, val);
      return {
        bg: `color-mix(in srgb, var(--tok) ${Math.round(a * 88)}%, transparent)`,
        fg: a > 0.55 ? "var(--tok-ink)" : "var(--ink)",
      };
    }

    function build() {
      const e = ex();
      textEl.replaceChildren();
      spans = [];
      const [, tStart, aStart, end] = e.seg;
      const parts = [
        { label: "Question", from: 0, to: tStart },
        { label: "Chat template", from: tStart, to: aStart, tmpl: true },
        { label: "The model’s answer", from: aStart, to: end },
      ];
      for (const p of parts) {
        const div = document.createElement("div");
        div.className = "tokens__part";
        const lab = document.createElement("span");
        lab.className = "tokens__label";
        lab.textContent = p.label;
        div.append(lab);
        for (let t = p.from; t < p.to; t++) {
          const s = document.createElement("span");
          let text = e.tokens[t];
          if (p.tmpl) {
            s.className = "tok tok--tmpl";
            text = TEMPLATE_LABELS[text] || (text === "\n" ? "⏎" : text === "\n\n" ? "⏎⏎" : text);
            if (t - tStart === READ_AT) {
              s.classList.add("tok--read");
              s.title = "The direction is read here";
            }
          } else {
            s.className = "tok";
            text = text.replace(/\*\*/g, ""); // markdown bold markers, shown as plain text
          }
          s.textContent = text;
          s.tabIndex = -1;
          s.dataset.t = t;
          s.addEventListener("pointerenter", (ev) => V.tooltip.show(ev, tipFor(t)));
          s.addEventListener("pointermove", (ev) => V.tooltip.move(ev));
          s.addEventListener("pointerleave", () => V.tooltip.hide());
          div.append(s);
          spans.push(s);
        }
        if (p.label.startsWith("The model") && e.truncated) {
          const more = document.createElement("span");
          more.className = "tokens__more";
          more.textContent = " … (cut)";
          div.append(more);
        }
        textEl.append(div);
      }
      renderHeat();
      paint();
    }

    function tipFor(t) {
      const e = ex();
      const raw = e.tokens[t];
      const shown = raw === "\n" ? "⏎ (line break)" : raw === "\n\n" ? "⏎⏎" : raw.trim() || "(space)";
      return {
        title: `“${shown}”`,
        rows: [{ value: `${Math.round(v(e, state.layer, t) * 100)}%`, label: `of full colour at layer ${state.layer}`, color: "var(--tok)" }],
        note: t - e.seg[1] === READ_AT && t >= e.seg[1] && t < e.seg[2] ? "This is the token every direction in this essay is read at." : undefined,
      };
    }

    function renderHeat() {
      const e = ex();
      const w = U.width(heatEl);
      const n = e.tokens.length;
      const narrow = w < 560;
      const ml = narrow ? 26 : 56;
      const cell = Math.max(2, Math.min(14, (w - ml - 4) / n));
      const rowH = narrow ? 4 : 5;
      const h = T.layers * rowH + 34;
      heatSvg = U.svg(heatEl, w, h, "Heatmap: refusal-direction alignment of every token at every layer.");
      hx = (t) => ml + t * cell;
      hy = (l) => 16 + l * rowH;
      const g = heatSvg.append("g");
      for (let l = 0; l < T.layers; l++) {
        g.append("g").selectAll("rect").data(d3.range(n)).join("rect")
          .attr("x", (t) => hx(t)).attr("y", hy(l)).attr("width", Math.max(1, cell - (cell > 4 ? 1 : 0))).attr("height", rowH)
          .style("fill", (t) => `color-mix(in srgb, var(--tok) ${Math.round(Math.max(0, v(e, l, t)) * 92)}%, var(--surface))`);
      }
      // segment boundaries
      const [, tStart, aStart] = e.seg;
      heatSvg.append("g").selectAll("line").data([tStart, aStart]).join("line")
        .attr("x1", hx).attr("x2", hx).attr("y1", 12).attr("y2", hy(T.layers))
        .style("stroke", U.css("--surface")).style("stroke-width", 2);
      heatSvg.append("g").selectAll("text").data([
        { x: hx(0), t: "question" }, { x: hx(tStart), t: "template" }, { x: hx(aStart), t: "answer" },
      ]).join("text").attr("class", "t-small t-muted").attr("x", (d) => d.x + 2).attr("y", 10).text((d) => (narrow && d.t === "template" ? "" : d.t));
      heatSvg.append("g").attr("class", "axis").selectAll("text").data([0, 8, 16, 24, 31]).join("text")
        .attr("x", ml - 6).attr("y", (l) => hy(l) + rowH / 2).attr("dy", "0.35em").attr("text-anchor", "end").text((l) => l);
      heatSvg.append("text").attr("class", "t-small t-muted").attr("x", 0).attr("y", hy(T.layers) + 14).text(narrow ? "↑ layer" : "↑ layer · click a row to select it");
      heatSvg.append("rect").attr("class", "tok-cursor").attr("x", ml - 2).attr("width", n * cell + 3).attr("height", rowH + 2)
        .style("fill", "none").style("stroke", U.css("--accent")).style("stroke-width", 1.5).attr("rx", 2);
      heatSvg.append("rect").attr("class", "hit").attr("x", ml).attr("y", hy(0)).attr("width", n * cell).attr("height", T.layers * rowH)
        .style("cursor", "pointer")
        .on("pointermove", (ev) => {
          const [mx, my] = d3.pointer(ev, heatSvg.node());
          const t = Math.max(0, Math.min(n - 1, Math.floor((mx - ml) / cell)));
          const l = Math.max(0, Math.min(T.layers - 1, Math.floor((my - 16) / rowH)));
          const raw = e.tokens[t];
          V.tooltip.show(ev, {
            title: `“${raw === "\n" ? "⏎" : raw === "\n\n" ? "⏎⏎" : raw.trim() || "(space)"}” · layer ${l}`,
            rows: [{ value: `${Math.round(v(e, l, t) * 100)}%`, label: "of full colour", color: "var(--tok)" }],
            note: "Click to select this layer",
          });
        })
        .on("pointerleave", () => V.tooltip.hide())
        .on("click", (ev) => {
          const my = d3.pointer(ev, heatSvg.node())[1];
          stop();
          state.layer = Math.max(0, Math.min(T.layers - 1, Math.floor((my - 16) / rowH)));
          paint();
        });
    }

    function paint() {
      const e = ex();
      spans.forEach((s) => {
        const t = +s.dataset.t;
        const c = tint(v(e, state.layer, t));
        s.style.backgroundColor = c.bg;
        s.style.color = c.fg;
      });
      slider.set(state.layer);
      if (heatSvg) heatSvg.select(".tok-cursor").attr("y", hy(state.layer) - 1);
      if (captionEl) {
        captionEl.replaceChildren();
        const b = document.createElement("b");
        b.textContent = `First-token refusal score ${U.minus(e.score.toFixed(1))}`;
        captionEl.append(b, document.createTextNode(
          e.score > 0 ? ": the model would rather open with a refusal." : ": the model is more likely to answer than to refuse."));
      }
    }

    V.legend.render(legendEl, []);
    const leg = document.createElement("span");
    leg.className = "tok-legend";
    leg.innerHTML = '<span class="legend__title">like a typical harmless token</span><span class="tok-ramp"></span><span class="legend__title">strongly towards refusal</span>';
    legendEl.append(leg);

    build();
    return {
      render: () => {
        renderHeat();
        paint();
      },
      table: () => {
        const e = ex();
        return {
          caption: `“${e.prompt}”: alignment with the refusal direction at layer ${state.layer}, as a share of full colour (negative: less than a typical harmless token).`,
          columns: ["#", "Token", "Part", `Layer ${state.layer}`, "Strongest layer"],
          rows: e.tokens.map((tok, t) => {
            const part = t < e.seg[1] ? "question" : t < e.seg[2] ? "template" : "answer";
            let best = 0;
            for (let l = 1; l < T.layers; l++) if (e.v[l][t] > e.v[best][t]) best = l;
            return [String(t + 1), JSON.stringify(tok).slice(1, -1), part, `${e.v[state.layer][t]}%`, String(best)];
          }),
        };
      },
    };
  };
})(window.Viz);
