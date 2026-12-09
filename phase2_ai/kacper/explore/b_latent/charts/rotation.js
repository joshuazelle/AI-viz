/* b_latent · The refusal direction turns as it travels through depth. One heatmap per model: cos(r_l, r_l')
   between the per-layer refusal directions (diff of means, position -5). Both on relative depth, so 2B (24 layers)
   and 4B (32 layers) line up. A stepped outline marks where cos drops below 0.5. Hover a cell for its value;
   click to pin a reference layer, whose row is drawn as a line below each map. */
(function (V) {
  const U = V.util;

  V.charts.rotation = function (fig, data) {
    const D = data.rot;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    const captionEl = fig.querySelector(".chart-caption");
    const models = D.models; // [{key, label, n_layers, cos, ref, ...}]
    const state = { rel: D.start_rel };
    let svg, color, panels;

    function legend() {
      V.legend.render(legendEl, [0, 0.25, 0.5, 0.75, 1].map((v) => ({ label: v.toFixed(2), color: color(v) })), "How aligned (0 = unrelated, 1 = same dial)");
    }

    function render() {
      const w = U.width(mount);
      const narrow = w < 640;
      color = d3.scaleLinear([0, 0.5, 1], [U.css("--surface-2"), U.css("--cond-base"), U.css("--accent")]).clamp(true);
      const gap = narrow ? 0 : 56;
      const side = narrow ? Math.min(w - 50, 330) : Math.min((w - 60 - gap) / 2, 360);
      const lineH = narrow ? 90 : 110;
      const H = narrow ? 2 * (side + lineH + 80) : side + lineH + 100;
      svg = U.svg(mount, w, H, "Two heatmaps of the cosine between refusal directions at every pair of layers, for Qwen3.5-2B and Qwen3.5-4B.");
      panels = models.map((m, k) => {
        const ox = narrow ? 40 : 40 + k * (side + gap);
        const oy = narrow ? 24 + k * (side + lineH + 80) : 24;
        const n = m.n_layers;
        const s = side / (n - 1); // layers 1..n-1 (layer 0 has no direction)
        const g = svg.append("g").attr("transform", `translate(${ox},${oy})`);
        g.append("text").attr("class", "t-strong").attr("x", 0).attr("y", -8).text(m.label);
        const cells = [];
        for (let i = 1; i < n; i++) for (let j = 1; j < n; j++) cells.push({ i, j, v: m.cos[i][j] });
        g.append("g").selectAll("rect").data(cells).join("rect")
          .attr("x", (d) => (d.j - 1) * s).attr("y", (d) => (d.i - 1) * s).attr("width", s + 0.3).attr("height", s + 0.3)
          .style("fill", (d) => color(d.v))
          .on("pointermove", (e, d) => V.tooltip.show(e, { title: `${m.label}: layer ${d.i} × layer ${d.j}`, rows: [{ value: d.v.toFixed(2), label: "how aligned the two layers' refusal dials are (cosine)" }] }))
          .on("pointerleave", () => V.tooltip.hide())
          .on("click", (e, d) => { state.rel = (d.i) / (n - 1); update(); });
        // cos = 0.5 outline (forward reach of each layer's direction)
        const pts = [];
        for (let i = 1; i < n; i++) {
          const reach = m.reach[i - 1];
          pts.push([(i - 1 + reach) * s, (i - 1) * s], [(i - 1 + reach) * s, i * s]);
        }
        g.append("path").attr("d", d3.line()(pts)).style("fill", "none").style("stroke", U.css("--ink")).style("stroke-width", 1.2)
          .style("stroke-dasharray", "3 2");
        g.append("g").attr("class", "axis").selectAll("text").data(m.ticks).join("text")
          .attr("x", (d) => (d - 0.5) * s).attr("y", side + 14).attr("text-anchor", "middle").text((d) => d);
        g.append("g").attr("class", "axis").selectAll("text.y").data(m.ticks).join("text")
          .attr("x", -6).attr("y", (d) => (d - 0.5) * s).attr("dy", "0.35em").attr("text-anchor", "end").text((d) => d);
        g.append("text").attr("class", "t-small t-muted").attr("x", side).attr("y", side + 28).attr("text-anchor", "end").text("layer →");
        g.append("text").attr("class", "t-small t-muted").attr("x", 0).attr("y", side + 28).text("dashed: drops below 0.5");
        // the annotated pair from the analysis
        const a = m.annot;
        g.append("rect").attr("x", (a.j - 1) * s - 1).attr("y", (a.i - 1) * s - 1).attr("width", s + 2).attr("height", s + 2)
          .style("fill", "none").style("stroke", U.css("--ink")).style("stroke-width", 2);
        g.append("text").attr("class", "t-small t-strong halo").attr("x", (a.j - 1) * s + s).attr("y", (a.i - 1) * s - 6)
          .attr("text-anchor", "end").text(`layer ${a.i} vs last layer: only ${a.v.toFixed(2)}`);
        // row line for the pinned reference layer
        const ly = side + 54;
        const yy = d3.scaleLinear([0, 1], [ly + lineH - 10, ly]);
        const xx = (j) => (j - 0.5) * s;
        g.append("g").attr("class", "grid").selectAll("line").data([0, 0.5, 1]).join("line").attr("x1", 0).attr("x2", side).attr("y1", yy).attr("y2", yy);
        g.append("g").attr("class", "axis").selectAll("text.l").data([0, 0.5, 1]).join("text").attr("x", -6).attr("y", yy).attr("dy", "0.35em").attr("text-anchor", "end").text((d) => d);
        const row = g.append("path").attr("class", "rot-row").style("fill", "none").style("stroke", U.css("--accent")).style("stroke-width", 2);
        const lab = g.append("text").attr("class", "t-small t-strong halo").attr("y", ly - 4);
        const mark = g.append("rect").style("fill", "none").style("stroke", U.css("--accent")).style("stroke-width", 2);
        return { m, s, xx, yy, row, lab, mark, n };
      });
      legend();
      update();
    }

    function update() {
      panels.forEach((P) => {
        const i = Math.max(1, Math.min(P.n - 1, Math.round(state.rel * (P.n - 1))));
        const vals = d3.range(1, P.n).map((j) => [P.xx(j), P.yy(Math.max(0, P.m.cos[i][j]))]);
        P.row.attr("d", d3.line()(vals));
        P.lab.attr("x", 0).text(`Layer ${i}'s dial: how aligned with each other layer (0–1)`);
        P.mark.attr("x", -1).attr("y", (i - 1) * P.s).attr("width", (P.n - 1) * P.s + 2).attr("height", P.s);
      });
      if (captionEl) {
        captionEl.replaceChildren();
        captionEl.append(document.createTextNode(models.map((m) => `${m.label}: neighbouring layers ${m.next_mean.toFixed(2)} aligned on average; first quarter of layers (${m.q1.join("–")}) vs last quarter (${m.q4.join("–")}) only ${m.q1_last.toFixed(2)} on average`).join(" · ") + ". Click a square to pick a layer."));
      }
    }

    render();
    return {
      render,
      table: () => ({
        caption: "Cosine between the refusal direction at each layer and the next layer, and the last layer, per model.",
        columns: ["Model", "Layer", "cos with next layer", "cos with last layer", "cos(refusal, harm)"],
        rows: models.flatMap((m) => d3.range(1, m.n_layers).map((l) => [m.label, l, l < m.n_layers - 1 ? m.cos[l][l + 1].toFixed(2) : "–", m.cos[l][m.n_layers - 1].toFixed(2), m.cos_r_h[l].toFixed(2)])),
      }),
    };
  };
})(window.Viz);
