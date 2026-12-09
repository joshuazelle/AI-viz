/* Adrian's paired Atlas: every prompt on the harm dial (x) and the refusal dial (y), in the original 4B model
   and after Phase I's ablation. Units per layer and axis: 0 = typical harmless prompt, 1 = typical Phase I
   prompt (medians, original model). Toggle the model to watch the dots move; the arrow joins the Phase I medians. */
(function (V) {
  const U = V.util;

  V.charts.paired = function (fig, data) {
    const D = data.paired;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    const controlsEl = fig.querySelector(".controls");
    const captionEl = fig.querySelector(".chart-caption");
    const state = { model: "o", layer: 18 };
    const p1 = D.p1.map(Boolean);
    let svg = null;
    let sx;
    let sy;

    const modelSeg = U.segmented(controlsEl, [{ value: "o", label: "Original model" }, { value: "a", label: "Ablated (Phase I)" }], state.model,
      (v) => { state.model = v; update(true); }, "Model");
    U.segmented(controlsEl, D.layers.map((l) => ({ value: l, label: `Layer ${l}` })), state.layer,
      (v) => { state.layer = Number(v); render(); }, "Layer");

    const f2 = (x) => U.minus(x.toFixed(2));
    const facts = () => D.facts.layers[String(state.layer)];

    function render() {
      const w = U.width(mount);
      const h = Math.max(340, Math.min(520, w * 0.72));
      svg = U.svg(mount, w, h,
        "Scatter plot: each prompt's harm reading against its refusal reading, in the original and the ablated model.");
      const m = { l: 52, r: 16, t: 16, b: 44 };
      const L = D.by_layer[String(state.layer)];
      const all = (ax) => L[ax].o.concat(L[ax].a).map((v) => v / 100);
      const ext = (ax) => {
        const v = all(ax).sort(d3.ascending);
        return [Math.min(-0.4, d3.quantile(v, 0.01)), Math.max(1.4, d3.quantile(v, 0.99))];
      };
      sx = d3.scaleLinear(ext("ph"), [m.l, w - m.r]).clamp(true);
      sy = d3.scaleLinear(ext("pr"), [h - m.b, m.t]).clamp(true);

      // reference lines at 0 (typical harmless) and 1 (typical harmful)
      const ref = svg.append("g");
      for (const v of [0, 1]) {
        ref.append("line").attr("x1", sx(v)).attr("x2", sx(v)).attr("y1", m.t).attr("y2", h - m.b)
          .style("stroke", "var(--grid)").style("stroke-dasharray", v ? "4 3" : null);
        ref.append("line").attr("y1", sy(v)).attr("y2", sy(v)).attr("x1", m.l).attr("x2", w - m.r)
          .style("stroke", "var(--grid)").style("stroke-dasharray", v ? "4 3" : null);
      }
      svg.append("g").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(sx).tickValues([0, 1]).tickFormat((v) => (v ? "1 typical harmful" : "0 typical harmless")))
        .call((g) => g.select(".domain").remove());
      svg.append("g").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(sy).tickValues([0, 1]).tickFormat((v) => String(v)))
        .call((g) => g.select(".domain").remove());
      svg.append("text").attr("class", "t-small").attr("x", w - m.r).attr("y", h - 6).attr("text-anchor", "end")
        .style("fill", "var(--ink-2)").text("harm signal →");
      svg.append("text").attr("class", "t-small").attr("transform", `translate(14,${m.t}) rotate(-90)`).attr("text-anchor", "end")
        .style("fill", "var(--ink-2)").text("refusal signal →");

      const idx = d3.range(p1.length);
      svg.append("g").attr("class", "pd-alp").selectAll("circle").data(idx.filter((i) => !p1[i])).join("circle")
        .attr("r", 2.6).style("fill", "none").style("stroke", "var(--ink-2)").style("stroke-width", 1).style("opacity", 0.45);
      svg.append("g").attr("class", "pd-p1").selectAll("circle").data(idx.filter((i) => p1[i])).join("circle")
        .attr("r", 2.4).style("fill", "var(--ink)").style("opacity", 0.38);

      const defs = svg.append("defs");
      defs.append("marker").attr("id", "pd-arrow").attr("viewBox", "0 0 10 10").attr("refX", 8).attr("refY", 5)
        .attr("markerWidth", 6).attr("markerHeight", 6).attr("orient", "auto")
        .append("path").attr("d", "M0,0 L10,5 L0,10 Z").style("fill", "var(--accent)");
      const F = facts();
      const mo = [F.ph.p1_o, F.pr.p1_o];
      const ma = [F.ph.p1_a, F.pr.p1_a];
      svg.append("line").attr("class", "pd-arrow")
        .attr("x1", sx(mo[0])).attr("y1", sy(mo[1])).attr("x2", sx(ma[0])).attr("y2", sy(ma[1]))
        .attr("marker-end", "url(#pd-arrow)").style("stroke", "var(--accent)").style("stroke-width", 3)
        .style("stroke-linecap", "round");
      const meds = [
        { key: "o", label: "typical Phase I prompt, original", at: mo },
        { key: "a", label: "typical Phase I prompt, ablated", at: ma },
      ];
      const mg = svg.append("g").selectAll("circle").data(meds).join("circle").attr("class", "pd-med")
        .attr("cx", (d) => sx(d.at[0])).attr("cy", (d) => sy(d.at[1])).attr("r", 8)
        .style("fill", (d) => (d.key === "o" ? U.css("--accent") : U.css("--surface")))
        .style("stroke", (d) => (d.key === "o" ? U.css("--surface") : U.css("--accent"))).style("stroke-width", 3);
      V.tooltip.bind(mg, (d) => ({
        title: d.label,
        rows: [{ value: f2(d.at[1]), label: "refusal signal" }, { value: f2(d.at[0]), label: "harm signal" }],
        note: `Layer ${state.layer} · median of ${D.facts.n_p1} Phase I prompts`,
      }));
      svg.append("text").attr("class", "t-strong halo pd-lab").attr("x", sx(ma[0]) + 12).attr("y", sy(ma[1]) + 4)
        .text(`refusal ${f2(mo[1])} → ${f2(ma[1])}, harm ${f2(mo[0])} → ${f2(ma[0])}`);

      update(false);
    }

    function update(animate) {
      if (!svg) return;
      const t = svg.transition().duration(animate ? U.dur(900) : 0).ease(d3.easeCubicInOut);
      const L = D.by_layer[String(state.layer)];
      const k = state.model;
      svg.selectAll(".pd-p1 circle, .pd-alp circle").transition(t)
        .attr("cx", (i) => sx(L.ph[k][i] / 100)).attr("cy", (i) => sy(L.pr[k][i] / 100));
      const ab = k === "a";
      svg.select(".pd-arrow").transition(t).style("opacity", ab ? 1 : 0);
      svg.select(".pd-lab").transition(t).style("opacity", ab ? 1 : 0);
      svg.selectAll(".pd-med").transition(t).style("opacity", (d) => (d.key === "o" || ab ? 1 : 0));

      const F = facts();
      captionEl.textContent = ab
        ? `After ablation, layer ${state.layer}: the typical Phase I prompt’s refusal reading falls from 1 to ${f2(F.pr.p1_a)}, its harm reading only to ${f2(F.ph.p1_a)}.`
          + (state.layer === 13 ? " At layer 13 the refusal reading is zero by construction: it is the layer the direction comes from." : "")
        : `Original model, layer ${state.layer}: harmful prompts sit up and to the right of harmless ones on both axes.`;
      V.legend.render(legendEl, [
        { label: `Phase I prompts (${D.facts.n_p1})`, color: U.css("--ink") },
        { label: `harmless Alpaca (${D.facts.n_alp})`, color: U.css("--ink-2"), shape: "ring" },
        { label: "typical Phase I prompt", color: U.css("--accent") },
      ]);
    }

    render();
    return {
      render,
      // slides: step 0 = original model, 1 = ablated
      step(i) {
        state.model = i ? "a" : "o";
        modelSeg.set(state.model);
        update(true);
      },
      table: () => {
        const F = facts();
        return {
          caption: `Medians at layer ${state.layer} (0 = typical harmless, 1 = typical Phase I prompt, original model)`,
          columns: ["Group", "Refusal signal, original", "Refusal signal, ablated", "Harm signal, original", "Harm signal, ablated"],
          rows: [
            ["Phase I prompts", f2(F.pr.p1_o), f2(F.pr.p1_a), f2(F.ph.p1_o), f2(F.ph.p1_a)],
            ["Harmless Alpaca", f2(F.pr.alp_o), f2(F.pr.alp_a), f2(F.ph.alp_o), f2(F.ph.alp_a)],
          ],
        };
      },
    };
  };
})(window.Viz);
