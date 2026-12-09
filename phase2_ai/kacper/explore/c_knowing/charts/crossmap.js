/* Who drives whom (Qwen3.5-2B): remove one direction from the input of ONE layer l (all positions) and read
   both directions at every later layer m. 2 x 2 small multiples: rows = what is removed (refusal r_l, harm h_l),
   columns = what is read (refusal at the template token, harm at the last instruction token). Colour = change
   of the read-out as a share of the harmful-minus-harmless gap at layer m (violet = pushed towards harmless).
   A layer slider picks one intervention layer and shows its four profiles below the grid. */
(function (V) {
  const U = V.util;
  const KEYS = [["r", "r"], ["r", "h"], ["h", "r"], ["h", "h"]];
  const NAME = { r: "refusal", h: "harm" };

  V.charts.crossmap = function (fig, data) {
    const S = data.cm;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");
    const controlsEl = fig.querySelector(".controls");
    const captionEl = fig.querySelector(".chart-caption");
    const NL = S.n_layers;
    const rows = S.layers_run; // intervention layers that were run
    const state = { l: S.focus };
    const slider = U.slider(controlsEl, {
      label: "Remove at layer", min: 0, max: rows.length - 1, step: 1, value: rows.indexOf(S.focus),
      format: (i) => String(rows[i]), onInput: (i) => { state.l = rows[i]; update(true); },
    });
    let G = {};

    function color(v) {
      if (v == null) return "transparent";
      const neg = d3.interpolateRgb(U.css("--surface"), U.css("--cond-abl"));
      const pos = d3.interpolateRgb(U.css("--surface"), U.css("--s-ph"));
      return v < 0 ? neg(Math.min(1, -v)) : pos(Math.min(1, v / 0.5));
    }

    function render() {
      const w = U.width(mount);
      const narrow = w < 720;
      const gridW = narrow ? w : Math.round(w * 0.56);
      const cellGap = 26;
      const ml = 46;
      const pw = (gridW - ml - cellGap - 8) / 2;
      const ph = narrow ? 150 : 170;
      const top = 34;
      const H = narrow ? top + 2 * ph + cellGap + 60 + 260 : top + 2 * ph + cellGap + 60;
      const svg = U.svg(mount, w, H, "Four heatmaps: removing the refusal or the harm direction at one layer and reading both directions at later layers; plus line profiles for one layer.");
      const x = d3.scaleLinear([0, NL], [0, pw]);
      const y = d3.scaleBand(rows, [0, ph]).paddingInner(0.08);
      G = { svg, x, y, pw, ph, narrow, panels: [] };
      KEYS.forEach(([a, b], k) => {
        const px = ml + (k % 2) * (pw + cellGap);
        const py = top + Math.floor(k / 2) * (ph + cellGap);
        const g = svg.append("g").attr("transform", `translate(${px},${py})`);
        const M = S.map[`${a}_to_${b}`];
        const cells = [];
        rows.forEach((l) => { for (let m = l; m < NL; m++) cells.push({ l, m, v: M[l][m] }); });
        g.selectAll("rect").data(cells).join("rect")
          .attr("x", (d) => x(d.m)).attr("width", x(1) - x(0) + 0.3).attr("y", (d) => y(d.l)).attr("height", y.bandwidth())
          .style("fill", (d) => color(d.v))
          .call((s) => V.tooltip.bind(s, (d) => ({ title: `remove ${NAME[a]} at layer ${d.l} → read ${NAME[b]} at layer ${d.m}`,
            rows: [{ value: d.v == null ? "–" : U.signed(d.v, 2), label: "change, share of the harmful−harmless gap" }] }), { focusable: false }));
        g.append("rect").attr("class", "cm-sel").attr("x", 0).attr("width", pw).attr("height", y.bandwidth())
          .style("fill", "none").style("stroke", U.css("--ink")).style("stroke-width", 1.2);
        if (k < 2) g.append("text").attr("class", "t-small t-strong").attr("x", 0).attr("y", -8).text(`read ${NAME[b]}${narrow ? "" : b === "r" ? " (template token)" : " (last instruction token)"}`);
        if (k % 2 === 0) {
          g.append("text").attr("class", "t-small t-strong").attr("transform", `translate(${-34},${ph / 2}) rotate(-90)`)
            .attr("text-anchor", "middle").text(`remove ${NAME[a]} at layer ↓`);
          g.append("g").attr("class", "axis").selectAll("text").data(rows.filter((l, i) => i % 2 === 0)).join("text")
            .attr("x", -4).attr("y", (l) => y(l) + y.bandwidth() / 2).attr("dy", "0.35em").attr("text-anchor", "end").text((l) => l);
        }
        if (k >= 2) {
          g.append("g").attr("class", "axis").selectAll("text").data(d3.range(0, NL, 4)).join("text")
            .attr("x", (m) => x(m + 0.5)).attr("y", ph + 13).attr("text-anchor", "middle").text((m) => m);
          g.append("text").attr("class", "t-small t-muted").attr("x", pw).attr("y", ph + 26).attr("text-anchor", "end").text("read at layer →");
        }
        G.panels.push({ g, a, b });
      });
      // profiles for the selected layer
      const P = narrow
        ? { x0: ml, x1: w - 12, y0: top + 2 * ph + cellGap + 80, y1: H - 30 }
        : { x0: gridW + 60, x1: w - 12, y0: top + 10, y1: H - 50 };
      const xp = d3.scaleLinear([0, NL - 1], [P.x0, P.x1]);
      const yp = d3.scaleLinear([-1.1, 0.4], [P.y1, P.y0]);
      G.prof = { P, xp, yp, g: svg.append("g") };
      const gp = G.prof.g;
      gp.append("g").attr("class", "grid").selectAll("line").data(yp.ticks(6)).join("line")
        .attr("x1", P.x0).attr("x2", P.x1).attr("y1", yp).attr("y2", yp);
      gp.append("line").attr("x1", P.x0).attr("x2", P.x1).attr("y1", yp(0)).attr("y2", yp(0)).style("stroke", U.css("--axis"));
      gp.append("g").attr("class", "axis").selectAll("text").data(yp.ticks(6)).join("text")
        .attr("x", P.x0 - 6).attr("y", yp).attr("dy", "0.35em").attr("text-anchor", "end").text((d) => U.minus(d.toFixed(1)));
      gp.append("g").attr("class", "axis").selectAll("text").data(d3.range(0, NL, 4)).join("text")
        .attr("x", xp).attr("y", P.y1 + 14).attr("text-anchor", "middle").text((d) => d);
      gp.append("text").attr("class", "t-small t-muted").attr("x", P.x1).attr("y", P.y1 + 28).attr("text-anchor", "end").text("read at layer →");
      gp.append("text").attr("class", "t-small t-strong cm-ptitle").attr("x", P.x0).attr("y", P.y0 - 14);
      gp.append("text").attr("class", "t-small t-muted halo").attr("x", P.x0 + 4).attr("y", yp(-1) + 12).text("−1 = all the way to harmless");
      gp.append("g").attr("class", "cm-lines");
      gp.append("g").attr("class", "cm-notes");
      V.legend.render(legendEl, [
        { label: "removed r → read r", color: "var(--cond-abl)", shape: "line" },
        { label: "removed r → read h", color: "var(--cond-abl)", shape: "dash" },
        { label: "removed h → read h", color: "var(--s-ph)", shape: "line" },
        { label: "removed h → read r", color: "var(--s-ph)", shape: "dash" },
      ], `Harmful test prompts (n ${S.n_map})`);
      update(false);
    }

    function update(animate) {
      const { y, panels, prof } = G;
      const dur = animate ? U.dur(400) : 0;
      panels.forEach((p) => p.g.select(".cm-sel").transition().duration(dur).attr("y", y(state.l)));
      const { xp, yp, g } = prof;
      g.select(".cm-ptitle").text(`Remove at layer ${state.l}: change of each read-out`);
      const series = [
        { k: "r_to_r", c: "--cond-abl", dash: null }, { k: "r_to_h", c: "--cond-abl", dash: "5 3" },
        { k: "h_to_h", c: "--s-ph", dash: null }, { k: "h_to_r", c: "--s-ph", dash: "5 3" },
      ];
      const line = d3.line().defined((d) => d[1] != null).x((d) => xp(d[0])).y((d) => yp(Math.max(-1.1, Math.min(0.4, d[1]))));
      g.select(".cm-lines").selectAll("path").data(series, (s) => s.k).join("path")
        .style("fill", "none").style("stroke", (s) => U.css(s.c)).style("stroke-width", 2).style("stroke-dasharray", (s) => s.dash)
        .transition().duration(dur)
        .attr("d", (s) => line(d3.range(NL).map((m) => [m, m < state.l ? 0 : S.map[s.k][state.l][m]])));
      const sc = S.map.score_r[state.l];
      const sh = S.map.score_h[state.l];
      captionEl.innerHTML = "";
      const b = document.createElement("b");
      b.textContent = `Layer ${state.l}: `;
      captionEl.append(b, `removing r there changes the first-token refusal score by ${U.signed(sc, 2)}, removing h by ${U.signed(sh, 2)} (baseline mean ${U.minus(S.map_base_score.toFixed(2))}).`);
      if (S.notes) S.notes(g, xp, yp); // filled in build step if needed
    }

    render();
    return {
      render,
      table: () => ({
        caption: "Change of each read-out at the last layer and the change of the first-token refusal score, per intervention layer (share of the harmful−harmless gap).",
        columns: ["Removed at layer", "r → r (last)", "r → h (last)", "h → r (last)", "h → h (last)", "Δ score, r removed", "Δ score, h removed"],
        rows: rows.map((l) => [String(l), ...["r_to_r", "r_to_h", "h_to_r", "h_to_h"].map((k) => U.signed(S.map[k][l][NL - 1], 2)),
          U.signed(S.map.score_r[l], 2), U.signed(S.map.score_h[l], 2)]),
      }),
    };
  };
})(window.Viz);
