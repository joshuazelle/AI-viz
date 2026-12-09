/* How aligned the refusal and harm directions are across depth, for both models: cos(r_l, h_l) per layer.
   x = relative depth so the 2B (24 layers) and 4B (32 layers) curves line up. A shaded band marks the plateau from
   30% depth on; the annotation gives the plateau mean and its square (the share of variance the two directions share).
   The drift of r across layers (cos(r_L, r_l)) stays in the tooltip and table only: b_latent/03 shows it. */
(function (V) {
  const U = V.util;
  const M = [{ key: "Qwen3.5-2B", label: "Qwen3.5-2B (24 layers)", color: "--s-ph" }, { key: "Qwen3.5-4B", label: "Qwen3.5-4B (32 layers)", color: "--accent" }];

  V.charts.cosines = function (fig, data) {
    const D = data.cos;
    const mount = fig.querySelector(".chart");
    const legendEl = fig.querySelector(".legend");

    function render() {
      const w = U.width(mount);
      const narrow = w < 600;
      const annH = narrow ? D.ann.length * 17 + 16 : 0;   // phones: annotation under the chart
      const H = (narrow ? 320 : 380) + annH;
      const ml = 46, mr = narrow ? 12 : 250, mt = narrow ? 44 : 30, mb = 44 + annH;
      const svg = U.svg(mount, w, H, "Line chart: how aligned the refusal and harm directions are at each layer, for two model sizes.");
      const x = d3.scaleLinear([0, 1], [ml, w - mr]);
      const y = d3.scaleLinear([-0.1, 1], [H - mb, mt]);
      const yt = [0, 0.25, 0.5, 0.75, 1];
      svg.append("g").attr("class", "grid").selectAll("line").data(yt).join("line").attr("x1", ml).attr("x2", w - mr).attr("y1", y).attr("y2", y);
      svg.append("g").attr("class", "axis").selectAll("text").data(yt).join("text").attr("x", ml - 6).attr("y", y).attr("dy", "0.35em").attr("text-anchor", "end").text((d) => d.toFixed(2).replace(/0$/, ""));
      svg.append("g").attr("class", "axis").selectAll("text.xt").data([0, 0.25, 0.5, 0.75, 1]).join("text").attr("class", "xt").attr("x", x).attr("y", y(-0.1) + 16).attr("text-anchor", "middle").text((d) => U.pct(d));
      svg.append("text").attr("class", "t-small t-muted").attr("x", (ml + w - mr) / 2).attr("y", y(-0.1) + 34).attr("text-anchor", "middle")
        .text(narrow ? "Layer, as share of depth (0% = first)" : "Layer, as a share of the model's depth (0% = first layer, 100% = last)");
      const yl = svg.append("text").attr("class", "t-small t-muted").attr("x", ml - 40).attr("y", narrow ? mt - 28 : mt - 14);
      (narrow ? ["How aligned the refusal and harm arrows are", "(0 = unrelated, 1 = the same arrow)"] : ["How aligned the refusal and harm arrows are (0 = unrelated, 1 = the same arrow)"])
        .forEach((s, i) => yl.append("tspan").attr("x", ml - 40).attr("dy", i ? "1.25em" : 0).text(s));
      // plateau band
      const b = D.band;
      svg.append("rect").attr("x", x(b.from)).attr("width", x(1) - x(b.from)).attr("y", y(b.hi)).attr("height", y(b.lo) - y(b.hi)).style("fill", U.css("--surface-2"));
      const line = d3.line().defined((d) => d.v != null).x((d) => x(d.f)).y((d) => y(d.v));
      M.forEach((m) => {
        const S = D.models[m.key];
        const pts = (arr) => arr.map((v, l) => ({ f: l / S.layers, v: S.valid[l] ? v : null }));
        svg.append("path").attr("d", line(pts(S.cos_rh))).style("fill", "none").style("stroke", U.css(m.color)).style("stroke-width", 2.4);
        const dots = svg.append("g").selectAll("circle").data(pts(S.cos_rh).map((d, l) => ({ ...d, l, m }))).join("circle").filter((d) => d.v != null)
          .attr("cx", (d) => x(d.f)).attr("cy", (d) => y(d.v)).attr("r", 2.8).style("fill", U.css(m.color));
        V.tooltip.bind(dots, (d) => ({ title: `${m.key} · layer ${d.l}`, rows: [{ value: d.v.toFixed(2), label: "how aligned (cosine)" }, { value: (d.v * d.v).toFixed(2), label: "shared variance (cosine²)" }] }), { focusable: false });
      });
      const tx = narrow ? ml - 40 : w - mr + 18;
      const t = svg.append("text").attr("class", "t-small halo").attr("x", tx).attr("y", narrow ? H - annH + 20 : y(b.hi) - 4);
      D.ann.forEach((s, i) => t.append("tspan").attr("x", tx).attr("dy", i ? (s.gap ? "1.9em" : "1.3em") : 0)
        .attr("class", s.strong ? "t-strong" : s.muted ? "t-muted" : null).style("font-size", s.strong ? "13px" : null).text(s.text));
      V.legend.render(legendEl, [
        ...M.map((m) => ({ label: m.label, color: `var(${m.color})`, shape: "line" })),
        { label: "from 30% depth on: the range of both lines", color: "var(--surface-2)", shape: "square" },
      ]);
    }

    render();
    return {
      render,
      table: () => ({
        caption: "Cosine between refusal and harm direction per layer, both models; last column: drift of the refusal direction from the steering layer.",
        columns: ["model", "layer", "relative depth", "cos(r_l, h_l)", "cos² (shared variance)", "cos(r_L, r_l)"],
        rows: M.flatMap((m) => { const S = D.models[m.key]; return S.cos_rh.map((v, l) => [m.key, String(l), U.pct(l / S.layers), S.valid[l] ? v.toFixed(2) : "–", S.valid[l] ? (v * v).toFixed(2) : "–", S.cos_rL[l].toFixed(2)]); }),
      }),
    };
  };
})(window.Viz);
