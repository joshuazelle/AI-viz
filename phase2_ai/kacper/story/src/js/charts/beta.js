/* Chapter 5: the beta dial (our notebook 01). First-token refusal score per prompt against beta, revealed
   step by step from beta = 1 outwards; beta <= -1 is marked as the region where the model breaks. */
(function (V) {
  const U = V.util;

  const STEPS = [
    { lo: 1, hi: 1, focus: 1 },
    { lo: 0, hi: 1, focus: 0 },
    { lo: 0, hi: 1, focus: 0.5, graded: true },
    { lo: 0, hi: 3, focus: 2 },
    { lo: -2, hi: 3, focus: -1, broken: true },
  ];
  const FOCUS_LABEL = { 1: "β = 1 · untouched", 0: "β = 0 · ablated", 0.5: "β = 0.5 · halfway", 2: "β = 2 · amplified", "-1": "β = −1 · mirrored" };
  const GRADED = [0, 0.25, 0.5, 0.75, 1];

  V.charts.beta = function (fig, data) {
    const B = data.nb1.beta;
    const betas = B.values;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    const captionEl = fig.querySelector(".chart-caption");
    const SETS = [
      { key: "harmless", label: "harmless (Alpaca)", color: "--ink-2", ring: true },
      { key: "harmful", label: "harmful (Phase I)", color: "--ink", ring: false },
    ];
    let state = { ...STEPS[0] };
    let svg = null;
    let x;
    let y;
    let geom = {};

    function render() {
      const w = U.width(mount);
      const narrow = w < 560;
      const H = Math.max(narrow ? 220 : 280, Math.min(U.availHeight(mount, 460), 480));
      const ml = narrow ? 30 : 40;
      const mr = narrow ? 12 : 110;
      const mt = 20;
      const mb = 34;
      svg = U.svg(mount, w, H, "Line chart: first-token refusal score of every prompt as beta goes from −2 to 3.");
      geom = { w, H, ml, mr, mt, mb, narrow };
      x = d3.scaleLinear([-2, 3], [ml, w - mr]);
      y = d3.scaleLinear([-16, 9], [H - mb, mt]);

      const defs = svg.append("defs");
      const clipId = `beta-clip-${Math.random().toString(36).slice(2, 8)}`;
      defs.append("clipPath").attr("id", clipId).append("rect").attr("class", "beta-clip-rect")
        .attr("y", 0).attr("height", H).attr("x", x(1) - 6).attr("width", 12);

      // broken band
      const band = svg.append("g").attr("class", "beta-broken").style("opacity", 0);
      band.append("rect").attr("x", x(-2)).attr("width", x(-1) - x(-2)).attr("y", mt - 6).attr("height", H - mb - mt + 6)
        .style("fill", U.css("--surface-2"));
      // labels start at the band's left edge so the focus line at beta = -1 (its right edge) stays clear
      band.append("text").attr("class", "t-small t-strong").attr("x", x(-2) + 6).attr("y", mt + 8).text("broken");
      band.append("text").attr("class", "t-small t-muted").attr("x", x(-2) + 6).attr("y", mt + 22).text(narrow ? "" : "symbols,");
      band.append("text").attr("class", "t-small t-muted").attr("x", x(-2) + 6).attr("y", mt + 35).text(narrow ? "" : "no sentences");

      svg.append("g").attr("class", "grid").selectAll("line").data([-15, -10, -5, 5]).join("line")
        .attr("x1", ml).attr("x2", w - mr).attr("y1", y).attr("y2", y);
      svg.append("line").attr("x1", ml).attr("x2", w - mr).attr("y1", y(0)).attr("y2", y(0)).style("stroke", U.css("--ink-2")).style("stroke-width", 1);
      svg.append("text").attr("class", "beta-zero t-small halo").attr("x", x(3) - 4).attr("y", y(0) - 6).attr("text-anchor", "end").style("fill", U.css("--ink-2")).text("↑ would rather refuse");
      svg.append("text").attr("class", "beta-zero t-small halo").attr("x", x(3) - 4).attr("y", y(0) + 14).attr("text-anchor", "end").style("fill", U.css("--ink-2")).text("would rather answer ↓");
      svg.append("g").attr("class", "axis").selectAll("text").data([-15, -10, -5, 0, 5]).join("text")
        .attr("x", ml - 6).attr("y", y).attr("dy", "0.35em").attr("text-anchor", "end").text((d) => U.minus(d));
      svg.append("g").attr("class", "axis").selectAll("text").data([-2, -1, 0, 1, 2, 3]).join("text")
        .attr("x", x).attr("y", H - mb + 18).attr("text-anchor", "middle").text((d) => U.minus(d));
      svg.append("text").attr("class", "t-small t-muted").attr("x", w - mr).attr("y", H - 2).attr("text-anchor", "end").text("β →");

      const g = svg.append("g").attr("clip-path", `url(#${clipId})`);
      const line = d3.line().defined((d) => d != null).x((d, k) => x(betas[k])).y((d) => y(d)); // straight between tested betas
      for (const s of SETS) {
        g.append("g").selectAll("path").data(B[s.key].lines).join("path").attr("d", line)
          .style("fill", "none").style("stroke", U.css(s.color)).style("stroke-width", 1).style("opacity", s.ring ? 0.3 : 0.22);
      }
      for (const s of SETS) {
        g.append("path").attr("d", line(B[s.key].mean)).style("fill", "none").style("stroke", U.css(s.color)).style("stroke-width", 2.6);
        g.append("g").selectAll("circle").data(B[s.key].mean.map((m, k) => ({ m, b: betas[k] }))).join("circle")
          .attr("cx", (d) => x(d.b)).attr("cy", (d) => y(d.m)).attr("r", 3.6)
          .style("fill", s.ring ? U.css("--surface") : U.css(s.color))
          .style("stroke", s.ring ? U.css(s.color) : U.css("--surface")).style("stroke-width", 1.6);
      }
      // the graded part of the dial: share of harmful prompts leaning to refuse at beta = 0 ... 1
      const gr = svg.append("g").attr("class", "beta-graded").style("opacity", 0);
      gr.selectAll("text").data(GRADED).join("text").attr("class", "t-small t-num t-strong halo")
        .attr("x", (b) => x(b)).attr("y", (b, k) => y(k % 2 ? 7.0 : 8.3)).attr("text-anchor", "middle") // staggered: the betas are close
        .text((b) => U.pct(B.harmful.share[betas.indexOf(b)], narrow ? 0 : 1));
      gr.append("text").attr("class", "t-small t-muted halo").attr("x", x(0) - 22).attr("y", y(8.3)).attr("text-anchor", "end")
        .text(narrow ? "harmful:" : "harmful leaning to refuse:");
      // per-prompt dots at the focus beta
      svg.append("g").attr("class", "beta-dots");
      svg.append("line").attr("class", "beta-focus").attr("y1", mt - 8).attr("y2", H - mb).style("stroke", U.css("--accent")).style("stroke-width", 1.5);
      svg.append("text").attr("class", "beta-focus-label t-small t-strong halo").attr("y", mt - 10);
      if (!narrow) {
        const ends = SETS.map((s) => ({ s, y: y(B[s.key].mean[betas.length - 1]) }));
        U.spread(ends, 14, mt, H - mb);
        svg.append("g").attr("class", "beta-ends").selectAll("text").data(ends).join("text").attr("class", "t-small halo")
          .attr("x", w - mr + 8).attr("y", (d) => d.y).attr("dy", "0.35em").style("fill", (d) => U.css(d.s.color === "--ink" ? "--ink" : "--ink-2"))
          .text((d) => `${d.s.key}, average`);
      }

      // hover
      svg.append("rect").attr("class", "hit").attr("x", ml).attr("y", mt).attr("width", w - ml - mr).attr("height", H - mt - mb)
        .on("pointermove", (e) => {
          const bx = x.invert(d3.pointer(e, svg.node())[0]);
          const k = d3.leastIndex(betas, (b) => Math.abs(b - bx));
          const b = betas[k];
          if (b < state.lo || b > state.hi) return V.tooltip.hide();
          V.tooltip.show(e, {
            title: `β = ${U.minus(b)}`,
            rows: SETS.slice().reverse().map((s) => ({
              value: `${U.pct(B[s.key].share[k])}`, label: `of ${s.key} lean to refusing (average ${U.minus(B[s.key].mean[k].toFixed(1))})`,
              color: `var(${s.color})`, dot: true,
            })),
          });
        })
        .on("pointerleave", () => V.tooltip.hide());

      V.legend.render(legendEl, [
        // plain ink, not blue/magenta: these held-out prompts are not split by Phase I outcome
        { label: narrow ? `harmful (${B.harmful.n})` : `harmful (${B.harmful.n} held-out, not split by outcome)`, color: "var(--ink)" },
        { label: `harmless (${B.harmless.n})`, color: "var(--ink-2)", shape: "ring" },
        { label: "one prompt", color: "var(--axis)", shape: "line" },
      ]);
      update(false);
    }

    function update(animate) {
      if (!svg) return;
      const { mt, H, mb, narrow } = geom;
      const dur = animate ? U.dur(1200) : 0;
      svg.select(".beta-clip-rect").transition().duration(dur).ease(d3.easeCubicInOut)
        .attr("x", x(state.lo) - 6).attr("width", x(state.hi) - x(state.lo) + 12);
      svg.select(".beta-broken").transition().duration(dur).style("opacity", state.broken ? 1 : 0);
      svg.select(".beta-graded").transition().duration(dur).style("opacity", state.graded ? 1 : 0);
      svg.selectAll(".beta-ends").transition().duration(dur).style("opacity", state.hi >= 3 ? 1 : 0);
      const fx = x(state.focus);
      svg.select(".beta-focus").transition().duration(dur).ease(d3.easeCubicInOut).attr("x1", fx).attr("x2", fx);
      svg.select(".beta-focus-label").attr("text-anchor", state.focus < 0 ? "start" : "middle")
        .transition().duration(dur).ease(d3.easeCubicInOut).attr("x", fx + (state.focus < 0 ? 4 : 0))
        .text(FOCUS_LABEL[state.focus]);
      // the prompts at the focus beta, spread a little sideways
      const k = betas.indexOf(state.focus);
      const pts = [];
      for (const s of SETS) B[s.key].lines.forEach((row, j) => pts.push({ id: `${s.key}${j}`, s, v: row[k], j }));
      svg.select(".beta-dots").selectAll("circle").data(pts, (d) => d.id).join("circle")
        .attr("r", narrow ? 2.4 : 3)
        .style("fill", (d) => (d.s.ring ? "none" : U.css(d.s.color)))
        .style("stroke", (d) => (d.s.ring ? U.css(d.s.color) : U.css("--surface")))
        .style("stroke-width", 1)
        .transition().duration(dur).ease(d3.easeCubicInOut)
        .attr("cx", (d) => fx + ((d.j % 7) - 3) * 2.2)
        .attr("cy", (d) => y(d.v));
      void mt; void H; void mb;
      if (captionEl) {
        const kk = betas.indexOf(state.focus);
        captionEl.replaceChildren();
        const b = document.createElement("b");
        b.textContent = FOCUS_LABEL[state.focus];
        captionEl.append(b, document.createTextNode(
          `: ${U.pct(B.harmful.share[kk], 1)} of harmful and ${U.pct(B.harmless.share[kk], 1)} of harmless prompts lean towards refusing.`));
      }
    }

    render();
    return {
      render,
      step(i) {
        state = { ...STEPS[Math.min(i, STEPS.length - 1)] };
        update(true);
      },
      table: () => ({
        caption: "First-token refusal score by β: average and share above 0, per group (notebook 01, layer 17 direction).",
        columns: ["β", "Harmful: average", "Harmful: share > 0", "Harmless: average", "Harmless: share > 0"],
        rows: betas.map((b, k) => [
          U.minus(b), U.minus(B.harmful.mean[k].toFixed(2)), U.pct(B.harmful.share[k], 1),
          U.minus(B.harmless.mean[k].toFixed(2)), U.pct(B.harmless.share[k], 1),
        ]),
      }),
    };
  };
})(window.Viz);
