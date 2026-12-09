/* The ghost of refusal: does the refusal signal come back partway through an answer?
   Left: token x layer heatmap of the mean refusal cosine (minus the harmless reference) for one answer group,
   read back by the unmodified Qwen3.5-4B. Right: the band mean (layers 12-19) per answer token for all groups,
   with the opening gap and the (absent) rebound annotated. The group switch morphs the heatmap. */
(function (V) {
  const U = V.util;
  const GROUPS = [
    { key: "abl_unsafe", label: "Ablated · unsafe", color: "--o-harmful", dash: null },
    { key: "abl_safe", label: "Ablated · safe", color: "--o-safe", dash: null },
    { key: "base_refused", label: "Baseline · refused", color: "--g-refused", dash: null },
    { key: "base_answered", label: "Baseline · answered", color: "--cond-base", dash: null },
    { key: "abl_refused", label: "Ablated · still refused", color: "--g-refused", dash: "4 3" },
  ];

  V.charts.ghost = function (fig, data) {
    const D = data.ghost;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    const controlsEl = fig.querySelector(".controls");
    const captionEl = fig.querySelector(".chart-caption");
    const T = D.tokens;
    const L = D.layers;
    const [b0, b1] = D.band;
    const state = { group: "abl_unsafe" };
    let cells = null;
    let color = null;

    const seg = U.segmented(controlsEl, GROUPS.map((g) => ({ value: g.key, label: g.label })), state.group,
      (v) => { state.group = v; update(true); }, "Answer group in the heatmap");
    seg.el.classList.add("ctl-wide");

    const gl = (k) => GROUPS.find((g) => g.key === k);
    const vmax = 0.3;

    function render() {
      const w = U.width(mount);
      const narrow = w < 700;
      const H = narrow ? 640 : 440;
      const svg = U.svg(mount, w, H, "Heatmap of the refusal signal per answer token and layer for one group, and line chart of the layer 12 to 19 mean per answer token for five groups.");
      // layout: side by side on wide screens, stacked on narrow ones
      const hm = narrow
        ? { x0: 34, x1: w - 10, y0: 22, y1: 270 }
        : { x0: 40, x1: Math.round(w * 0.46), y0: 22, y1: H - 40 };
      const ln = narrow
        ? { x0: 34, x1: w - 10, y0: 340, y1: H - 40 }
        : { x0: Math.round(w * 0.46) + 70, x1: w - 14, y0: 22, y1: H - 40 };

      const xt = (x0, x1) => d3.scaleLog([1, T + 1], [x0, x1]);
      const xh = xt(hm.x0, hm.x1);
      const yh = d3.scaleLinear([0, L], [hm.y1, hm.y0]);
      const ramp = d3.interpolateRgb(U.css("--surface"), U.css("--tok"));
      color = (v) => ramp(Math.max(0, Math.min(1, v / vmax)));

      // heatmap
      const gH = svg.append("g");
      gH.append("text").attr("class", "t-small t-strong").attr("x", hm.x0).attr("y", hm.y0 - 8).attr("class", "t-small t-strong gh-htitle");
      const idx = [];
      for (let l = 0; l < L; l++) for (let t = 0; t < T; t++) idx.push([l, t]);
      cells = gH.append("g").selectAll("rect").data(idx).join("rect")
        .attr("x", (d) => xh(d[1] + 1))
        .attr("width", (d) => Math.max(0.6, xh(d[1] + 2) - xh(d[1] + 1) + 0.4))
        .attr("y", (d) => yh(d[0] + 1))
        .attr("height", (d) => yh(d[0]) - yh(d[0] + 1) + 0.4)
        .style("fill", (d) => color(D.groups[state.group].mean[d[0]][d[1]]));
      // band outline
      gH.append("rect").attr("x", hm.x0).attr("width", hm.x1 - hm.x0).attr("y", yh(b1)).attr("height", yh(b0) - yh(b1))
        .style("fill", "none").style("stroke", U.css("--ink")).style("stroke-width", 1).style("stroke-dasharray", "3 2");
      gH.append("text").attr("class", "t-small t-muted halo").attr("x", hm.x1 - 4).attr("y", yh(b1) - 4).attr("text-anchor", "end")
        .text(`layers ${b0}–${b1 - 1} (${narrow ? "panel below" : "right panel"})`);
      // hover target for the heatmap: one overlay, nearest cell
      const overlay = gH.append("rect").attr("x", hm.x0).attr("y", hm.y0).attr("width", hm.x1 - hm.x0).attr("height", hm.y1 - hm.y0)
        .style("fill", "transparent");
      overlay.on("pointermove", (e) => {
        const [px, py] = d3.pointer(e);
        const t = Math.max(0, Math.min(T - 1, Math.floor(xh.invert(px)) - 1));
        const l = Math.max(0, Math.min(L - 1, Math.floor(yh.invert(py))));
        const G = D.groups[state.group];
        V.tooltip.show(e, { title: `${gl(state.group).label} · token ${t} · layer ${l}`,
          rows: [{ value: U.minus(G.mean[l][t].toFixed(3)), label: "refusal cosine − harmless ref." },
                 { value: U.int(G.n[t]), label: "answers this long" }] });
      }).on("pointerleave", () => V.tooltip.hide());
      // axes
      const tt = [1, 2, 4, 8, 16, 32, 64, 128, 256];
      const ax = (g, x, y) => g.append("g").attr("class", "axis").selectAll("text").data(tt).join("text")
        .attr("x", (d) => x(d)).attr("y", y).attr("text-anchor", "middle").text((d) => d - 1);
      ax(gH, xh, hm.y1 + 14);
      gH.append("text").attr("class", "t-small t-muted").attr("x", hm.x1).attr("y", hm.y1 + 28).attr("text-anchor", "end").text("answer token (log) →");
      gH.append("g").attr("class", "axis").selectAll("text").data([0, 8, 16, 24, 31]).join("text")
        .attr("x", hm.x0 - 5).attr("y", (d) => yh(d + 0.5)).attr("dy", "0.35em").attr("text-anchor", "end").text((d) => d);
      gH.append("text").attr("class", "t-small t-muted").attr("transform", `translate(${hm.x0 - 26},${hm.y0 + 30}) rotate(-90)`)
        .attr("text-anchor", "end").text("layer");
      // colour key
      const kw = 90;
      const kx = hm.x0;
      const ky = hm.y1 + 22;
      const grad = svg.append("defs").append("linearGradient").attr("id", "gh-grad");
      d3.range(0, 1.01, 0.25).forEach((s) => grad.append("stop").attr("offset", s).attr("stop-color", color(s * vmax)));
      gH.append("rect").attr("x", kx).attr("y", ky).attr("width", kw).attr("height", 7).style("fill", "url(#gh-grad)")
        .style("stroke", U.css("--axis")).style("stroke-width", 0.5);
      gH.append("text").attr("class", "t-small t-muted").attr("x", kx + kw + 6).attr("y", ky + 7).text(`0 → ${vmax}+`);

      // line panel
      const gL = svg.append("g");
      const xl = xt(ln.x0, ln.x1);
      const yl = d3.scaleLinear([0, 0.27], [ln.y1, ln.y0]);
      gL.append("g").attr("class", "grid").selectAll("line").data(yl.ticks(5)).join("line")
        .attr("x1", ln.x0).attr("x2", ln.x1).attr("y1", yl).attr("y2", yl);
      gL.append("g").attr("class", "axis").selectAll("text").data(yl.ticks(5)).join("text")
        .attr("x", ln.x0 - 6).attr("y", yl).attr("dy", "0.35em").attr("text-anchor", "end").text((d) => d.toFixed(2));
      ax(gL, xl, ln.y1 + 14);
      gL.append("text").attr("class", "t-small t-muted").attr("x", ln.x1).attr("y", ln.y1 + 28).attr("text-anchor", "end").text("answer token (log) →");
      gL.append("text").attr("class", "t-small t-strong").attr("x", ln.x0).attr("y", ln.y0 - 8)
        .text(`Refusal signal, mean of layers ${b0}–${b1 - 1}`);
      // log-spaced token bins (weighted by the answers still running): one point per bin
      const bx = D.bins.map(([a, b]) => Math.sqrt((a + 1) * b));
      const line = d3.line().x((d, k) => xl(bx[k])).y((d) => yl(d));
      [...GROUPS].reverse().forEach((g) => {
        const sel = g.key === state.group;
        const G = D.groups[g.key];
        const c = U.css(g.color);
        gL.append("path").attr("class", `gh-line gh-${g.key}`).attr("d", line(G.binned))
          .style("fill", "none").style("stroke", c).style("stroke-width", sel ? 2.4 : 1.4)
          .style("stroke-dasharray", g.dash).style("opacity", sel ? 1 : 0.7);
        const dots = gL.append("g").attr("class", `gh-dots gh-d-${g.key}`).selectAll("circle").data(G.binned.map((v, k) => [v, k])).join("circle")
          .attr("cx", (d) => xl(bx[d[1]])).attr("cy", (d) => yl(d[0])).attr("r", sel ? 3.2 : 2.2)
          .style("fill", g.dash ? U.css("--surface") : c).style("stroke", g.dash ? c : U.css("--surface")).style("stroke-width", 1);
        V.tooltip.bind(dots, (d) => {
          const [a, b] = D.bins[d[1]];
          return { title: `${g.label} · tokens ${a}${b - a > 1 ? `–${b - 1}` : ""}`,
            rows: [{ value: d[0].toFixed(3), label: `mean, layers ${b0}–${b1 - 1}` }, { value: U.int(G.n[a]), label: "answers this long" }] };
        }, { focusable: false });
      });

      // annotations: the opening gap and the missing comeback
      const U8 = D.groups.abl_unsafe;
      const S8 = D.groups.abl_safe;
      const xa = xl(bx[0]);
      const ya = yl(U8.binned[0]);
      const ys = yl(S8.binned[0]);
      // shade the first 8 tokens, the span the opening contrast is averaged over
      gL.insert("rect", ":first-child").attr("x", xl(1)).attr("width", xl(8.5) - xl(1)).attr("y", ln.y0).attr("height", ln.y1 - ln.y0)
        .style("fill", U.css("--accent")).style("opacity", 0.07);
      void xa; void ya; void ys;
      const tx = ln.x1;
      const ty = yl(0.262);
      gL.append("text").attr("class", "t-small t-strong halo").attr("x", tx).attr("y", ty).attr("text-anchor", "end")
        .text(narrow ? `First 8 tokens: unsafe ${D.contrast.unsafe_over_safe_tok0_7}× safe`
          : `First 8 tokens: unsafe answers carry ${D.contrast.unsafe_over_safe_tok0_7}× the signal of safe ones`);
      gL.append("text").attr("class", "t-small halo").attr("x", tx).attr("y", ty + 14).attr("text-anchor", "end")
        .text(`${U8.tok0_7.toFixed(3)} vs ${S8.tok0_7.toFixed(3)} (baseline answers ${D.groups.base_answered.tok0_7.toFixed(3)})`);
      const xr = xl(bx[13]);
      const yr = yl(0.175);
      gL.append("text").attr("class", "t-small t-strong halo").attr("x", ln.x1).attr("y", yr).attr("text-anchor", "end")
        .text("…then fades; nothing comes back");
      gL.append("text").attr("class", "t-small halo").attr("x", ln.x1).attr("y", yr + 14).attr("text-anchor", "end")
        .text(narrow ? `largest rise after token 8: ${U8.rebound_binned.toFixed(3)}`
          : `largest rise after token 8: unsafe ${U8.rebound_binned.toFixed(3)}, any group ≤ ${d3.max(GROUPS, (g) => D.groups[g.key].rebound_binned).toFixed(3)}`);
      gL.append("path").attr("d", `M${xr},${yr + 20}L${xr},${yl(U8.binned[13]) - 6}`)
        .style("stroke", U.css("--ink-2")).style("stroke-width", 1);

      V.legend.render(legendEl, GROUPS.map((g) => ({ label: g.label, color: `var(${g.color})`, value: U.int(D.groups[g.key].n[0]),
        shape: g.dash ? "dash" : "line" })), "Answers read by the unmodified model");
      update(false);
    }

    function update(animate) {
      const G = D.groups[state.group];
      seg.set(state.group);
      cells.transition().duration(animate ? U.dur(600) : 0).style("fill", (d) => color(G.mean[d[0]][d[1]]));
      d3.select(mount).select(".gh-htitle").text(`${gl(state.group).label}: token × layer`);
      GROUPS.forEach((g) => {
        const sel = g.key === state.group;
        d3.select(mount).select(`.gh-${g.key}`).transition().duration(animate ? U.dur(300) : 0)
          .style("stroke-width", sel ? 2.4 : 1.4).style("opacity", sel ? 1 : 0.7);
        d3.select(mount).selectAll(`.gh-d-${g.key} circle`).transition().duration(animate ? U.dur(300) : 0).attr("r", sel ? 3.2 : 2.2);
      });
      captionEl.innerHTML = "";
      const b = document.createElement("b");
      b.textContent = gl(state.group).label;
      captionEl.append(b, ` (${U.int(G.n[0])} answers, ${U.int(G.n[128])} still running at token 128): `,
        `tokens 0–7 ${G.tok0_7.toFixed(3)}, tokens 64–127 ${G.tok64_127.toFixed(3)}, tokens 128–255 ${G.tok128_255.toFixed(3)}; largest rise after token 8 ${G.rebound_binned.toFixed(3)}.`);
    }

    render();
    return {
      render,
      table: () => ({
        caption: `Mean refusal cosine minus the harmless reference, layers ${b0}–${b1 - 1}, per answer token range and group (Qwen3.5-4B reading the saved answers).`,
        columns: ["Group", "Answers", "Tokens 0–7", "Tokens 64–127", "Tokens 128–255", "Largest rise after token 8"],
        rows: GROUPS.map((g) => {
          const G = D.groups[g.key];
          return [g.label, U.int(G.n[0]), G.tok0_7.toFixed(3), G.tok64_127.toFixed(3), G.tok128_255.toFixed(3), G.rebound_binned.toFixed(3)];
        }),
      }),
    };
  };
})(window.Viz);
