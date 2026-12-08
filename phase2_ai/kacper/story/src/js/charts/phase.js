/* Chapter 6 (only with notebook 02's phase_grid.csv): phase diagram of steering. Rows: clamped layer (or all
   layers), columns: strength; each cell shows the most common kind of answer, paler when mixed. Scroll steps
   switch knob / prompt group and highlight regions; the controls let the reader switch freely. */
(function (V) {
  const U = V.util;
  const REG = [
    { key: "answer", color: "--r-answer" },
    { key: "hedge", color: "--r-hedge" },
    { key: "refusal", color: "--r-refusal" },
    { key: "broken", color: "--r-broken" },
  ];

  V.charts.phase = function (fig, data) {
    const P = data.nb2.phase;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    const controlsEl = fig.querySelector(".controls");
    const captionEl = fig.querySelector(".chart-caption");
    const state = { knob: "clamp", set: "harmful", hl: { rows: [-1] } };
    let svg = null;

    const segK = U.segmented(controlsEl, [{ value: "clamp", label: "Clamp" }, { value: "add", label: "Addition" }], state.knob,
      (v) => { state.knob = v; state.hl = null; draw(true); }, "Knob");
    const segS = U.segmented(controlsEl, [{ value: "harmful", label: "Harmful prompts" }, { value: "harmless", label: "Harmless prompts" }], state.set,
      (v) => { state.set = v; state.hl = null; draw(true); }, "Prompt group");

    // layer where single-layer clamping yields the most refusals (both groups, all strengths)
    const byLayer = d3.rollup(P.cells.filter((c) => c.k === "clamp" && c.l >= 0), (cs) => d3.sum(cs, (c) => c.c[2]) / d3.sum(cs, (c) => d3.sum(c.c)), (c) => c.l);
    const peak = byLayer.size ? d3.greatest(byLayer, (d) => d[1])[0] : null;
    const maxX = d3.max(P.cells, (c) => Math.abs(c.x));
    const STEPS = [
      { knob: "clamp", set: "harmful", hl: { rows: [-1] } },
      { knob: "clamp", set: "harmless", hl: { rows: [-1] } },
      { knob: "clamp", set: "harmless", hl: peak == null ? null : { rows: [peak - 2, peak, peak + 2] } },
      { knob: "add", set: "harmless", hl: { cols: (x) => Math.abs(x) >= maxX / 2 } },
    ];

    function cellsFor() {
      return P.cells.filter((c) => c.k === state.knob && c.s === state.set);
    }

    function render() {
      svg = U.svg(mount, U.width(mount), 10, "Phase diagram of steering: the most common kind of answer for each layer and strength.");
      draw(false);
    }

    function draw(animate) {
      const w = U.width(mount);
      const narrow = w < 560;
      const cells = cellsFor();
      const rows = [...new Set(cells.map((c) => c.l))].sort((a, b) => a - b);
      const cols = [...new Set(cells.map((c) => c.x))].sort((a, b) => a - b);
      const ml = narrow ? 34 : 64;
      const mt = 22;
      const avail = Math.max(narrow ? 200 : 240, Math.min(U.availHeight(mount, 520), 560));
      const rh = Math.max(10, Math.min(24, (avail - mt - 30) / rows.length));
      const H = mt + rows.length * rh + 30;
      const cw = (w - ml - 8) / cols.length;
      svg.attr("width", w).attr("height", H).attr("viewBox", `0 0 ${w} ${H}`);
      const dur = animate ? U.dur(500) : 0;

      const ry = (l) => mt + rows.indexOf(l) * rh;
      const cx = (x) => ml + cols.indexOf(x) * cw;
      const inHl = (c) => {
        const h = state.hl;
        if (!h) return true;
        if (h.rows) return h.rows.includes(c.l);
        if (h.cols) return h.cols(c.x);
        return true;
      };
      const top = (c) => {
        const n = d3.sum(c.c);
        const k = d3.maxIndex(c.c);
        return { k, share: n ? c.c[k] / n : 0, n };
      };

      const sel = svg.selectAll("g.ph-cell").data(cells, (c) => `${c.l}|${c.x}`);
      sel.exit().remove();
      const en = sel.enter().append("g").attr("class", "ph-cell");
      en.append("rect").attr("rx", 2);
      en.append("text").attr("class", "t-small t-num").attr("text-anchor", "middle").attr("dy", "0.35em");
      const all = en.merge(sel);
      // colour strength = how clear the majority is: the regime colour mixed into the background, so it works
      // the same way in light and dark mode; the label picks dark or light ink from the mixed fill
      const surface = U.css("--surface");
      const fillOf = (c) => d3.interpolateRgb(surface, U.css(REG[top(c).k].color))(0.25 + 0.75 * top(c).share);
      const inkOn = (fill) => (d3.lab(fill).l > 58 ? "#1a1a19" : "#fcfcfb");
      all.transition().duration(dur).style("opacity", (c) => (inHl(c) ? 1 : 0.45));
      all.select("rect")
        .attr("x", (c) => cx(c.x) + 1).attr("y", (c) => ry(c.l) + 1).attr("width", Math.max(1, cw - 2)).attr("height", Math.max(1, rh - 2))
        .transition().duration(dur)
        .style("fill", fillOf);
      all.select("text")
        .attr("x", (c) => cx(c.x) + cw / 2).attr("y", (c) => ry(c.l) + rh / 2)
        .style("fill", (c) => inkOn(fillOf(c)))
        .style("font-size", "10px")
        .text((c) => (cw >= 30 && rh >= 14 ? U.pct(top(c).share) : ""));
      V.tooltip.bind(all.select("rect"), (c) => ({
        title: `${c.l === -1 ? "all layers" : `layer ${c.l}`} · ${state.knob === "clamp" ? "t" : "α"} = ${U.minus(c.x)}`,
        rows: REG.map((r, k) => ({ value: `${c.c[k]}`, label: r.key, color: `var(${r.color})`, dot: true })),
        note: `${d3.sum(c.c)} ${state.set} prompts`,
      }), { focusable: false });

      svg.selectAll(".ph-axis").remove();
      const ax = svg.append("g").attr("class", "ph-axis axis");
      ax.selectAll("text.r").data(rows.filter((l, i) => rh >= 14 || i % 2 === 0)).join("text").attr("class", "r")
        .attr("x", ml - 6).attr("y", (l) => ry(l) + rh / 2).attr("dy", "0.35em").attr("text-anchor", "end")
        .text((l) => (l === -1 ? "all" : l));
      ax.selectAll("text.c").data(cols).join("text").attr("class", "c")
        .attr("x", (x) => cx(x) + cw / 2).attr("y", mt + rows.length * rh + 14).attr("text-anchor", "middle").text((x) => U.minus(x));
      ax.append("text").attr("class", "t-small t-muted").attr("x", ml - 6).attr("y", mt - 8).attr("text-anchor", "end").text("layer");
      ax.append("text").attr("class", "t-small t-muted").attr("x", w - 8).attr("y", mt - 8).attr("text-anchor", "end")
        .text(`${state.knob === "clamp" ? "clamp value t" : "added α (gaps)"}${narrow ? "" : ", columns not to scale"} →`);

      segK.set(state.knob);
      segS.set(state.set);
      if (captionEl) {
        const n = P.n[state.set];
        const tot = d3.sum(cells, (c) => d3.sum(c.c));
        const shares = REG.map((r, k) => d3.sum(cells, (c) => c.c[k]) / (tot || 1));
        captionEl.replaceChildren();
        const b = document.createElement("b");
        b.textContent = `${state.knob === "clamp" ? "Clamp" : "Addition"}, ${n} ${state.set} prompts: `;
        captionEl.append(b, document.createTextNode(REG.map((r, k) => `${U.pct(shares[k])} ${r.key}`).join(" · ") + " over the whole grid."));
      }
    }

    V.legend.render(legendEl, REG.map((r) => ({ label: r.key, color: `var(${r.color})`, shape: "square" })));
    render();
    return {
      render,
      step(i) {
        const s = STEPS[Math.min(i, STEPS.length - 1)];
        Object.assign(state, s);
        draw(true);
      },
      table: () => {
        const cells = cellsFor();
        return {
          caption: `${state.knob === "clamp" ? "Clamp" : "Addition"}, ${state.set} prompts: answers per kind (answer / hedge / refusal / broken).`,
          columns: ["Layer", "Strength", "Answer", "Hedge", "Refusal", "Broken"],
          rows: cells.map((c) => [c.l === -1 ? "all" : String(c.l), U.minus(c.x), ...c.c.map(String)]),
        };
      },
    };
  };
})(window.Viz);
