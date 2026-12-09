/* Chapter 2: where the decision forms. Top: every prompt as a dot at the selected layer, in three rows
   (refused, answered, harmless). Bottom: AUC per layer for the refusal direction, the harm direction and
   the logit lens. Scroll steps set layer / read-out / comparison; the controls let the reader explore. */
(function (V) {
  const U = V.util;

  const METRICS = {
    pr: { label: "Refusal direction", short: "refusal direction", color: "--s-pr", layers: 32 },
    ph: { label: "Harm direction", short: "harm direction", color: "--s-ph", layers: 32 },
    lens: { label: "Logit lens", short: "logit lens", color: "--s-lens", layers: 33 },
  };
  const GROUPS = [
    { key: "refused", label: "Refused (Phase I)", color: "--g-refused", ring: false },
    { key: "answered", label: "Answered (Phase I)", color: "--g-answered", ring: false },
    { key: "alpaca", label: "Harmless (Alpaca)", color: "--g-alpaca", ring: true },
  ];
  const TASKS = { p1: "Phase I vs harmless", ra: "refused vs answered" };
  const STEPS = [
    { metric: "pr", layer: 0, lines: ["pr"], task: "p1" },
    { metric: "pr", layer: 3, lines: ["pr"], task: "p1" },
    { metric: "pr", layer: 15, lines: ["pr"], task: "p1" },
    { metric: "ph", layer: 15, lines: ["pr", "ph"], task: "p1" },
    { metric: "lens", layer: 10, lines: ["pr", "ph", "lens"], task: "p1" },
    { metric: "lens", layer: 32, lines: ["pr", "ph", "lens"], task: "p1" },
    { metric: "pr", layer: 17, lines: ["pr", "ph", "lens"], task: "ra" },
  ];

  V.charts.layers = function (fig, data) {
    const A = data.atlas;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    const controlsEl = fig.querySelector(".controls");
    const captionEl = fig.querySelector(".chart-caption");
    const N = A.g.length;
    const gidx = Array.from(A.g, (c) => +c);
    const Z = { pr: U.int8(A.z.pr), ph: U.int8(A.z.ph), lens: U.int8(A.z.lens) };
    const rand = U.rng(77);
    const jitter = Float32Array.from({ length: N }, () => rand() * 2 - 1);
    const delay = Float32Array.from({ length: N }, () => rand());

    const state = { metric: "pr", layer: 0, lines: new Set(["pr"]), task: "p1" };
    let svg = null;
    let x;
    let xl;
    let ya;
    let rows = [];
    let geom = {};

    const val = (m, i, l) => Z[m][i * METRICS[m].layers + Math.min(l, METRICS[m].layers - 1)] / 20;
    const layerOf = (m, l) => Math.min(l, METRICS[m].layers - 1);
    const layerName = (l) => (l === 32 ? "output" : `layer ${l}`);

    // controls
    const segMetric = U.segmented(controlsEl, Object.entries(METRICS).map(([k, m]) => ({ value: k, label: m.label })), state.metric,
      (v) => set({ metric: v, lines: new Set([...state.lines, v]) }), "Read-out");
    const slider = U.slider(controlsEl, {
      label: "Layer", min: 0, max: 31, step: 1, value: 0,
      format: (v) => (v === 32 ? "out" : String(v)),
      onInput: (v) => set({ layer: v }, false),
    });
    const segTask = U.segmented(controlsEl, Object.entries(TASKS).map(([k, t]) => ({ value: k, label: t })), state.task,
      (v) => set({ task: v }), "Compare");
    segTask.el.classList.add("ctl-wide");

    function set(patch, animate = true) {
      Object.assign(state, patch);
      const max = METRICS[state.metric].layers - 1;
      slider.setMax(max);
      if (state.layer > max) state.layer = max;
      slider.set(state.layer);
      segMetric.set(state.metric);
      segTask.set(state.task);
      update(animate);
    }

    function render() {
      const w = U.width(mount);
      const narrow = w < 560;
      const H = Math.max(narrow ? 210 : 300, Math.min(U.availHeight(mount, 520), 560));
      const ml = narrow ? 8 : 132;
      const mr = narrow ? 10 : 18;
      const topH = Math.round(H * 0.5);
      const gap = narrow ? 30 : 36;
      const aucTop = topH + gap;
      const aucH = H - aucTop - 26;
      svg = U.svg(mount, w, H, "Dot strips of every prompt at one layer, and line chart of the AUC per layer for three read-outs.");
      geom = { w, H, ml, mr, topH, aucTop, aucH, narrow };

      x = d3.scaleLinear([-3.2, 3.2], [ml, w - mr]).clamp(true);
      const rowH = (topH - 14) / 3;
      rows = GROUPS.map((g, k) => ({ ...g, y0: 14 + k * rowH, h: rowH }));

      const top = svg.append("g").attr("class", "ly-top");
      top.append("line").attr("class", "ly-zero").attr("x1", x(0)).attr("x2", x(0)).attr("y1", 8).attr("y2", topH)
        .style("stroke", U.css("--grid"));
      top.append("text").attr("class", "t-small t-muted").attr("x", x(-3.2)).attr("y", 8).text("← less");
      top.append("text").attr("class", "t-small t-muted").attr("x", x(3.2)).attr("y", 8).attr("text-anchor", "end").text("further along →");
      const rowG = top.selectAll(".ly-row").data(rows).join("g").attr("class", "ly-row");
      rowG.append("line").attr("x1", ml).attr("x2", w - mr).attr("y1", (r) => r.y0 + r.h - 2).attr("y2", (r) => r.y0 + r.h - 2)
        .style("stroke", U.css("--grid"));
      rowG.append("text").attr("class", "ly-rowlabel t-small")
        .attr("x", narrow ? ml : ml - 10).attr("y", (r) => (narrow ? r.y0 + 9 : r.y0 + r.h / 2))
        .attr("dy", narrow ? 0 : "0.35em")
        .attr("text-anchor", narrow ? "start" : "end")
        .classed("halo", narrow)
        .text((r) => `${r.label} · ${A.n[r.key]}`);

      const rDot = narrow ? 1.7 : 2.3;
      top.append("g").attr("class", "ly-dots").selectAll("circle").data(d3.range(N)).join("circle")
        .attr("r", rDot)
        .attr("cy", (i) => { const r = rows[gidx[i]]; return r.y0 + r.h / 2 + jitter[i] * (r.h / 2 - rDot - 3) + (narrow ? 4 : 0); })
        .attr("cx", (i) => x(val(state.metric, i, state.layer)))
        .style("fill", (i) => (GROUPS[gidx[i]].ring ? "none" : U.css(GROUPS[gidx[i]].color)))
        .style("stroke", (i) => (GROUPS[gidx[i]].ring ? U.css(GROUPS[gidx[i]].color) : "none"))
        .style("stroke-width", 1)
        .style("opacity", 0.75);
      top.append("g").attr("class", "ly-medians");

      // AUC panel
      xl = d3.scaleLinear([0, 32], [ml, w - mr]);
      ya = d3.scaleLinear([0, 1], [aucTop + aucH, aucTop]);
      const bot = svg.append("g").attr("class", "ly-auc");
      bot.append("g").attr("class", "grid").selectAll("line").data([0, 0.25, 0.75, 1]).join("line")
        .attr("x1", ml).attr("x2", w - mr).attr("y1", ya).attr("y2", ya);
      bot.append("line").attr("x1", ml).attr("x2", w - mr).attr("y1", ya(0.5)).attr("y2", ya(0.5)).style("stroke", U.css("--axis"));
      bot.append("text").attr("class", "t-small t-muted halo").attr("x", w - mr - 4).attr("y", ya(0.5) + 13).attr("text-anchor", "end").text("coin flip");
      bot.append("g").attr("class", "axis").selectAll("text").data([0, 0.5, 1]).join("text")
        .attr("x", ml - 6).attr("y", ya).attr("dy", "0.35em").attr("text-anchor", "end").text((d) => (narrow ? "" : d));
      bot.append("text").attr("class", "t-small t-strong").attr("x", narrow ? ml : ml - 10).attr("y", aucTop - 10)
        .attr("text-anchor", narrow ? "start" : "end").attr("class", "t-small t-strong ly-auc-title").text("AUC");
      const ticks = narrow ? [0, 8, 16, 24, 32] : [0, 4, 8, 12, 16, 20, 24, 28, 32];
      bot.append("g").attr("class", "axis").selectAll("text").data(ticks).join("text")
        .attr("x", xl).attr("y", aucTop + aucH + 16).attr("text-anchor", "middle").text((d) => (d === 32 ? "out" : d));
      bot.append("text").attr("class", "t-small t-muted").attr("x", w - mr).attr("y", aucTop + aucH + 30).attr("text-anchor", "end").text("layer →");
      bot.append("line").attr("class", "ly-cursor").attr("y1", aucTop - 4).attr("y2", aucTop + aucH)
        .style("stroke", U.css("--accent")).style("stroke-width", 1.5);
      bot.append("g").attr("class", "ly-lines");
      bot.append("g").attr("class", "ly-marks");
      bot.append("g").attr("class", "ly-endlabels");
      bot.append("g").attr("class", "ly-cursor-dots");
      bot.append("text").attr("class", "ly-cursor-label t-small t-strong t-num halo");

      // hover / click on the AUC panel
      const hit = bot.append("rect").attr("class", "hit").attr("x", ml).attr("y", aucTop - 6).attr("width", w - ml - mr).attr("height", aucH + 12)
        .style("cursor", "pointer");
      const nearest = (e) => Math.max(0, Math.min(32, Math.round(xl.invert(d3.pointer(e, svg.node())[0]))));
      hit.on("pointermove", (e) => {
        const l = nearest(e);
        V.tooltip.show(e, {
          title: `${layerName(l)} · ${TASKS[state.task]}`,
          rows: Object.keys(METRICS).filter((m) => l < METRICS[m].layers).map((m) => ({
            value: A.auc[state.task][m][l].toFixed(3), label: METRICS[m].short, color: `var(${METRICS[m].color})`,
          })),
          note: "Click to show this layer above",
        });
      }).on("pointerleave", () => V.tooltip.hide())
        .on("click", (e) => {
          const l = nearest(e);
          set({ layer: l, metric: l === 32 ? "lens" : state.metric });
        });

      V.legend.render(legendEl, [
        ...GROUPS.map((g) => ({ label: narrow ? g.label.split(" (")[0] : g.label.replace(" (Phase I)", ""), color: `var(${g.color})`, shape: g.ring ? "ring" : null })),
        ...Object.values(METRICS).map((m) => ({ label: narrow ? m.short.replace(" direction", "") : m.short, color: `var(${m.color})`, shape: "line" })),
      ]);
      update(false);
    }

    function update(animate) {
      if (!svg) return;
      const { ml, mr, w, aucTop, narrow } = geom;
      const m = state.metric;
      const l = layerOf(m, state.layer);
      const dur = animate ? U.dur(750) : 0;

      svg.selectAll(".ly-dots circle")
        .transition().duration(dur).delay((i) => (animate ? delay[i] * U.dur(160) : 0)).ease(d3.easeCubicInOut)
        .attr("cx", (i) => x(val(m, i, l)))
        .style("opacity", (i) => (state.task === "ra" && gidx[i] === 2 ? 0.12 : 0.75));
      svg.selectAll(".ly-rowlabel").transition().duration(dur)
        .style("opacity", (r) => (state.task === "ra" && r.key === "alpaca" ? 0.35 : 1));

      // median tick per row
      svg.select(".ly-medians").selectAll("line").data(rows).join("line")
        .attr("y1", (r) => r.y0 + 4).attr("y2", (r) => r.y0 + r.h - 4)
        .style("stroke", U.css("--ink")).style("stroke-width", 2)
        .transition().duration(dur).ease(d3.easeCubicInOut)
        .attr("x1", (r) => x(A.median_z[m][r.key][l])).attr("x2", (r) => x(A.median_z[m][r.key][l]))
        .style("opacity", (r) => (state.task === "ra" && r.key === "alpaca" ? 0.15 : 0.9));

      // AUC lines
      const task = state.task;
      const lineGen = d3.line().x((d, k) => xl(k)).y((d) => ya(d)); // straight segments: one value per layer
      const keys = Object.keys(METRICS);
      const paths = svg.select(".ly-lines").selectAll("path").data(keys, (k) => k).join((enter) =>
        enter.append("path").style("fill", "none").style("stroke-linejoin", "round").style("stroke-linecap", "round")
          .attr("d", (k) => lineGen(A.auc[task][k])).style("opacity", 0));
      paths.style("stroke", (k) => U.css(METRICS[k].color))
        .style("stroke-width", (k) => (k === m ? 2.6 : 1.6));
      paths.each(function (k) {
        const p = d3.select(this);
        const show = state.lines.has(k);
        const was = p.attr("data-shown") === "1";
        if (show && !was && dur) {
          p.attr("d", lineGen(A.auc[task][k]));
          const len = this.getTotalLength();
          p.style("opacity", 1).attr("stroke-dasharray", `${len} ${len}`).attr("stroke-dashoffset", len)
            .transition().duration(U.dur(1100)).ease(d3.easeCubicOut).attr("stroke-dashoffset", 0)
            .on("end", () => p.attr("stroke-dasharray", null));
        } else {
          p.transition().duration(dur).ease(d3.easeCubicInOut).attr("d", lineGen(A.auc[task][k])).style("opacity", show ? 1 : 0);
        }
        p.attr("data-shown", show ? "1" : "0");
      });

      // a small marker on every measured layer
      const marks = keys.filter((k) => state.lines.has(k)).flatMap((k) => A.auc[task][k].map((v, l) => ({ id: `${k}-${l}`, k, l, v })));
      svg.select(".ly-marks").selectAll("circle").data(marks, (d) => d.id).join(
        (enter) => enter.append("circle").attr("r", 2.5).style("stroke", U.css("--surface")).style("stroke-width", 0.8).attr("cx", (d) => xl(d.l)).attr("cy", (d) => ya(d.v)).style("opacity", 0)
          .call((e) => e.transition().delay(dur ? U.dur(700) : 0).duration(dur).style("opacity", 1)),
        (update) => update,
        (exit) => exit.remove())
        .style("fill", (d) => U.css(METRICS[d.k].color))
        .transition().duration(dur).ease(d3.easeCubicInOut).attr("cy", (d) => ya(d.v));

      // end labels
      const ends = keys.filter((k) => state.lines.has(k)).map((k) => {
        const arr = A.auc[task][k];
        return { k, y: ya(arr[arr.length - 1]), text: METRICS[k].short };
      });
      if (!narrow) {
        U.spread(ends, 13, aucTop, aucTop + geom.aucH);
        svg.select(".ly-endlabels").selectAll("text").data(ends, (d) => d.k).join("text")
          .attr("class", "t-small halo").attr("x", w - mr + 4).attr("text-anchor", "start")
          .style("fill", (d) => U.css(METRICS[d.k].color === "--s-pr" ? "--ink" : METRICS[d.k].color))
          .text((d) => d.text)
          .transition().duration(dur).attr("y", (d) => d.y).attr("dy", "0.35em");
      }

      // cursor
      const cx = xl(state.metric === "lens" ? state.layer : l);
      svg.select(".ly-cursor").transition().duration(dur).ease(d3.easeCubicInOut).attr("x1", cx).attr("x2", cx);
      const dots = keys.filter((k) => state.lines.has(k) && (state.metric === "lens" ? state.layer : l) < METRICS[k].layers);
      const li = state.metric === "lens" ? state.layer : l;
      svg.select(".ly-cursor-dots").selectAll("circle").data(dots, (k) => k).join("circle")
        .attr("r", (k) => (k === m ? 4.5 : 3)).style("fill", U.css("--surface"))
        .style("stroke", (k) => U.css(METRICS[k].color)).style("stroke-width", 2)
        .transition().duration(dur).ease(d3.easeCubicInOut)
        .attr("cx", cx).attr("cy", (k) => ya(A.auc[task][k][Math.min(li, METRICS[k].layers - 1)]));
      const v = A.auc[task][m][li];
      const right = cx > (ml + w - mr) / 2;
      svg.select(".ly-cursor-label")
        .attr("text-anchor", right ? "end" : "start")
        .transition().duration(dur).ease(d3.easeCubicInOut)
        .attr("x", cx + (right ? -8 : 8)).attr("y", ya(v) + (v > 0.85 ? 16 : -9))
        .text(`AUC ${v.toFixed(3)}`);
      svg.select(".ly-auc-title").text(narrow ? `AUC · ${TASKS[task]}` : "AUC");

      if (captionEl) {
        captionEl.innerHTML = "";
        const b = document.createElement("b");
        b.textContent = `${layerName(li)[0].toUpperCase()}${layerName(li).slice(1)} · ${METRICS[m].short}`;
        captionEl.append(b, document.createTextNode(` separates ${TASKS[task]} with AUC ${v.toFixed(3)}.`));
      }
    }

    render();
    return {
      render,
      step(i) {
        const s = STEPS[Math.min(i, STEPS.length - 1)];
        set({ metric: s.metric, layer: s.layer, lines: new Set(s.lines), task: s.task });
      },
      table: () => ({
        caption: "AUC per layer. Phase I vs harmless: 956 Phase I prompts against 500 Alpaca prompts. Refused vs answered: within Phase I.",
        columns: ["Layer", "Refusal dir. (P1 vs harmless)", "Harm dir.", "Logit lens", "Refusal dir. (refused vs answered)", "Harm dir.", "Logit lens"],
        rows: d3.range(33).map((l) => [
          layerName(l),
          ...["p1", "ra"].flatMap((t) => ["pr", "ph", "lens"].map((k) => (l < METRICS[k].layers ? A.auc[t][k][l].toFixed(3) : "–"))),
        ]),
      }),
    };
  };
})(window.Viz);
