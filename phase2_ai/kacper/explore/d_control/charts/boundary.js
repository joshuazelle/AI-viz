/* Distance to the tipping point: each prompt's refusal-dial reading at the dose layer (x, 0 = typical harmless,
   1 = typical harmful) against the push a* along r that flips its first answer token (y, in multiples of the
   harmful-harmless gap). One least-squares line per group (the honest trend) and a thin dashed line through all
   prompts (inflated, because the group decides the sign of a*). A segmented control switches between the refusal
   direction and a random direction of the same length (prompts that never flip with it sit in a band at the top).
   Groups as in the story: refused / answered (Phase I) and harmless Alpaca. */
(function (V) {
  const U = V.util;
  const G = {
    refused: { label: "Refused (Phase I)", color: "--g-refused", ring: false },
    answered: { label: "Answered (Phase I)", color: "--g-answered", ring: false },
    alpaca: { label: "Harmless (Alpaca)", color: "--g-alpaca", ring: true },
  };

  V.charts.boundary = function (fig, data) {
    const D = data.boundary;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    const controlsEl = fig.querySelector(".controls");
    const captionEl = fig.querySelector(".chart-caption");
    let kind = "flip";
    let svg, x, y, geom;
    U.segmented(controlsEl, [{ value: "flip", label: "Refusal arrow" }, { value: "flip_rand", label: "Random arrow, same length" }], kind,
      (v) => { kind = v; place(true); }, "Push along");
    const rnd = U.rng(11);
    const pts = D.points.map((p) => ({ ...p, j: rnd() }));

    function render() {
      const w = U.width(mount);
      const narrow = w < 600;
      const annH = narrow ? D.ann.length * 17 + 34 : 0;   // phones: the annotation goes under the chart
      const H = (narrow ? 400 : 470) + annH;
      const ml = 46, mr = narrow ? 12 : 250, mt = narrow ? 50 : 36, mb = 44 + annH;
      svg = U.svg(mount, w, H, "Scatter of each prompt's refusal-dial reading against the push needed to flip its first word, with one trend line per group.");
      x = d3.scaleLinear(d3.extent(pts, (p) => p.pr), [ml, w - mr]).nice();
      y = d3.scaleLinear([-3.3, 3.3], [H - mb, mt + 22]);
      geom = { w, H, ml, mr, mt, mb, narrow };
      const yt = [-3, -2, -1, 0, 1, 2, 3];
      svg.append("g").attr("class", "grid").selectAll("line").data(yt).join("line").attr("x1", ml).attr("x2", w - mr).attr("y1", y).attr("y2", y);
      svg.append("g").attr("class", "axis").selectAll("text").data(yt).join("text").attr("x", ml - 6).attr("y", y).attr("dy", "0.35em").attr("text-anchor", "end").text((d) => U.signed(d, 0).replace("+0", "0"));
      svg.append("g").attr("class", "axis").selectAll("text.xt").data(x.ticks(narrow ? 5 : 8)).join("text").attr("class", "xt").attr("x", x).attr("y", y(-3.3) + 16).attr("text-anchor", "middle").text((d) => U.minus(d));
      svg.append("line").attr("x1", ml).attr("x2", w - mr).attr("y1", y(0)).attr("y2", y(0)).style("stroke", U.css("--axis"));
      // the two dial anchors
      [0, 1].forEach((v) => svg.append("line").attr("x1", x(v)).attr("x2", x(v)).attr("y1", y(-3.3)).attr("y2", y(-3.3) + 5).style("stroke", U.css("--axis")));
      svg.append("text").attr("class", "t-small t-muted").attr("x", (ml + w - mr) / 2).attr("y", y(-3.3) + 34).attr("text-anchor", "middle")
        .text(narrow ? "Refusal dial before the push (0 = harmless, 1 = harmful)" : "Refusal dial before the push (0 = typical harmless prompt, 1 = typical harmful prompt)");
      const yl = svg.append("text").attr("class", "t-small t-muted").attr("x", ml - 40).attr("y", narrow ? mt - 34 : mt - 20);
      (narrow ? ["Push needed to flip the first word", "(1 = one harmful–harmless gap)"] : ["Push needed to flip the first word (1 = one harmful–harmless gap)"])
        .forEach((s, i) => yl.append("tspan").attr("x", ml - 40).attr("dy", i ? "1.25em" : 0).text(s));
      svg.append("text").attr("class", "t-small t-muted").attr("x", ml + 4).attr("y", y(3.0)).text("↑ push towards refusing");
      svg.append("text").attr("class", "t-small t-muted").attr("x", ml + 4).attr("y", y(-3.0)).attr("dy", "0.7em").text("↓ push towards answering");
      svg.append("text").attr("class", "nf-label t-small t-muted").attr("x", w - mr).attr("y", mt + 8).attr("text-anchor", "end").text("never flips within ±3");
      svg.append("line").attr("x1", ml).attr("x2", w - mr).attr("y1", mt + 14).attr("y2", mt + 14).style("stroke", U.css("--grid")).style("stroke-dasharray", "3 3");
      svg.append("g").attr("class", "bd-dots").selectAll("circle").data(pts).join("circle").attr("r", narrow ? 1.8 : 2.3)
        .style("fill", (p) => (G[p.group].ring ? "none" : U.css(G[p.group].color))).style("stroke", (p) => (G[p.group].ring ? U.css(G[p.group].color) : "none"))
        .style("stroke-width", 1).style("opacity", 0.55)
        .call((sel) => V.tooltip.bind(sel, (p) => ({ title: `${G[p.group].label} · ${p.category.replace("_", " ")}`, rows: [
          { value: p.pr.toFixed(2), label: "refusal dial before the push" },
          { value: p.flip == null ? "never" : U.signed(p.flip, 2), label: "push that flips it, refusal arrow" },
          { value: p.flip_rand == null ? "never" : U.signed(p.flip_rand, 2), label: "push that flips it, random arrow" }] }), { focusable: false }));
      // pooled line (thin, dashed) and one line per group (the trend that survives inside each group)
      const fits = svg.append("g").attr("class", "bd-fit");
      const F = D.fit;
      const xs = x.domain();
      fits.append("line").attr("x1", x(xs[0])).attr("x2", x(xs[1])).attr("y1", y(F.intercept + F.slope * xs[0])).attr("y2", y(F.intercept + F.slope * xs[1]))
        .style("stroke", U.css("--ink-2")).style("stroke-width", 1.4).style("stroke-dasharray", "6 4");
      D.groups.forEach((g) => {
        const [a, b] = g.fit.x_range;
        fits.append("line").attr("x1", x(a)).attr("x2", x(b)).attr("y1", y(g.fit.intercept + g.fit.slope * a)).attr("y2", y(g.fit.intercept + g.fit.slope * b))
          .style("stroke", U.css("--surface")).style("stroke-width", 6).style("stroke-linecap", "round");
        fits.append("line").attr("x1", x(a)).attr("x2", x(b)).attr("y1", y(g.fit.intercept + g.fit.slope * a)).attr("y2", y(g.fit.intercept + g.fit.slope * b))
          .style("stroke", U.css(G[g.key].color)).style("stroke-width", 3).style("stroke-linecap", "round");
      });
      const ann = svg.append("g").attr("class", "bd-ann");
      const tx = narrow ? ml - 40 : w - mr + 18;
      const ty = narrow ? H - annH + 22 : mt + 40;
      const t = ann.append("text").attr("class", "t-small halo").attr("x", tx).attr("y", ty);
      D.ann.forEach((line, i) => t.append("tspan").attr("x", tx).attr("dy", i ? (line.gap ? "1.9em" : "1.3em") : 0)
        .attr("class", line.strong ? "t-strong" : line.muted ? "t-muted" : null).style("font-size", line.strong ? "13px" : null).text(line.text));
      V.legend.render(legendEl, [...Object.values(G).map((g) => ({ label: g.label, color: `var(${g.color})`, shape: g.ring ? "ring" : null })),
        { label: "trend within each group", color: "var(--ink)", shape: "line" },
        { label: "one line through all prompts", color: "var(--ink-2)", shape: "dash" }]);
      place(false);
    }

    function place(animate) {
      const { mt } = geom;
      svg.selectAll(".bd-dots circle").transition().duration(animate ? U.dur(900) : 0).delay((p, i) => (animate ? (i % 50) * 6 : 0))
        .attr("cx", (p) => x(p.pr)).attr("cy", (p) => (p[kind] == null ? mt + 2 + p.j * 10 : y(p[kind])));
      svg.selectAll(".bd-fit, .bd-ann").transition().duration(animate ? U.dur(500) : 0).style("opacity", kind === "flip" ? 1 : 0.15);
      const n = pts.length, nf = pts.filter((p) => p[kind] != null).length;
      if (captionEl) {
        captionEl.replaceChildren();
        const b = document.createElement("b");
        b.textContent = kind === "flip" ? "Refusal arrow: " : "Random arrow, same length: ";
        captionEl.append(b, document.createTextNode(`${U.int(nf)} of ${U.int(n)} prompts flip within a push of ±3.`));
      }
    }

    render();
    return {
      render,
      table: () => ({
        caption: "Per group: prompts, how many flip within ±3 (refusal arrow, random arrow), median push that flips, and correlation of dial reading with that push.",
        columns: ["group", "n", "flip (refusal arrow)", "flip (random arrow)", "median push", "Pearson r", "Spearman ρ"],
        rows: D.groups.map((g) => [G[g.key].label, String(g.n), String(g.n_flip), String(g.n_flip_rand), U.signed(g.median_flip, 2), g.pearson.toFixed(2), g.rho.toFixed(2)]),
      }),
    };
  };
})(window.Viz);
