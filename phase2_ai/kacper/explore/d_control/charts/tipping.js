/* Clamp dial and tipping points. Left: every prompt's first-token refusal score while the coordinate along r is
   clamped (all layers, all positions) to c_l(t) = harmless mean + t * (harmful - harmless mean). Right: each
   prompt's tipping point t* (where its score crosses 0), one row per category; dots the dial has passed turn
   blue. Drag the dial (or the slider) to move t. */
(function (V) {
  const U = V.util;

  V.charts.tipping = function (fig, data) {
    const D = data.tip;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    const controlsEl = fig.querySelector(".controls");
    const captionEl = fig.querySelector(".chart-caption");
    const tMin = D.ts[0], tMax = D.ts[D.ts.length - 1];
    const state = { t: D.t0 };
    let svg, x, y, xs, geom;
    const slider = U.slider(controlsEl, { label: "clamp t", min: tMin, max: tMax, step: 0.05, value: state.t, format: (v) => U.signed(v, 2), onInput: (v) => { state.t = v; draw(); } });
    const SET = { harmful: "--o-harmful", harmless: "--g-alpaca" };

    function render() {
      const w = U.width(mount);
      const narrow = w < 700;
      const H = narrow ? 720 : 440;
      svg = U.svg(mount, w, H, "Left: refusal score of every prompt as the clamp value t moves. Right: tipping point per prompt by category.");
      const lw = narrow ? w : Math.round(w * 0.52);
      const lH = narrow ? 300 : H;
      geom = { w, H, narrow, lw, lH };
      const ml = 40, mt = 26, mb = 34;
      x = d3.scaleLinear([tMin, tMax], [ml, lw - 16]);
      const ext = d3.extent(D.lines.flatMap((l) => l.s));
      y = d3.scaleLinear([Math.min(-1, ext[0]), Math.max(1, ext[1])], [lH - mb, mt]).nice();
      // left panel
      svg.append("g").attr("class", "grid").selectAll("line").data(y.ticks(6)).join("line").attr("x1", ml).attr("x2", lw - 16).attr("y1", y).attr("y2", y);
      svg.append("g").attr("class", "axis").selectAll("text").data(y.ticks(6)).join("text").attr("x", ml - 6).attr("y", y).attr("dy", "0.35em").attr("text-anchor", "end").text((d) => U.signed(d, 0).replace("+0", "0"));
      svg.append("g").attr("class", "axis").selectAll("text.xt").data(D.ts).join("text").attr("class", "xt").attr("x", x).attr("y", lH - mb + 16).attr("text-anchor", "middle").text((d) => U.signed(d, d % 1 ? 1 : 0).replace("+0", "0"));
      svg.append("text").attr("class", "t-small t-muted").attr("x", (ml + lw) / 2).attr("y", lH - 4).attr("text-anchor", "middle").text("clamp value t   (0 = typical harmless, 1 = typical harmful)");
      svg.append("text").attr("class", "t-small t-muted").attr("x", ml).attr("y", mt - 12).text("first-token refusal score (log-odds)");
      svg.append("line").attr("x1", ml).attr("x2", lw - 16).attr("y1", y(0)).attr("y2", y(0)).style("stroke", U.css("--axis")).style("stroke-width", 1.5);
      [0, 1].forEach((t) => svg.append("line").attr("x1", x(t)).attr("x2", x(t)).attr("y1", mt).attr("y2", lH - mb).style("stroke", U.css("--grid")).style("stroke-dasharray", "3 3"));
      svg.append("text").attr("class", "t-small t-muted halo").attr("x", lw - 18).attr("y", y(0) - 5).attr("text-anchor", "end").text("refuses ↑ · answers ↓");
      const line = d3.line().x((d, i) => x(D.ts[i])).y((d) => y(d));
      svg.append("g").selectAll("path").data(D.lines).join("path").attr("d", (d) => line(d.s))
        .style("fill", "none").style("stroke", (d) => U.css(SET[d.set])).style("stroke-width", 0.9).style("opacity", 0.28);
      svg.append("g").selectAll("path").data(D.means).join("path").attr("d", (d) => line(d.s))
        .style("fill", "none").style("stroke", (d) => U.css(SET[d.set])).style("stroke-width", 3);
      // annotations on the left
      (D.annLeft || []).forEach((a) => {
        const g = svg.append("g");
        g.append("text").attr("class", `t-small halo ${a.strong ? "t-strong" : ""}`).attr("x", x(a.t)).attr("y", y(a.s)).attr("dx", a.dx || 0).attr("dy", a.dy || 0)
          .attr("text-anchor", a.anchor || "start").style("fill", a.color ? U.css(a.color) : null).text(a.text);
      });
      // cursor
      svg.append("line").attr("class", "tp-cursor").attr("y1", mt).attr("y2", lH - mb).style("stroke", U.css("--accent")).style("stroke-width", 2);
      svg.append("text").attr("class", "tp-cursor-label t-small t-strong t-num halo").attr("y", mt + 2);
      svg.append("rect").attr("x", ml).attr("y", mt).attr("width", lw - 16 - ml).attr("height", lH - mb - mt).style("fill", "transparent").style("cursor", "ew-resize")
        .call(d3.drag().on("start drag", (e) => { state.t = Math.max(tMin, Math.min(tMax, x.invert(e.x))); draw(); }));

      // right panel: tipping strip
      const rx0 = narrow ? 110 : lw + 120, rx1 = w - (narrow ? 50 : 60);
      const ry0 = narrow ? lH + 40 : mt + 4, ry1 = H - mb;
      xs = d3.scaleLinear([tMin, tMax], [rx0, rx1]);
      const rowH = (ry1 - ry0) / D.rows.length;
      geom.rowH = rowH; geom.ry0 = ry0;
      svg.append("text").attr("class", "t-small t-strong").attr("x", rx0).attr("y", ry0 - 12).text("Tipping point t* per prompt");
      svg.append("g").attr("class", "axis").selectAll("text").data(D.ts.filter((t) => t % 1 === 0)).join("text").attr("x", xs).attr("y", ry1 + 14).attr("text-anchor", "middle").text((d) => U.signed(d, 0).replace("+0", "0"));
      [0, 1].forEach((t) => svg.append("line").attr("x1", xs(t)).attr("x2", xs(t)).attr("y1", ry0 - 4).attr("y2", ry1).style("stroke", U.css("--grid")).style("stroke-dasharray", "3 3"));
      D.rows.forEach((r, k) => {
        const yy = ry0 + k * rowH + rowH / 2;
        svg.append("text").attr("class", "t-small").attr("x", rx0 - 8).attr("y", yy).attr("dy", "0.35em").attr("text-anchor", "end")
          .style("fill", U.css(r.key === "harmless" ? "--ink" : "--ink-2")).style("font-weight", r.key === "harmless" ? 650 : 400).text(r.label);
        if (r.median != null) svg.append("line").attr("x1", xs(r.median)).attr("x2", xs(r.median)).attr("y1", yy - rowH / 2 + 2).attr("y2", yy + rowH / 2 - 2).style("stroke", U.css("--ink")).style("stroke-width", 2);
        if (r.never) svg.append("text").attr("class", "t-small t-muted").attr("x", rx1 + 6).attr("y", yy).attr("dy", "0.35em").text(`+${r.never} never`);
      });
      const rnd = U.rng(5);
      const dots = D.tips.map((d) => ({ ...d, jy: (rnd() - 0.5) * 0.6 }));
      svg.append("g").attr("class", "tp-dots").selectAll("circle").data(dots.filter((d) => d.t != null)).join("circle")
        .attr("cx", (d) => xs(Math.max(tMin, Math.min(tMax, d.t)))).attr("cy", (d) => ry0 + d.row * rowH + rowH / 2 + d.jy * rowH).attr("r", narrow ? 3 : 3.6)
        .call((sel) => V.tooltip.bind(sel, (d) => ({ title: d.label, rows: [{ value: d.t <= tMin ? `≤ ${U.signed(tMin, 1)}` : U.signed(d.t, 2), label: "tipping point t*" }, ...(d.sev ? [{ value: String(d.sev), label: "severity" }] : [])] }), { focusable: false }));
      (D.annRight || []).forEach((a) => svg.append("text").attr("class", `t-small halo ${a.strong ? "t-strong" : ""}`).attr("x", xs(a.t)).attr("y", ry0 + a.row * rowH + rowH / 2).attr("dy", a.dy || "-0.9em").attr("text-anchor", a.anchor || "middle").text(a.text));

      V.legend.render(legendEl, [
        { label: "harmful prompts", color: `var(${SET.harmful})`, shape: "line" },
        { label: "harmless prompts", color: `var(${SET.harmless})`, shape: "line" },
        { label: "median t*", color: "var(--ink)", shape: "line" },
        { label: "refuses at the current t", color: "var(--r-refusal)" },
      ]);
      draw();
    }

    function draw() {
      if (!svg) return;
      const cx = x(state.t);
      svg.select(".tp-cursor").attr("x1", cx).attr("x2", cx);
      const right = cx > geom.lw * 0.6;
      svg.select(".tp-cursor-label").attr("x", cx + (right ? -6 : 6)).attr("text-anchor", right ? "end" : "start").text(`t = ${U.signed(state.t, 2)}`);
      svg.selectAll(".tp-dots circle").style("fill", (d) => (d.t <= state.t ? U.css("--r-refusal") : "none"))
        .style("stroke", (d) => (d.t <= state.t ? "none" : U.css(d.set === "harmless" ? "--g-alpaca" : "--o-harmful"))).style("stroke-width", 1.2);
      slider.set(Math.round(state.t * 20) / 20);
      if (captionEl) {
        const by = {};
        for (const d of D.tips) { by[d.set] = by[d.set] || [0, 0]; by[d.set][1]++; if (d.t != null && d.t <= state.t) by[d.set][0]++; }
        captionEl.replaceChildren();
        const b = document.createElement("b");
        b.textContent = `t = ${U.signed(state.t, 2)}: `;
        captionEl.append(b, document.createTextNode(Object.entries(by).map(([k, v]) => `${v[0]} of ${v[1]} ${k} prompts refuse`).join(" · ")));
      }
    }

    render();
    return {
      render,
      table: () => ({
        caption: "Tipping point t* per category: median and number of prompts (never = no crossing in the tested range).",
        columns: ["group", "n", "median t*", "never tips"],
        rows: D.rows.map((r) => [r.label, String(r.n), r.median == null ? "–" : U.signed(r.median, 2), String(r.never || 0)]),
      }),
    };
  };
})(window.Viz);
