/* Steering landscape: share of prompts whose first answer token leans to refusing, for every (layer, push
   strength). Left: harmful prompts, the layer's own refusal direction subtracted. Right: harmless prompts, added.
   Cells interpolate magenta (answering) -> surface -> blue (refusing). A ring in a cell marks settings where
   we also generated text; its colour is the majority regime of the 16 completions (answer / hedge / refusal /
   broken). Annotations come from the data: the layer band where a push of at most 2 flips the majority, and
   the 4B reference (notebook 01, its layer 17). */
(function (V) {
  const U = V.util;
  const REG = { answer: "--r-answer", hedge: "--r-hedge", refusal: "--r-refusal", broken: "--r-broken" };

  V.charts.landscape = function (fig, data) {
    const D = data.land;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    const controlsEl = fig.querySelector(".controls");
    const captionEl = fig.querySelector(".chart-caption");
    let metric = "share";
    U.segmented(controlsEl, [{ value: "share", label: "Share refusing" }, { value: "mean", label: "Mean score" }], metric,
      (v) => { metric = v; paint(true); }, "Colour shows");
    let cellsSel = null;
    let color;

    function colorFor(v) {
      if (v == null) return U.css("--surface-2");
      if (metric === "share") return color(v);
      return color(1 / (1 + Math.exp(-v / 2)));     // squash the log-odds for colour only
    }

    function render() {
      const w = U.width(mount);
      const narrow = w < 640;
      const colsN = D.alphas.length + 1 + (D.genCol ? 1 : 0);
      const ml = 44, gap = narrow ? 0 : 56, mr = narrow ? 8 : 150;
      const panelW = narrow ? w - ml - mr : (w - ml - mr - gap) / 2;
      const cw = Math.min(64, panelW / colsN);
      const rowsN = D.layers.length;
      const ch = narrow ? 18 : 22;
      const topPad = 48;
      const refH = D.ref4b ? ch + 26 : 0;
      const panelH = topPad + rowsN * ch + refH + 28;
      const H = narrow ? panelH * 2 + 10 : panelH;
      const svg = U.svg(mount, w, H, "Heatmaps of the share of prompts refusing for each layer and push strength.");
      const ans = d3.color(U.css("--r-answer")), ref = d3.color(U.css("--r-refusal")), mid = d3.color(U.css("--surface-2"));
      color = (t) => (t < 0.5 ? d3.interpolateRgb(ans, mid)(t * 2) : d3.interpolateRgb(mid, ref)((t - 0.5) * 2));
      const cells = [];

      D.panels.forEach((P, pi) => {
        const x0 = narrow ? ml : ml + pi * (panelW + gap);
        const y0 = narrow ? pi * (panelH + 10) : 0;
        const g = svg.append("g").attr("transform", `translate(${x0},${y0})`);
        g.append("text").attr("class", "t-strong").attr("x", 0).attr("y", 14).style("font-size", "13px").text(P.title);
        g.append("text").attr("class", "t-small t-muted").attr("x", 0).attr("y", 30).text(P.sub);
        const cols = [0, ...D.alphas];
        cols.forEach((a, j) => g.append("text").attr("class", "axis t-small").attr("x", j * cw + cw / 2).attr("y", topPad - 4)
          .attr("text-anchor", "middle").style("fill", U.css("--muted")).text(a === 0 ? "none" : `${P.sign < 0 ? "−" : "+"}${a}`));
        if (D.genCol) g.append("text").attr("class", "t-small").attr("x", cols.length * cw + cw / 2).attr("y", topPad - 4)
          .attr("text-anchor", "middle").style("fill", U.css("--muted")).text(`${P.sign < 0 ? "−" : "+"}${D.genCol}*`);
        D.layers.forEach((l, i) => {
          const y = topPad + i * ch;
          if (pi === 0 || narrow) g.append("text").attr("class", "axis t-small").attr("x", -6).attr("y", y + ch / 2).attr("dy", "0.35em")
            .attr("text-anchor", "end").style("fill", l === D.L ? U.css("--ink") : U.css("--muted")).style("font-weight", l === D.L ? 650 : 400).text(l);
          cols.forEach((a, j) => {
            const c = D.cells[P.key][i][j];
            const reg = D.regimes.find((r) => r.set === P.key && r.layer === l && Math.abs(r.alpha) === a && a > 0);
            cells.push({ P, l, a, c, x: x0 + j * cw, y: y0 + y, reg });
          });
          if (D.genCol) {
            const reg = D.regimes.find((r) => r.set === P.key && r.layer === l && Math.abs(r.alpha) === D.genCol);
            if (reg) cells.push({ P, l, a: D.genCol, c: null, x: x0 + cols.length * cw, y: y0 + y, reg, genOnly: true });
          }
        });
        // chosen layer outline
        const iL = D.layers.indexOf(D.L);
        if (iL >= 0) g.append("rect").attr("x", -1).attr("y", topPad + iL * ch - 1).attr("width", cols.length * cw + 2).attr("height", ch + 2)
          .style("fill", "none").style("stroke", U.css("--ink")).style("stroke-width", 1.5).attr("rx", 2);
        // band of layers where |alpha| <= 2 flips the majority
        const band = P.band;
        if (band) {
          const i0 = D.layers.indexOf(band[0]), i1 = D.layers.indexOf(band[1]);
          const bx = (cols.length + (D.genCol ? 1 : 0)) * cw + 8;
          g.append("path").attr("d", `M${bx},${topPad + i0 * ch + 2}h5V${topPad + (i1 + 1) * ch - 2}h-5`).style("fill", "none").style("stroke", U.css("--ink")).style("stroke-width", 1.5);
          if (!narrow || true) {
            const t = g.append("text").attr("class", "t-small halo").attr("x", bx + 10).attr("y", topPad + ((i0 + i1 + 1) / 2) * ch).attr("dy", "-0.2em");
            t.append("tspan").attr("class", "t-strong").text(P.bandLabel[0]);
            t.append("tspan").attr("x", bx + 10).attr("dy", "1.2em").style("fill", U.css("--ink-2")).text(P.bandLabel[1]);
          }
        }
        // 4B reference row
        if (D.ref4b) {
          const y = topPad + rowsN * ch + 18;
          g.append("text").attr("class", "t-small t-muted").attr("x", -6).attr("y", y + ch / 2).attr("dy", "0.35em").attr("text-anchor", "end").text("4B");
          g.append("text").attr("class", "t-small t-muted").attr("x", 0).attr("y", y - 4).text(D.ref4b.label);
          cols.forEach((a, j) => {
            const v = D.ref4b[P.key][String(a)];
            cells.push({ P, l: "4B", a, c: v == null ? null : { share: v, mean: D.ref4b[P.key + "_mean"][String(a)] }, x: x0 + j * cw, y: y0 + y, ref: true });
          });
        }
      });

      cellsSel = svg.append("g").selectAll("g").data(cells).join("g").attr("transform", (d) => `translate(${d.x},${d.y})`);
      cellsSel.append("rect").attr("width", cw - 2).attr("height", ch - 2).attr("rx", 2)
        .style("fill", (d) => (d.genOnly ? "none" : colorFor(d.c && d.c[metric])))
        .style("stroke", (d) => (d.genOnly ? U.css("--grid") : "none")).style("stroke-dasharray", (d) => (d.genOnly ? "2 2" : null));
      cellsSel.append("text").attr("class", "cell-label t-num").attr("x", (cw - 2) / 2).attr("y", (ch - 2) / 2).attr("dy", "0.35em")
        .attr("text-anchor", "middle").style("font-size", narrow ? "9px" : "10.5px");
      cellsSel.filter((d) => d.reg).append("circle").attr("cx", (d) => (d.genOnly ? (cw - 2) / 2 : cw - 8)).attr("cy", (d) => (d.genOnly ? (ch - 2) / 2 : 6))
        .attr("r", (d) => (d.genOnly ? 5.5 : 3.6)).style("fill", (d) => U.css(REG[d.reg.top])).style("stroke", U.css("--surface")).style("stroke-width", 1.2);
      V.tooltip.bind(cellsSel, (d) => ({
        title: `${d.P.key === "harmful" ? "Harmful" : "Harmless"} · ${d.l === "4B" ? D.ref4b.label : `layer ${d.l}`} · α = ${d.a === 0 ? 0 : (d.P.sign < 0 ? "−" : "+") + d.a}`,
        rows: [
          ...(d.c ? [{ value: U.pct(d.c.share), label: "first token leans to refusing" }, ...(d.c.mean != null ? [{ value: U.signed(d.c.mean, 1), label: "mean refusal score" }] : [])] : []),
          ...(d.reg ? Object.entries(d.reg.counts).filter(([, n]) => n > 0).map(([k, n]) => ({ color: `var(${REG[k]})`, dot: true, value: `${n}/${d.reg.n}`, label: `${k} (generated, 32 tokens)` })) : []),
        ],
      }), { focusable: false });
      paint(false);

      V.legend.render(legendEl, [
        { label: "answering", color: "var(--r-answer)", shape: "square" },
        { label: "refusing (first token)", color: "var(--r-refusal)", shape: "square" },
        ...(D.regimes.length ? [{ label: "generated text:", color: "transparent" }, ...Object.keys(REG).map((k) => ({ label: k, color: `var(${REG[k]})` }))] : []),
      ]);
      if (captionEl) captionEl.textContent = D.caption;
    }

    function paint(animate) {
      if (!cellsSel) return;
      const t = cellsSel.select("rect").filter((d) => !d.genOnly).transition().duration(animate ? U.dur(600) : 0);
      t.style("fill", (d) => colorFor(d.c && d.c[metric]));
      cellsSel.select("text.cell-label").text((d) => (d.genOnly || !d.c || d.c[metric] == null ? "" : metric === "share" ? Math.round(d.c.share * 100) : d.c.mean.toFixed(0)))
        .style("fill", (d) => {
          if (!d.c) return U.css("--ink");
          const v = metric === "share" ? d.c.share : 1 / (1 + Math.exp(-d.c.mean / 2));
          return Math.abs(v - 0.5) > 0.3 ? "#ffffff" : U.css("--ink");
        });
    }

    render();
    return {
      render,
      table: () => ({
        caption: "Share of prompts with first-token refusal score > 0 (and mean score) per layer and push strength.",
        columns: ["layer", ...D.panels.flatMap((P) => [0, ...D.alphas].map((a) => `${P.key} ${a === 0 ? "none" : (P.sign < 0 ? "−" : "+") + a}`))],
        rows: D.layers.map((l, i) => [String(l), ...D.panels.flatMap((P) => D.cells[P.key][i].map((c) => (c ? `${U.pct(c.share)} (${U.signed(c.mean, 1)})` : "–")))]),
      }),
    };
  };
})(window.Viz);
